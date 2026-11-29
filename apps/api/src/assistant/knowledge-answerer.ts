import type {
  ChatMessage,
  ExamId,
  KnowledgeAnswerDraft,
  KnowledgeMatch,
  KnowledgeRetriever,
  LearnerBrief,
  ProviderMode,
  SupportLanguage,
} from "@growfun/domain";
import { knowledgeAnswerDraftSchema, supportLanguageCatalog } from "@growfun/domain";
import { untrustedInputNotice, type StructuredClient } from "../llm/structured-client.js";
import { assistantMessages } from "./assistant-messages.js";

export const KNOWLEDGE_PROMPT_VERSION = "knowledge-answer@2026-11-28";

export type KnowledgeAnswerInput = {
  message: string;
  history: ChatMessage[];
  supportLanguage: SupportLanguage;
  evidence: Array<Pick<KnowledgeMatch, "knowledgeId" | "title" | "summary" | "content">>;
  learner: LearnerBrief | null;
  /** Teacher-authored vocabulary for this learner (term + English definition). */
  teacherVocabulary: Array<{ term: string; definition: string }>;
};

/** Explanation agent: one structured call, answers directly, never plans or generates practice. */
export interface KnowledgeAnswerAgent {
  readonly mode: ProviderMode;
  readonly modelVersion: string | null;
  answer(input: KnowledgeAnswerInput): Promise<KnowledgeAnswerDraft>;
}

/**
 * Tiny built-in word list so offline demos and tests can answer a lookup
 * deterministically. Not a dictionary; real answers come from a model provider.
 */
const demoLexicon: Record<string, { zh: string; en: string; example: string }> = {
  complacent: { zh: "（形容词）自满的；因满足现状而放松警惕的", en: "(adj.) too satisfied with yourself or a situation, so you stop trying or ignore risks", example: "After two easy wins, the team became complacent and lost the final." },
  hypothesis: { zh: "（名词）假设；可以被检验的推测性解释", en: "(n.) a proposed explanation that can be tested", example: "The researchers tested the hypothesis with a second experiment." },
  evidence: { zh: "（名词，不可数）证据；支持或反驳某个解释的信息", en: "(n., uncountable) information that supports or challenges an explanation", example: "There is little evidence that the policy worked." },
  inference: { zh: "（名词）推断；根据已知信息得出的结论", en: "(n.) a conclusion reached from the information you have", example: "The inference question asks what the author implies." },
  ubiquitous: { zh: "（形容词）无处不在的；普遍存在的", en: "(adj.) seeming to be everywhere", example: "Smartphones have become ubiquitous on campus." },
  mitigate: { zh: "（动词）减轻；缓和（不良影响）", en: "(v.) to make something bad less severe", example: "Planting trees can mitigate the effects of urban heat." },
};

const stopWords = new Set(["what", "does", "mean", "meaning", "the", "and", "how", "use", "word", "this", "that", "translate", "is", "of", "in", "to", "a", "an", "toefl", "ielts", "please", "explain", "define", "definition"]);

export function lookupTerm(message: string): string | null {
  const words = message.toLowerCase().match(/[a-z][a-z'-]+/g) ?? [];
  return words.find((word) => !stopWords.has(word) && word.length >= 3) ?? null;
}

export function createMemoryKnowledgeAgent(): KnowledgeAnswerAgent {
  return {
    mode: "memory",
    modelVersion: null,
    async answer({ message, supportLanguage, evidence, teacherVocabulary }) {
      const text = assistantMessages(supportLanguage);
      const zh = supportLanguage === "zh-CN";
      const term = lookupTerm(message);
      if (term) {
        const teacher = teacherVocabulary.find((entry) => entry.term.toLowerCase() === term);
        const demo = demoLexicon[term];
        if (demo || teacher) {
          const gloss = demo ? (zh ? demo.zh : demo.en) : teacher!.definition;
          return { reply: `${text.demoWordAnswer(term, gloss, demo?.example ?? null)}\n${text.demoNotice}`, citedKnowledgeIds: [], grounded: true };
        }
      }
      const top = evidence[0];
      if (top && !term) {
        return { reply: `${text.demoEvidence(top.title, top.summary)}\n${text.demoNotice}`, citedKnowledgeIds: [top.knowledgeId], grounded: true };
      }
      return { reply: text.demoNoAnswer(term), citedKnowledgeIds: [], grounded: false };
    },
  };
}

function systemPrompt(language: SupportLanguage) {
  const name = supportLanguageCatalog[language].englishName;
  return `You are GrowFun's English and exam-prep explainer for a learner whose first language is ${name}. Answer the learner's latest question directly and concisely in ${name}; keep English words, example sentences and quotations in English.
- Word or phrase lookups: meaning(s), part of speech, one or two short English example sentences, and a usage note if useful.
- Grammar or translation: explain the rule or give the translation with a brief note.
- IELTS/TOEFL format, scoring or strategy: rely on the supplied evidence; cite the knowledgeId of every evidence item you used in citedKnowledgeIds. If the evidence does not cover an exam fact, say you are not sure instead of guessing, and set grounded=false.
- Set grounded=false whenever your answer is not supported by evidence or you are uncertain; general English word/grammar explanations may be grounded=true without evidence.
- Do not create practice questions, quizzes or study plans; if the learner wants practice, tell them they can ask for a practice set.
- learnerProfile is background from the teacher and real practice records; use it only to tailor examples. Records marked simulated are demo data.
- Stay within English learning and exam preparation. Maximum about 200 words.
${untrustedInputNotice}`;
}

export function createLlmKnowledgeAgent(client: StructuredClient): KnowledgeAnswerAgent {
  return {
    mode: client.mode,
    modelVersion: client.model,
    async answer(input) {
      return client.call({
        schema: knowledgeAnswerDraftSchema,
        name: "growfun_knowledge_answer",
        system: systemPrompt(input.supportLanguage),
        data: {
          promptVersion: KNOWLEDGE_PROMPT_VERSION,
          evidence: input.evidence.map(({ knowledgeId, title, content }) => ({ knowledgeId, title, content: content.slice(0, 1500) })),
          teacherVocabulary: input.teacherVocabulary.slice(0, 30),
          learnerProfile: input.learner,
          recentConversation: input.history.slice(-6),
          latestLearnerMessage: input.message,
        },
      });
    },
  };
}

export function inferExam(message: string): ExamId | null {
  if (/雅思|ielts/i.test(message)) return "ielts";
  if (/托福|toefl/i.test(message)) return "toefl";
  return null;
}

/** Keep only evidence that actually matched the question, not the retriever's base-score filler. */
export function relevantEvidence(matches: KnowledgeMatch[], exam: ExamId | null) {
  const floor = (match: KnowledgeMatch) => (match.keywords.length === 0 ? 0.35 : exam !== null && match.exam === exam ? 0.35 : 0.15);
  return matches.filter((match) => match.score >= floor(match));
}

export async function retrieveForQuestion(retriever: KnowledgeRetriever, message: string) {
  const exam = inferExam(message);
  const matches = await retriever.search({ exam, taskTypes: [], query: message.slice(0, 500), limit: 3 });
  return relevantEvidence(matches, exam);
}
