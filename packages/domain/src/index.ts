import { z } from "zod";

export * from "./exams.js";
export * from "./locale.js";
export * from "./knowledge.js";
export * from "./practice.js";
export * from "./assessment.js";
export * from "./interaction.js";
export * from "./learner-history.js";
export * from "./learning-context.js";
export * from "./planning.js";
export * from "./assistant.js";

export const learnerFeedbackSchema = z.object({
  targetId: z.string().min(1).max(100),
  helpful: z.boolean(),
  note: z.string().trim().max(500).default(""),
});

export type LearnerFeedback = z.infer<typeof learnerFeedbackSchema>;
