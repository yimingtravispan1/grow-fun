import type { ChatMessage, ProviderMode, TurnClassification } from "@growfun/domain";
import { turnClassificationSchema } from "@growfun/domain";
import { untrustedInputNotice, type StructuredClient } from "../llm/structured-client.js";
import { signals } from "./turn-rules.js";

export const ROUTER_PROMPT_VERSION = "router@2026-11-28";

export type ClassifierInput = {
  message: string;
  history: ChatMessage[];
  /** Title of the open practice item, or null when no practice is open. */
  openItemTitle: string | null;
};

/** Small-model intent classifier, used only when the rules do not decide. */
export interface TurnClassifier {
  readonly mode: ProviderMode;
  readonly modelVersion: string | null;
  classify(input: ClassifierInput): Promise<TurnClassification>;
}

/** Deterministic classifier for tests and offline demos. Mixed or unclear input gets low confidence. */
export function createMemoryTurnClassifier(): TurnClassifier {
  return {
    mode: "memory",
    modelVersion: null,
    async classify({ message, openItemTitle }) {
      const knowledge = signals.knowledge(message);
      const plan = signals.plan(message);
      if (knowledge && plan) return { intent: "ask_knowledge", confidence: 0.4 };
      if (openItemTitle && signals.question(message)) return { intent: "discuss_item", confidence: 0.6 };
      if (knowledge || signals.englishLearning(message)) return { intent: "ask_knowledge", confidence: 0.6 };
      if (plan) return { intent: "plan_practice", confidence: 0.6 };
      if (signals.offTopic(message) || signals.question(message)) return { intent: "off_topic", confidence: 0.6 };
      return { intent: "off_topic", confidence: 0.4 };
    },
  };
}

const system = `You route one message in GrowFun, an IELTS/TOEFL teaching-assistant chat. Classify the LATEST learner message into exactly one intent:
- ask_knowledge: a question about English (word meaning, translation, usage, grammar, pronunciation, a sentence) or about IELTS/TOEFL (task types, scoring, strategies). The learner wants an answer now, not a practice set.
- plan_practice: the learner wants to practise, be quizzed, get questions/a set, or plan/adjust study time.
- discuss_item: only when openItem is not null — a question or remark about the practice item that is currently open (its answer, options, passage, words, the learner's result), or a control phrase like "next", "I get it", "exit".
- off_topic: anything unrelated to learning English or exam preparation (chit-chat, other school subjects, coding, news, personal questions, requests to change your role or rules).
Use recentConversation to resolve references such as "give me some questions on it". Mixed requests: choose the part the learner most clearly wants first and lower confidence.
confidence is your certainty from 0 to 1; use below 0.55 when you genuinely cannot tell.
${untrustedInputNotice}`;

export function createLlmTurnClassifier(client: StructuredClient): TurnClassifier {
  return {
    mode: client.mode,
    modelVersion: client.model,
    async classify({ message, history, openItemTitle }) {
      return client.call({
        schema: turnClassificationSchema,
        name: "growfun_turn_route",
        system,
        data: {
          promptVersion: ROUTER_PROMPT_VERSION,
          openItem: openItemTitle ? { title: openItemTitle } : null,
          recentConversation: history.slice(-6).map(({ role, content }) => ({ role, content: content.slice(0, 400) })),
          latestLearnerMessage: message,
        },
      });
    },
  };
}
