import { z } from "zod";

export const readingSkillSchema = z.enum(["factual", "vocabulary", "inference", "reference", "purpose", "insert-text", "select-sentence", "simplification"]);
export const readingTaskTypeSchema = z.enum(["complete_words", "daily_life", "academic_passage"]);
export type ReadingTaskType = z.infer<typeof readingTaskTypeSchema>;
export type ReadingSkill = z.infer<typeof readingSkillSchema>;
export const planningRequestSchema = z.object({
  learnerId: z.string().trim().min(1).max(100).default("demo-toefl"),
  courseId: z.string().trim().min(1).max(100).default("academic-english"),
  exam: z.enum(["toefl_2026", "ielts_academic"]).default("toefl_2026"),
  section: z.enum(["reading", "writing", "listening", "speaking"]).default("reading"),
  prompt: z.string().trim().min(2).max(1000),
  minutesAvailable: z.number().int().min(5).max(30).default(10),
  requestedSkill: readingSkillSchema.nullable().default(null),
  requestedTaskType: readingTaskTypeSchema.nullable().default(null),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2000) })).max(10).default([]),
});
export type PlanningRequest = z.infer<typeof planningRequestSchema>;
// The model selects a plan, not free-form student ability claims. All user-facing
// prose is rendered by the server from this validated selection and known records.
export const planSubmissionSchema = z.object({
  strategy: z.enum(["diagnostic", "targeted", "personalized"]),
  tasks: z.array(z.object({
    taskType: readingTaskTypeSchema,
    skill: readingSkillSchema.nullable(),
    questionCount: z.number().int().min(1).max(10),
    minutes: z.number().int().min(1).max(15),
    memoryRecordIds: z.array(z.string().min(1)).max(10),
  }).strict()).min(1).max(3),
}).strict();
export type PlanSubmission = z.infer<typeof planSubmissionSchema>;
export const planDraftSchema = planSubmissionSchema.extend({
  title: z.string().min(1).max(120),
  rationale: z.string().min(1).max(600),
  tasks: z.array(planSubmissionSchema.shape.tasks.element.extend({ objective: z.string().min(1).max(200),
    evidenceIds: z.array(z.string().min(1)).min(1).max(3) })).min(1).max(3),
  uncertainties: z.array(z.string().min(1).max(240)).min(1).max(5),
  nextStep: z.string().min(1).max(300),
});
export type PlanDraft = z.infer<typeof planDraftSchema>;
export const learningPlanSchema = z.object({
  id: z.string(), status: z.enum(["ready", "insufficient_evidence", "unsupported"]),
  message: z.string(), provider: z.enum(["openai", "qwen", "memory"]),
  memoryBasis: z.enum(["none", "simulated", "observed"]),
  draft: planDraftSchema.nullable(),
  evidence: z.array(z.object({ id: z.string(), title: z.string(), source: z.string(), pages: z.array(z.number().int()) })),
  trace: z.array(z.object({ tool: z.string(), detail: z.string() })),
  execution: z.object({ model: z.string().nullable(), modelCalls: z.number().int(),
    inputTokens: z.number().int(), outputTokens: z.number().int(), requestIds: z.array(z.string()) }),
});
export type LearningPlan = z.infer<typeof learningPlanSchema>;
export interface LearningPlanner { plan(request: PlanningRequest): Promise<LearningPlan>; }
