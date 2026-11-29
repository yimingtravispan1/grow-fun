import { z } from "zod";
import { examIdSchema, taskCatalog, taskTypeSchema } from "./exams.js";
import { defaultSupportLanguage, supportLanguageSchema } from "./locale.js";
import type { LearnerBrief } from "./learning-context.js";
import { providerModeSchema, type ProviderMode } from "./practice.js";

/**
 * Interactions are bounded, multi-turn agent sessions. Each mode is a catalog
 * entry plus an InteractionAgent implementation; new kinds of open-ended
 * English-learning interaction are added as new modes without touching the
 * exam practice pipeline.
 */
export const interactionModeIds = ["speaking_interview", "language_helper"] as const;
export const interactionModeSchema = z.enum(interactionModeIds);
export type InteractionMode = z.infer<typeof interactionModeSchema>;

export const interactionModeCatalog: Record<
  InteractionMode,
  { name: string; nameZh: string; description: string; maxLearnerTurns: number; requiresExam: boolean }
> = {
  speaking_interview: {
    name: "Mock speaking interview",
    nameZh: "口语模拟面试",
    description: "An examiner-style agent asks exam speaking questions one at a time and gives brief coaching in the support language.",
    maxLearnerTurns: 8,
    requiresExam: true,
  },
  language_helper: {
    name: "Language helper",
    nameZh: "语言助手",
    description: "Ask about English words, sentences or grammar in your own language; the helper explains with examples.",
    maxLearnerTurns: 20,
    requiresExam: false,
  },
};

export const interactionStartSchema = z
  .object({
    learnerId: z.string().trim().min(1).max(100).default("demo-learner"),
    mode: interactionModeSchema,
    exam: examIdSchema.nullable().default(null),
    taskType: taskTypeSchema.nullable().default(null),
    topic: z.string().trim().max(200).default(""),
    supportLanguage: supportLanguageSchema.default(defaultSupportLanguage),
  })
  .superRefine((request, context) => {
    const definition = interactionModeCatalog[request.mode];
    if (definition.requiresExam && request.exam === null) {
      context.addIssue({ code: "custom", message: `${request.mode} requires an exam.`, path: ["exam"] });
    }
    if (request.taskType !== null) {
      const task = taskCatalog[request.taskType];
      if (task.exam !== request.exam || task.skill !== "speaking") {
        context.addIssue({ code: "custom", message: "taskType must be a speaking task of the selected exam.", path: ["taskType"] });
      }
    }
  });

export type InteractionStart = z.infer<typeof interactionStartSchema>;

export const learnerTurnSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  inputMode: z.enum(["typed", "speech_transcript"]).default("typed"),
});

export type LearnerTurn = z.infer<typeof learnerTurnSchema>;

export const interactionTurnSchema = z.object({
  role: z.enum(["agent", "learner"]),
  text: z.string().min(1).max(4000),
  /** Optional coaching note in the support language, shown separately from the in-character reply. */
  coaching: z.string().max(1000).nullable(),
  at: z.string().datetime(),
});

export type InteractionTurn = z.infer<typeof interactionTurnSchema>;

export const interactionSessionSchema = z.object({
  id: z.string().min(1),
  request: z.object({
    learnerId: z.string(),
    mode: interactionModeSchema,
    exam: examIdSchema.nullable(),
    taskType: taskTypeSchema.nullable(),
    topic: z.string(),
    supportLanguage: supportLanguageSchema,
  }),
  status: z.enum(["active", "completed"]),
  turns: z.array(interactionTurnSchema),
  learnerTurns: z.number().int().nonnegative(),
  maxLearnerTurns: z.number().int().positive(),
  provenance: z.object({ mode: providerModeSchema, modelVersion: z.string().nullable() }),
});

export type InteractionSession = z.infer<typeof interactionSessionSchema>;

export const agentReplySchema = z.object({
  reply: z.string().min(1).max(4000),
  coaching: z.string().max(1000).nullable(),
  done: z.boolean(),
});

export type AgentReply = z.infer<typeof agentReplySchema>;

export interface InteractionAgent {
  readonly mode: ProviderMode;
  readonly modelVersion: string | null;
  open(request: InteractionStart, learner?: LearnerBrief | null): Promise<AgentReply>;
  respond(input: { session: InteractionSession; learnerText: string; learner?: LearnerBrief | null }): Promise<AgentReply>;
}
