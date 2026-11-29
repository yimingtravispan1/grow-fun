import { z } from "zod";
import { criterionIdSchema, examIdSchema, taskTypeSchema } from "./exams.js";
import { interactionModeSchema } from "./interaction.js";

/**
 * Append-only learner history. Every event is written by program code from an
 * actual attempt, assessment or session — never by a model — so later agents
 * can cite it as observed evidence.
 */
const base = {
  id: z.string().min(1),
  learnerId: z.string().min(1).max(100),
  at: z.string().datetime(),
};

export const learnerEventSchema = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("objective_result"),
    exam: examIdSchema,
    taskType: taskTypeSchema,
    setId: z.string().min(1),
    itemId: z.string().min(1),
    source: z.enum(["generated", "official"]),
    correct: z.number().int().nonnegative(),
    total: z.number().int().positive(),
    targetSkills: z.array(z.string().min(1).max(80)).max(6),
  }),
  z.object({
    ...base,
    type: z.literal("assessment"),
    exam: examIdSchema,
    taskType: taskTypeSchema,
    setId: z.string().min(1),
    itemId: z.string().min(1),
    status: z.enum(["estimated", "needs_retry", "needs_review"]),
    estimatedBand: z.number().nullable(),
    criteria: z.array(z.object({ criterion: criterionIdSchema, band: z.number().nullable() })).max(8),
  }),
  z.object({
    ...base,
    type: z.literal("interaction"),
    sessionId: z.string().min(1),
    mode: interactionModeSchema,
    exam: examIdSchema.nullable(),
    taskType: taskTypeSchema.nullable(),
    learnerTurns: z.number().int().nonnegative(),
    completed: z.boolean(),
  }),
]);

export type LearnerEvent = z.infer<typeof learnerEventSchema>;
export type LearnerEventInput = LearnerEvent extends infer E ? (E extends LearnerEvent ? Omit<E, "id" | "at"> : never) : never;

export interface LearnerHistoryStore {
  append(event: LearnerEventInput): Promise<LearnerEvent>;
  list(learnerId: string, limit?: number): Promise<LearnerEvent[]>;
}
