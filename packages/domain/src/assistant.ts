import { z } from "zod";
import { defaultSupportLanguage, supportLanguageSchema } from "./locale.js";
import { learningPlanSchema } from "./planning.js";
import { providerModeSchema } from "./practice.js";

/**
 * One assistant chat turn. Code decides the path: rules first, then a small
 * classifier model, then exactly one specialised agent (or fixed text).
 */
export const turnIntentIds = ["ask_knowledge", "plan_practice", "discuss_item", "off_topic"] as const;
export const turnIntentSchema = z.enum(turnIntentIds);
export type TurnIntent = z.infer<typeof turnIntentSchema>;

/** Contract for the router model. Program code validates and may override it. */
export const turnClassificationSchema = z.object({
  intent: turnIntentSchema,
  confidence: z.number().min(0).max(1),
});
export type TurnClassification = z.infer<typeof turnClassificationSchema>;

export const chatMessageSchema = z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2000) });
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const assistantTurnRequestSchema = z.object({
  learnerId: z.string().trim().min(1).max(100).default("demo-toefl"),
  message: z.string().trim().min(1).max(1000),
  supportLanguage: supportLanguageSchema.default(defaultSupportLanguage),
  messages: z.array(chatMessageSchema).max(10).default([]),
  /**
   * The open practice item, by reference only. The server re-reads the item and
   * the learner's last result from its own stores; item content from the client
   * is never accepted.
   */
  practice: z.object({ setId: z.string().min(1).max(100), itemId: z.string().min(1).max(40) }).strict().nullable().default(null),
  /** Set only when the learner picks an option the assistant offered in a clarifying question. */
  intentHint: z.enum(["ask_knowledge", "plan_practice"]).nullable().default(null),
});
export type AssistantTurnRequest = z.infer<typeof assistantTurnRequestSchema>;
export type AssistantTurnRequestInput = z.input<typeof assistantTurnRequestSchema>;

export const routingSchema = z.object({
  intent: turnIntentSchema.nullable(),
  source: z.enum(["rules", "hint", "memory", "openai", "open_source"]),
  confidence: z.number().min(0).max(1),
});
export type Routing = z.infer<typeof routingSchema>;

const option = z.object({
  label: z.string().min(1).max(60),
  message: z.string().min(1).max(1000),
  intent: z.enum(["ask_knowledge", "plan_practice"]),
});

export const citationSchema = z.object({
  knowledgeId: z.string().min(1),
  title: z.string().min(1),
  sourceTitle: z.string().min(1),
  sourceUrl: z.string().url().nullable(),
});
export type Citation = z.infer<typeof citationSchema>;

// ---------------------------------------------------------------------------
// Knowledge answers (ask_knowledge)
// ---------------------------------------------------------------------------

/** What the explanation agent may return. Citations are bound by the server to retrieved IDs. */
export const knowledgeAnswerDraftSchema = z.object({
  reply: z.string().min(1).max(1500),
  citedKnowledgeIds: z.array(z.string().min(1)).max(4),
  /** false when the answer is not supported by the supplied evidence or the agent is unsure. */
  grounded: z.boolean(),
});
export type KnowledgeAnswerDraft = z.infer<typeof knowledgeAnswerDraftSchema>;

// ---------------------------------------------------------------------------
// In-practice item tutor (discuss_item)
// ---------------------------------------------------------------------------

export const MAX_TUTOR_QUESTIONS_PER_ITEM = 6;
export const itemTutorIntentSchema = z.enum(["question_about_item", "understood", "continue_practice", "exit_practice", "off_topic"]);
export type ItemTutorIntent = z.infer<typeof itemTutorIntentSchema>;
export const itemTutorNextStepSchema = z.enum(["confirm_understanding", "offer_continue_or_exit", "advance", "end_practice", "await_question"]);
export type ItemTutorNextStep = z.infer<typeof itemTutorNextStepSchema>;

/** Tutor agent contract: intent plus a draft explanation. The program owns the next step. */
export const itemTutorDraftSchema = z.object({
  intent: itemTutorIntentSchema,
  confidence: z.number().min(0).max(1),
  /** Must be empty unless intent is question_about_item. */
  reply: z.string().max(1500),
});
export type ItemTutorDraft = z.infer<typeof itemTutorDraftSchema>;

// ---------------------------------------------------------------------------
// Response
// ---------------------------------------------------------------------------

const base = { routing: routingSchema };

export const assistantTurnResponseSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("plan"), plan: learningPlanSchema.extend({ offersOfficialSet: z.boolean() }) }),
  z.object({
    ...base,
    kind: z.literal("answer"),
    reply: z.string().min(1),
    citations: z.array(citationSchema).max(4),
    grounded: z.boolean(),
    provenance: z.object({ mode: providerModeSchema, modelVersion: z.string().nullable() }),
  }),
  z.object({
    ...base,
    kind: z.literal("item_tutor"),
    reply: z.string().min(1),
    tutorIntent: itemTutorIntentSchema,
    nextStep: itemTutorNextStepSchema,
    questionsRemaining: z.number().int().nonnegative(),
    isLastItem: z.boolean(),
    item: z.object({ setId: z.string(), itemId: z.string(), title: z.string(), attempted: z.boolean() }),
    provenance: z.object({ mode: providerModeSchema, modelVersion: z.string().nullable() }),
  }),
  /** Fixed program text: off-topic redirects and clarifying questions. Never model text. */
  z.object({ ...base, kind: z.literal("redirect"), reply: z.string().min(1) }),
  z.object({ ...base, kind: z.literal("clarify"), reply: z.string().min(1), options: z.array(option).max(3) }),
]);
export type AssistantTurnResponse = z.infer<typeof assistantTurnResponseSchema>;
