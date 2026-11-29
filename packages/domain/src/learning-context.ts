import { z } from "zod";

export const teacherMaterialSchema = z.object({
  id: z.string().min(1), learnerId: z.string().min(1), courseId: z.string().min(1),
  version: z.number().int().positive(), updatedAt: z.string().datetime(),
  title: z.string().min(1).max(200), content: z.string().min(1).max(10000),
  vocabulary: z.array(z.object({ term: z.string().min(1), definition: z.string().min(1) })).max(100),
  objectives: z.array(z.string().min(1)).max(20),
  status: z.enum(["draft", "published"]), simulated: z.boolean(),
});

export const learningRecordSchema = z.object({
  id: z.string().min(1), learnerId: z.string().min(1), courseId: z.string().min(1),
  concept: z.string().min(1), observedAt: z.string().datetime(),
  outcome: z.enum(["incorrect", "needs_review", "mastered"]),
  evidence: z.string().min(1), simulated: z.boolean(),
});

export const learningContextSchema = z.object({
  teacherMaterials: z.array(teacherMaterialSchema).max(3),
  learningRecords: z.array(learningRecordSchema).max(20),
  reviewConcepts: z.array(z.string()).max(20),
  notes: z.array(z.string()).max(10),
});

export type LearningContext = z.infer<typeof learningContextSchema>;

export type LearningContextRequest = { learnerId: string; courseId: string; reviewMode?: "new" | "adaptive" };

/** Short factual learner background handed to conversational agents as data. */
export type LearnerBrief = {
  teacherFocus: string[];
  recentOutcomes: Array<Pick<z.infer<typeof learningRecordSchema>, "concept" | "outcome" | "evidence" | "simulated">>;
  reviewConcepts: string[];
};

export interface LearningContextSource {
  load(request: LearningContextRequest): Promise<LearningContext>;
}
