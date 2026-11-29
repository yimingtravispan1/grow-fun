import type {
  AssistantTurnRequest,
  AssistantTurnResponse,
  ChatMessage,
  KnowledgeRetriever,
  LearnerBrief,
  LearningContextSource,
  LearningPlanner,
  Routing,
  TurnClassification,
} from "@growfun/domain";
import { assistantTurnResponseSchema, planningRequestSchema } from "@growfun/domain";
import { learnerBrief } from "../learner/learner-context.js";
import { type PlanStore, planOffersOfficialCloze } from "../planning/plan-practice.js";
import type { ItemAttemptStore } from "../practice/attempt-store.js";
import type { PracticeSetStore } from "../practice/practice-store.js";
import { assistantMessages } from "./assistant-messages.js";
import { createItemTutor, itemTerms, type ItemTutorAgent } from "./item-tutor.js";
import { createMemoryKnowledgeAgent, lookupTerm, retrieveForQuestion, type KnowledgeAnswerAgent } from "./knowledge-answerer.js";
import { createMemoryTurnClassifier, type TurnClassifier } from "./turn-classifier.js";
import { classifyTurnByRules, signals } from "./turn-rules.js";

/** Below this, the assistant asks a short clarifying question instead of guessing. */
export const ROUTER_CONFIDENCE_THRESHOLD = 0.55;
const MAX_ANSWER_LENGTH = 1500;

export class AssistantError extends Error {
  constructor(readonly code: "item_not_found") {
    super(code);
  }
}

export type AssistantDependencies = {
  classifier: TurnClassifier;
  knowledgeAgent: KnowledgeAnswerAgent;
  tutorAgent: ItemTutorAgent;
  retriever: KnowledgeRetriever;
  planner: LearningPlanner;
  plans: PlanStore;
  store: PracticeSetStore;
  attempts: ItemAttemptStore;
  learnerContext: LearningContextSource;
};

type Log = { warn: (value: object, message: string) => void };

/** Exam/task words that are not a vocabulary target for "帮我练习 X". */
const planVocabulary = new Set([
  "toefl", "ielts", "reading", "read", "academic", "passage", "daily", "life", "complete", "the", "words", "word", "practice", "practise",
  "quiz", "drill", "drills", "exercise", "exercises", "set", "sets", "plan", "study", "minutes", "minute", "min", "mins", "test", "me", "inference",
  "vocabulary", "factual", "reference", "purpose", "insert", "text", "select", "sentence", "simplification", "questions", "question", "some", "give",
  "please", "and", "for", "with", "writing", "listening", "speaking", "on", "it", "of", "in", "an", "a",
]);
const readingTarget = /阅读|补全|填词|推断|词汇|指代|事实|修辞|句子插入|选择句子|句子简化|reading|complete the words|inference|vocabulary|雅思|ielts|听力|口语|写作|listening|speaking|writing/i;

/** A single English word the learner wants to "practise", from this message or a lookup just before it. */
function vocabularyTarget(message: string, history: ChatMessage[]): string | null {
  if (readingTarget.test(message)) return null;
  const own = (message.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []).filter((word) => !planVocabulary.has(word));
  if (own.length > 0) return own[0]!;
  if (!/它|这个词|这个单词|\bit\b|这几个|题/.test(message)) return null;
  const lastLearner = [...history].reverse().find(({ role }) => role === "user");
  if (!lastLearner || !signals.knowledge(lastLearner.content)) return null;
  return lookupTerm(lastLearner.content);
}

function minutesFrom(message: string) {
  const minutes = Number(message.match(/(\d+)\s*(?:分钟|min)/i)?.[1] ?? 10);
  return Math.min(30, Math.max(5, minutes));
}

export function createAssistantService(deps: AssistantDependencies) {
  const fallbackClassifier = createMemoryTurnClassifier();
  const fallbackKnowledge = createMemoryKnowledgeAgent();
  const tutor = createItemTutor(deps.tutorAgent);

  async function brief(learnerId: string): Promise<{ brief: LearnerBrief | null; vocabulary: Array<{ term: string; definition: string }> }> {
    try {
      const context = await deps.learnerContext.load({ learnerId, courseId: "academic-english" });
      return { brief: learnerBrief(context), vocabulary: context.teacherMaterials.flatMap(({ vocabulary }) => vocabulary) };
    } catch {
      return { brief: null, vocabulary: [] };
    }
  }

  async function classify(request: AssistantTurnRequest, openItemTitle: string | null, itemTermList: string[], log: Log): Promise<{ result: TurnClassification & { greeting?: boolean; mixed?: boolean }; source: Routing["source"] }> {
    if (request.intentHint) return { result: { intent: request.intentHint, confidence: 1 }, source: "hint" };
    const rule = classifyTurnByRules(request.message, { itemOpen: openItemTitle !== null, itemTerms: itemTermList });
    if (rule) return { result: rule, source: "rules" };
    const mixed = signals.knowledge(request.message) && signals.plan(request.message);
    const input = { message: request.message, history: request.messages, openItemTitle };
    try {
      return { result: { ...(await deps.classifier.classify(input)), mixed }, source: deps.classifier.mode };
    } catch (error) {
      log.warn({ err: error }, "Turn classifier failed; using deterministic fallback");
      return { result: { ...(await fallbackClassifier.classify(input)), mixed }, source: "memory" };
    }
  }

  return {
    async turn(request: AssistantTurnRequest, log: Log): Promise<AssistantTurnResponse> {
      const text = assistantMessages(request.supportLanguage);
      const done = (response: AssistantTurnResponse) => assistantTurnResponseSchema.parse(response);

      // Never trust item content from the client: re-read it, and the learner's result, from server stores.
      let open: { set: NonNullable<ReturnType<PracticeSetStore["get"]>>; item: NonNullable<ReturnType<PracticeSetStore["get"]>>["items"][number] } | null = null;
      if (request.practice) {
        const set = deps.store.get(request.practice.setId);
        const item = set?.items.find(({ id }) => id === request.practice!.itemId);
        if (!set || !item || set.request.learnerId !== request.learnerId) throw new AssistantError("item_not_found");
        open = { set, item };
      }

      const { result, source } = await classify(request, open?.item.title ?? null, open ? itemTerms(open.item) : [], log);
      const routing: Routing = { intent: result.intent, source, confidence: result.confidence };

      if (result.confidence < ROUTER_CONFIDENCE_THRESHOLD) {
        return done({
          kind: "clarify",
          routing: { ...routing, intent: null },
          reply: result.mixed ? text.clarifyMixed : text.clarify,
          options: [
            { label: text.optionExplain, message: request.message, intent: "ask_knowledge" },
            { label: text.optionPlan, message: request.message, intent: "plan_practice" },
          ],
        });
      }

      // discuss_item without an open item is a general question.
      const intent = result.intent === "discuss_item" && !open ? "ask_knowledge" : result.intent;

      if (intent === "off_topic") {
        return done({ kind: "redirect", routing, reply: result.greeting ? text.greeting : open ? text.offTopicDuringItem(open.item.title) : text.offTopic });
      }

      if (intent === "discuss_item" && open) {
        const learner = await brief(request.learnerId);
        const turn = await tutor.respond({
          learnerId: request.learnerId,
          set: open.set,
          item: open.item,
          attempt: deps.attempts.get(open.set.id, open.item.id),
          message: request.message,
          history: request.messages,
          supportLanguage: request.supportLanguage,
          learner: learner.brief,
        }, (error) => log.warn({ err: error }, "Item tutor agent failed; using deterministic fallback"));
        return done({
          kind: "item_tutor",
          routing,
          reply: turn.reply,
          tutorIntent: turn.tutorIntent,
          nextStep: turn.nextStep,
          questionsRemaining: turn.questionsRemaining,
          isLastItem: turn.isLastItem,
          item: { setId: open.set.id, itemId: open.item.id, title: open.item.title, attempted: Boolean(deps.attempts.get(open.set.id, open.item.id)) },
          provenance: turn.provenance,
        });
      }

      if (intent === "plan_practice") {
        const word = request.intentHint ? null : vocabularyTarget(request.message, request.messages);
        if (word) {
          return done({
            kind: "clarify",
            routing,
            reply: text.wordPracticeUnsupported(word),
            options: [
              { label: text.optionExplainWord(word), message: request.supportLanguage === "zh-CN" ? `${word} 是什么意思` : `What does ${word} mean?`, intent: "ask_knowledge" },
              { label: text.optionVocabularySet, message: text.vocabularySetMessage, intent: "plan_practice" },
            ],
          });
        }
        const planning = planningRequestSchema.parse({
          learnerId: request.learnerId, prompt: request.message, minutesAvailable: minutesFrom(request.message), messages: request.messages,
        });
        const plan = await deps.planner.plan(planning);
        deps.plans.save(plan, planning);
        return done({ kind: "plan", routing, plan: { ...plan, offersOfficialSet: planOffersOfficialCloze(plan) } });
      }

      // ask_knowledge: retrieve, answer directly, bind citations to what was actually retrieved.
      const [evidence, learner] = await Promise.all([
        retrieveForQuestion(deps.retriever, request.message).catch((error: unknown) => {
          log.warn({ err: error }, "Knowledge retrieval failed; answering without evidence");
          return [];
        }),
        brief(request.learnerId),
      ]);
      const input = {
        message: request.message, history: request.messages, supportLanguage: request.supportLanguage, learner: learner.brief,
        teacherVocabulary: learner.vocabulary,
        evidence: evidence.map(({ knowledgeId, title, summary, content }) => ({ knowledgeId, title, summary, content })),
      };
      let agent = deps.knowledgeAgent;
      let draft;
      try {
        draft = await agent.answer(input);
      } catch (error) {
        log.warn({ err: error }, "Knowledge agent failed; using deterministic fallback");
        agent = fallbackKnowledge;
        draft = await agent.answer(input);
      }
      const cited = new Set(draft.citedKnowledgeIds);
      return done({
        kind: "answer",
        routing: { ...routing, intent: "ask_knowledge" },
        reply: draft.reply.slice(0, MAX_ANSWER_LENGTH),
        grounded: draft.grounded,
        citations: evidence.filter(({ knowledgeId }) => cited.has(knowledgeId))
          .map(({ knowledgeId, title, sourceTitle, sourceUrl }) => ({ knowledgeId, title, sourceTitle, sourceUrl })),
        provenance: { mode: agent.mode, modelVersion: agent.modelVersion },
      });
    },
  };
}

export type AssistantService = ReturnType<typeof createAssistantService>;
