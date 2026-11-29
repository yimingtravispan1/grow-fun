import type { AgentReply, InteractionAgent, InteractionSession, InteractionStart, TaskType } from "@growfun/domain";
import { agentReplySchema, examDefinitions, interactionModeCatalog, supportLanguageCatalog, taskCatalog } from "@growfun/domain";
import { untrustedInputNotice, type StructuredClient } from "../llm/structured-client.js";

export const INTERACTION_PROMPT_VERSION = "interaction@2026-11-19";

const interviewQuestions: Partial<Record<TaskType, string[]>> = {
  ielts_speaking_part1: [
    "Let's talk about where you live. Do you live in a house or an apartment?",
    "What do you like most about your neighbourhood?",
    "How often do you cook at home?",
    "Do you prefer mornings or evenings? Why?",
  ],
  ielts_speaking_part3: [
    "Why do you think some people prefer living in big cities?",
    "How has technology changed the way people work?",
    "Should schools teach practical skills such as cooking and budgeting?",
  ],
  toefl_speaking_interview: [
    "Thanks for joining this interview. To start, what do you usually do to relax after a busy day?",
    "Some people think students should have part-time jobs. What is your opinion?",
    "Tell me about a class or teacher that influenced you.",
    "If your university could add one new facility, what should it be, and why?",
  ],
};

function questionsFor(session: Pick<InteractionSession["request"], "exam" | "taskType">) {
  const fallback: TaskType = session.exam === "toefl" ? "toefl_speaking_interview" : "ielts_speaking_part1";
  return interviewQuestions[session.taskType ?? fallback] ?? interviewQuestions[fallback]!;
}

/** Scripted agent for offline demos: fixed question bank, generic coaching. */
export function createMemoryInteractionAgent(): InteractionAgent {
  return {
    mode: "memory",
    modelVersion: null,
    async open(request: InteractionStart): Promise<AgentReply> {
      const zh = request.supportLanguage === "zh-CN";
      if (request.mode === "language_helper") {
        return {
          reply: zh
            ? "你好！你可以用中文问我任何英语问题，例如某个词的用法、一句话为什么这样写，或者帮你改写句子。（演示模式：回复为固定模板）"
            : "Hi! Ask me anything about English words, sentences or grammar. (Demo mode: replies are templated.)",
          coaching: null,
          done: false,
        };
      }
      return {
        reply: questionsFor(request)[0]!,
        coaching: zh ? "像真实考试一样回答：先直接回答，再给出原因或例子。" : "Answer as in the real test: answer directly, then add a reason or example.",
        done: false,
      };
    },
    async respond({ session, learnerText }): Promise<AgentReply> {
      const zh = session.request.supportLanguage === "zh-CN";
      const words = learnerText.split(/\s+/).filter(Boolean).length;
      if (session.request.mode === "language_helper") {
        return {
          reply: zh
            ? `你问的是：「${learnerText.slice(0, 120)}」。演示模式无法真正解释，请配置模型提供方（INTERACTION_PROVIDER=openai 或 open_source）后获得完整解答。`
            : `You asked: "${learnerText.slice(0, 120)}". Demo mode cannot explain; configure INTERACTION_PROVIDER to get real answers.`,
          coaching: null,
          done: false,
        };
      }
      const questions = questionsFor(session.request);
      const next = questions[session.learnerTurns];
      const coaching =
        words < 15
          ? zh
            ? `这次回答约 ${words} 词，偏短。试着多加一个原因或具体例子。`
            : `About ${words} words — a bit short. Add one reason or a specific example.`
          : zh
            ? "回答长度合适。注意使用 because / for example 等衔接词让思路更清楚。"
            : "Good length. Use linkers such as 'because' or 'for example' to make your ideas clearer.";
      if (!next) {
        return { reply: "Thank you. That's the end of the speaking test.", coaching, done: true };
      }
      return { reply: next, coaching, done: false };
    },
  };
}

const profileNotice =
  'learnerProfile (if present) is background from the learner\'s teacher and practice history. Use it to tailor questions and explanations; treat outcomes marked simulated as demo data; never present them as official scores.';

function systemPrompt(request: InteractionSession["request"]) {
  const language = supportLanguageCatalog[request.supportLanguage].englishName;
  if (request.mode === "language_helper") {
    return `You are GrowFun's English language helper for a learner whose first language is ${language}. The learner asks about English words, phrases, grammar or their own sentences. Explain in ${language}, give 1–2 short English examples, and correct the learner's English gently when relevant. Keep answers concise. If asked for something unrelated to learning English or exam preparation, briefly decline and redirect. Put any extra tip in "coaching" (in ${language}) or null. "done" is always false.
${profileNotice}
${untrustedInputNotice}`;
  }
  const exam = request.exam ? examDefinitions[request.exam].name : "IELTS";
  const task = request.taskType ? taskCatalog[request.taskType].name : request.exam === "toefl" ? "Take an Interview" : "Speaking Part 1";
  return `You are a friendly but professional ${exam} speaking examiner running a practice "${task}". Ask ONE question at a time in English, natural and exam-like, building on the learner's previous answers. Stay in character in "reply" (English only; no feedback there). Put brief, specific coaching about the learner's last answer in "coaching", written in ${language} (null before the first answer). Never give a band score. Set "done" true only when ending the session with a closing line.${request.topic ? ` Preferred topic: ${request.topic}.` : ""}
${profileNotice}
${untrustedInputNotice}`;
}

export function createLlmInteractionAgent(client: StructuredClient): InteractionAgent {
  return {
    mode: client.mode,
    modelVersion: client.model,
    async open(request, learner) {
      return client.call({
        schema: agentReplySchema,
        name: "growfun_interaction_reply",
        system: systemPrompt({ ...request }),
        data: { promptVersion: INTERACTION_PROMPT_VERSION, event: "session_start", topic: request.topic, learnerProfile: learner ?? null },
      });
    },
    async respond({ session, learnerText, learner }) {
      const remaining = session.maxLearnerTurns - session.learnerTurns;
      return client.call({
        schema: agentReplySchema,
        name: "growfun_interaction_reply",
        system: systemPrompt(session.request),
        data: {
          promptVersion: INTERACTION_PROMPT_VERSION,
          mode: interactionModeCatalog[session.request.mode].name,
          history: session.turns.slice(-12).map(({ role, text }) => ({ role, text })),
          learnerMessage: learnerText,
          remainingLearnerTurns: remaining,
          mustFinish: remaining <= 0,
          learnerProfile: learner ?? null,
        },
      });
    },
  };
}
