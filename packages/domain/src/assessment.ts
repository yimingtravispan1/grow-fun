import { z } from "zod";
import { criterionIdSchema, examIdSchema, taskTypeSchema, type CriterionId, type ExamId, type TaskType } from "./exams.js";
import { supportLanguageSchema, type SupportLanguage } from "./locale.js";
import { providerModeSchema, type ProviderMode } from "./practice.js";

// ---------------------------------------------------------------------------
// Objective items (graded by program code)
// ---------------------------------------------------------------------------

export const objectiveSubmissionSchema = z.object({
  answers: z
    .array(z.object({ questionId: z.string().min(1).max(40), response: z.string().max(400) }))
    .min(1)
    .max(10),
});

export type ObjectiveSubmission = z.infer<typeof objectiveSubmissionSchema>;

export const objectiveResultSchema = z.object({
  setId: z.string().min(1),
  itemId: z.string().min(1),
  correct: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  results: z.array(
    z.object({
      questionId: z.string().min(1),
      response: z.string(),
      isCorrect: z.boolean(),
      correctAnswer: z.string().min(1),
      explanation: z.string().min(1),
    }),
  ),
});

export type ObjectiveResult = z.infer<typeof objectiveResultSchema>;

// ---------------------------------------------------------------------------
// Open responses (writing, speaking transcripts)
// ---------------------------------------------------------------------------

export const openResponseSubmissionSchema = z.object({
  response: z.string().trim().max(8000),
  source: z.enum(["typed", "speech_transcript"]),
  durationSeconds: z.number().int().min(0).max(3600).nullable().default(null),
});

export type OpenResponseSubmission = z.infer<typeof openResponseSubmissionSchema>;

export const correctionSchema = z.object({
  original: z.string().min(1).max(300),
  suggestion: z.string().min(1).max(300),
  explanation: z.string().min(1).max(300),
});

export const criterionAssessmentSchema = z.object({
  criterionId: criterionIdSchema,
  status: z.enum(["estimated", "not_assessed"]),
  band: z.number().nullable(),
  /** Short quotes from the learner's own response that justify the band. */
  evidence: z.array(z.string().min(1).max(300)).max(4),
  feedback: z.string().min(1).max(600),
  improvements: z.array(z.string().min(1).max(300)).max(4),
});

export type CriterionAssessment = z.infer<typeof criterionAssessmentSchema>;

export const responseAssessmentSchema = z.object({
  id: z.string().min(1),
  setId: z.string().min(1),
  itemId: z.string().min(1),
  exam: examIdSchema,
  taskType: taskTypeSchema,
  status: z.enum(["estimated", "needs_retry", "needs_review"]),
  estimatedBand: z.number().nullable(),
  scale: z.object({ min: z.number(), max: z.number(), step: z.number(), label: z.string() }),
  /** Fraction of the task's criteria that were actually estimated. */
  coverage: z.number().min(0).max(1),
  criteria: z.array(criterionAssessmentSchema).min(1),
  corrections: z.array(correctionSchema).max(8),
  summary: z.string().min(1).max(800),
  nextStep: z.string().min(1).max(400),
  confidence: z.number().min(0).max(1),
  disclaimer: z.string().min(1),
  supportLanguage: supportLanguageSchema,
  provenance: z.object({
    mode: providerModeSchema,
    modelVersion: z.string().nullable(),
    rubricVersion: z.string().min(1),
    createdAt: z.string().datetime(),
  }),
});

export type ResponseAssessment = z.infer<typeof responseAssessmentSchema>;

/** What a model-backed assessor returns for the criteria it is allowed to estimate. */
export const modelAssessmentSchema = z.object({
  criteria: z
    .array(
      z.object({
        criterionId: criterionIdSchema,
        band: z.number(),
        evidence: z.array(z.string().min(1).max(300)).max(4),
        feedback: z.string().min(1).max(600),
        improvements: z.array(z.string().min(1).max(300)).max(4),
      }),
    )
    .min(1)
    .max(5),
  corrections: z.array(correctionSchema).max(8),
  summary: z.string().min(1).max(800),
  nextStep: z.string().min(1).max(400),
  confidence: z.number().min(0).max(1),
});

export type ModelAssessment = z.infer<typeof modelAssessmentSchema>;

export interface ResponseAssessmentProvider {
  readonly mode: ProviderMode;
  readonly modelVersion: string | null;
  assess(input: {
    exam: ExamId;
    taskType: TaskType;
    criteria: CriterionId[];
    scale: { min: number; max: number; step: number };
    instructions: string;
    stimulus: string;
    taskPrompt: string;
    response: string;
    responseSource: OpenResponseSubmission["source"];
    supportLanguage: SupportLanguage;
  }): Promise<ModelAssessment>;
}
