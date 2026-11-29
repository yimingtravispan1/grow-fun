import { z } from "zod";
import { examIdSchema, taskTypeSchema, type ExamId, type TaskType } from "./exams.js";

export const evidenceSchema = z.object({
  knowledgeId: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  sourceTitle: z.string().min(1),
  /** Null for internal teaching notes that have no public source yet. */
  sourceUrl: z.string().url().nullable(),
  reviewStatus: z.enum(["reviewed", "pending_expert_review"]),
  score: z.number().min(0).max(1),
});

export type Evidence = z.infer<typeof evidenceSchema>;

export const knowledgeQuerySchema = z.object({
  exam: examIdSchema.nullable().default(null),
  taskTypes: z.array(taskTypeSchema).max(6).default([]),
  query: z.string().trim().min(1).max(500),
  limit: z.number().int().min(1).max(6).optional(),
});

export type KnowledgeQuery = z.infer<typeof knowledgeQuerySchema>;

export type KnowledgeMatch = Evidence & {
  content: string;
  keywords: string[];
  /** "general" applies to every exam (e.g. L1 transfer notes). */
  exam: ExamId | "general";
  taskTypes: TaskType[];
};

export interface KnowledgeRetriever {
  search(input: KnowledgeQuery): Promise<KnowledgeMatch[]>;
}
