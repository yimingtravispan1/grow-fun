import { z } from "zod";
import {
  accentSchema,
  examDefinitions,
  examIdSchema,
  taskCatalog,
  taskTypeSchema,
} from "./exams.js";
import { evidenceSchema, type KnowledgeMatch } from "./knowledge.js";
import { defaultSupportLanguage, supportLanguageSchema } from "./locale.js";

export type ProviderMode = "memory" | "openai" | "open_source";
export const providerModeSchema = z.enum(["memory", "openai", "open_source"]);

// ---------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------

export const practiceSetRequestSchema = z
  .object({
    learnerId: z.string().trim().min(1).max(100).default("demo-learner"),
    exam: examIdSchema,
    taskTypes: z.array(taskTypeSchema).min(1).max(4),
    focus: z.string().trim().min(2).max(500),
    targetScore: z.number().min(0).max(9).nullable().default(null),
    supportLanguage: supportLanguageSchema.default(defaultSupportLanguage),
    accent: accentSchema.default("en-US"),
    minutesAvailable: z.number().int().min(5).max(90).default(30),
  })
  .superRefine((request, context) => {
    if (new Set(request.taskTypes).size !== request.taskTypes.length) {
      context.addIssue({ code: "custom", message: "Task types must be unique.", path: ["taskTypes"] });
    }
    for (const [index, taskType] of request.taskTypes.entries()) {
      if (taskCatalog[taskType].exam !== request.exam) {
        context.addIssue({ code: "custom", message: `${taskType} does not belong to ${request.exam}.`, path: ["taskTypes", index] });
      }
    }
    const scale = examDefinitions[request.exam].scale;
    if (request.targetScore !== null && (request.targetScore < scale.min || request.targetScore > scale.max)) {
      context.addIssue({ code: "custom", message: `targetScore must be within ${scale.label}.`, path: ["targetScore"] });
    }
  });

export type PracticeSetRequest = z.infer<typeof practiceSetRequestSchema>;
export type PracticeSetRequestInput = z.input<typeof practiceSetRequestSchema>;

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export function sentenceTokens(value: string) {
  return value.toLocaleLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
}

const choiceQuestionSchema = z.object({
  kind: z.literal("choice"),
  id: z.string().min(1).max(40),
  prompt: z.string().min(1).max(400),
  choices: z.array(z.string().min(1).max(240)).min(2).max(5),
  answer: z.string().min(1).max(240),
  explanation: z.string().min(1).max(500),
});

const shortAnswerQuestionSchema = z.object({
  kind: z.literal("short_answer"),
  id: z.string().min(1).max(40),
  prompt: z.string().min(1).max(400),
  acceptedAnswers: z.array(z.string().min(1).max(80)).min(1).max(5),
  explanation: z.string().min(1).max(500),
});

const orderingQuestionSchema = z.object({
  kind: z.literal("ordering"),
  id: z.string().min(1).max(40),
  prompt: z.string().min(1).max(400),
  fragments: z.array(z.string().min(1).max(60)).min(3).max(12),
  answer: z.string().min(1).max(300),
  explanation: z.string().min(1).max(500),
});

export const practiceQuestionSchema = z.discriminatedUnion("kind", [
  choiceQuestionSchema,
  shortAnswerQuestionSchema,
  orderingQuestionSchema,
]);

export type PracticeQuestion = z.infer<typeof practiceQuestionSchema>;

export const openTaskSchema = z.object({
  prompt: z.string().min(1).max(1500),
  preparationSeconds: z.number().int().min(0).max(120).nullable(),
  sampleResponse: z.string().min(1).max(3000),
  usefulLanguage: z.array(z.string().min(1).max(160)).max(8),
});

export const glossaryEntrySchema = z.object({
  term: z.string().min(1).max(80),
  explanation: z.string().min(1).max(200),
});

export const practiceItemSchema = z
  .object({
    id: z.string().min(1).max(40),
    taskType: taskTypeSchema,
    title: z.string().min(1).max(120),
    /** Written in the learner's support language. */
    instructions: z.string().min(1).max(600),
    stimulus: z.string().max(6000),
    questions: z.array(practiceQuestionSchema).max(10),
    openTask: openTaskSchema.nullable(),
    glossary: z.array(glossaryEntrySchema).max(10),
    targetSkills: z.array(z.string().min(1).max(80)).min(1).max(6),
    evidenceIds: z.array(z.string().min(1)).min(1).max(5),
    durationMinutes: z.number().int().min(1).max(60),
  })
  .superRefine((item, context) => {
    const definition = taskCatalog[item.taskType];
    if (definition.stimulusMode !== "none" && item.stimulus.trim().length === 0) {
      context.addIssue({ code: "custom", message: `${item.taskType} needs a stimulus.`, path: ["stimulus"] });
    }

    if (definition.responseMode === "objective") {
      if (item.openTask !== null) {
        context.addIssue({ code: "custom", message: "Objective tasks must not include an open task.", path: ["openTask"] });
      }
      if (item.questions.length === 0) {
        context.addIssue({ code: "custom", message: "Objective tasks need at least one question.", path: ["questions"] });
      }
    } else {
      if (item.openTask === null) {
        context.addIssue({ code: "custom", message: "Written and spoken tasks need an open task.", path: ["openTask"] });
      }
      if (item.questions.length !== 0) {
        context.addIssue({ code: "custom", message: "Written and spoken tasks must not include objective questions.", path: ["questions"] });
      }
    }

    const ids = new Set<string>();
    for (const [index, question] of item.questions.entries()) {
      if (ids.has(question.id)) {
        context.addIssue({ code: "custom", message: "Question IDs must be unique within an item.", path: ["questions", index, "id"] });
      }
      ids.add(question.id);

      if (!definition.questionKinds.includes(question.kind)) {
        context.addIssue({ code: "custom", message: `${item.taskType} does not use ${question.kind} questions.`, path: ["questions", index, "kind"] });
      }
      if (question.kind === "choice") {
        if (new Set(question.choices).size !== question.choices.length) {
          context.addIssue({ code: "custom", message: "Choices must be unique.", path: ["questions", index, "choices"] });
        }
        if (!question.choices.includes(question.answer)) {
          context.addIssue({ code: "custom", message: "The answer must be one of the choices.", path: ["questions", index, "answer"] });
        }
      }
      if (question.kind === "ordering") {
        const fromFragments = question.fragments.flatMap(sentenceTokens).sort().join(" ");
        const fromAnswer = sentenceTokens(question.answer).sort().join(" ");
        if (fromFragments !== fromAnswer) {
          context.addIssue({ code: "custom", message: "Ordering fragments must contain exactly the words of the answer.", path: ["questions", index, "fragments"] });
        }
      }
    }
  });

export type PracticeItem = z.infer<typeof practiceItemSchema>;

// ---------------------------------------------------------------------------
// Draft (model output) and published set
// ---------------------------------------------------------------------------

const practiceDraftBaseSchema = z.object({
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(500),
  studyObjectives: z.array(z.string().min(1).max(200)).min(1).max(4),
  items: z.array(practiceItemSchema).min(1).max(6),
  studyTip: z.string().min(1).max(500),
  riskFlags: z.array(z.string().min(1).max(200)).max(5),
});

export const practiceDraftSchema = practiceDraftBaseSchema.superRefine((draft, context) => {
  const ids = new Set<string>();
  for (const [index, item] of draft.items.entries()) {
    if (ids.has(item.id)) {
      context.addIssue({ code: "custom", message: "Item IDs must be unique.", path: ["items", index, "id"] });
    }
    ids.add(item.id);
  }
});

export type PracticeDraft = z.infer<typeof practiceDraftSchema>;

export const practiceReviewResultSchema = z.object({
  decision: z.enum(["pass", "revise"]),
  issues: z.array(z.string().min(1).max(300)).max(8),
  strengths: z.array(z.string().min(1).max(300)).max(5),
});

export type PracticeReviewResult = z.infer<typeof practiceReviewResultSchema>;

export const workflowEventSchema = z.object({
  state: z.enum(["received", "retrieved", "generated", "validated", "reviewed", "revising", "published"]),
  detail: z.string().min(1).max(400),
  at: z.string().datetime(),
});

export const practiceSetSchema = practiceDraftBaseSchema.omit({ riskFlags: true }).extend({
  id: z.string().min(1),
  version: z.string().min(1),
  /** generated = original GrowFun content; official = loaded unchanged from a licensed local question bank. */
  origin: z.enum(["generated", "official"]).default("generated"),
  officialSource: z
    .object({ title: z.string().min(1), file: z.string().min(1), questionPdfPage: z.number().int().positive(), answerPdfPage: z.number().int().positive() })
    .nullable()
    .default(null),
  request: z.object({
    learnerId: z.string(),
    exam: examIdSchema,
    taskTypes: z.array(taskTypeSchema),
    focus: z.string(),
    targetScore: z.number().nullable(),
    supportLanguage: supportLanguageSchema,
    accent: accentSchema,
    minutesAvailable: z.number().int(),
  }),
  evidence: z.array(evidenceSchema).min(1).max(6),
  orchestration: z.object({
    workflowId: z.string().min(1),
    status: z.literal("published"),
    events: z.array(workflowEventSchema).min(5).max(12),
    generation: z.object({
      source: providerModeSchema,
      modelVersion: z.string().min(1).nullable(),
      attempts: z.number().int().min(1).max(2),
    }),
    review: z.object({
      status: z.enum(["not_required", "passed", "revised"]),
      source: providerModeSchema.nullable(),
      modelVersion: z.string().min(1).nullable(),
      reasons: z.array(z.string().min(1).max(300)).max(8),
    }),
    novelty: z.object({
      comparedSets: z.number().int().nonnegative(),
      exactDuplicates: z.number().int().nonnegative(),
      nearDuplicates: z.number().int().nonnegative(),
    }),
    validationChecks: z.array(z.string().min(1)).min(1).max(14),
  }),
});

export type PracticeSet = z.infer<typeof practiceSetSchema>;

export type RecentPracticeSummary = Pick<PracticeSet, "id" | "title" | "items">;

/**
 * Learner-facing view: answer keys, explanations and sample responses stay on
 * the server until the learner submits.
 */
export function toLearnerView(set: PracticeSet) {
  return {
    ...set,
    items: set.items.map((item) => ({
      ...item,
      questions: item.questions.map((question) => {
        if (question.kind === "choice") return { kind: question.kind, id: question.id, prompt: question.prompt, choices: question.choices };
        if (question.kind === "ordering") {
          // Never reveal the authored order: present fragments alphabetically.
          const fragments = [...question.fragments].sort((left, right) => left.localeCompare(right, "en"));
          return { kind: question.kind, id: question.id, prompt: question.prompt, fragments };
        }
        return { kind: question.kind, id: question.id, prompt: question.prompt };
      }),
      openTask: item.openTask
        ? { prompt: item.openTask.prompt, preparationSeconds: item.openTask.preparationSeconds, usefulLanguage: item.openTask.usefulLanguage }
        : null,
    })),
  };
}

export type LearnerPracticeSet = ReturnType<typeof toLearnerView>;
export type LearnerPracticeItem = LearnerPracticeSet["items"][number];

// ---------------------------------------------------------------------------
// Ports
// ---------------------------------------------------------------------------

export interface PracticeGenerationAgent {
  readonly mode: ProviderMode;
  readonly modelVersion: string | null;
  generate(input: {
    request: PracticeSetRequest;
    evidence: KnowledgeMatch[];
    recentSets: RecentPracticeSummary[];
    revisionIssues: string[];
  }): Promise<PracticeDraft>;
}

export interface PracticeReviewAgent {
  readonly mode: ProviderMode;
  readonly modelVersion: string | null;
  review(input: {
    request: PracticeSetRequest;
    draft: PracticeDraft;
    evidence: KnowledgeMatch[];
  }): Promise<PracticeReviewResult>;
}

export interface PracticeOrchestrator {
  generate(input: PracticeSetRequest): Promise<PracticeSet>;
}
