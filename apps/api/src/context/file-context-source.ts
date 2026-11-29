import { readFile } from "node:fs/promises";
import { z } from "zod";
import { teacherMaterialSchema, learningRecordSchema, learningContextSchema } from "@growfun/domain";
import type { LearningContextSource } from "@growfun/domain";

const datasetSchema = z.object({
  teacherMaterials: z.array(teacherMaterialSchema),
  learningRecords: z.array(learningRecordSchema),
});

// Local demo adapter. A production adapter must resolve learner identity from authentication.
export function createFileContextSource(
  path = new URL("../data/learning-context.json", import.meta.url),
): LearningContextSource {
  return {
    async load(request) {
      const data = datasetSchema.parse(JSON.parse(await readFile(path, "utf8")));
      const belongsToLearner = (item: { learnerId: string; courseId: string }) =>
        item.learnerId === request.learnerId && item.courseId === request.courseId;
      const latest = new Map<string, z.infer<typeof teacherMaterialSchema>>();
      for (const item of data.teacherMaterials.filter(belongsToLearner)) {
        if (item.status !== "published") continue;
        const previous = latest.get(item.id);
        if (!previous || item.version > previous.version ||
          (item.version === previous.version && item.updatedAt > previous.updatedAt)) latest.set(item.id, item);
      }
      const teacherMaterials = [...latest.values()]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
      const latestRecords = new Map<string, z.infer<typeof learningRecordSchema>>();
      for (const record of data.learningRecords.filter(belongsToLearner)) {
        const previous = latestRecords.get(record.concept);
        if (!previous || record.observedAt > previous.observedAt) latestRecords.set(record.concept, record);
      }
      const learningRecords = [...latestRecords.values()]
        .sort((a, b) => b.observedAt.localeCompare(a.observedAt)).slice(0, 20);
      return learningContextSchema.parse({
        teacherMaterials, learningRecords,
        reviewConcepts: request.reviewMode === "new" ? [] : learningRecords
          .filter(item => item.outcome !== "mastered").map(item => item.concept),
        notes: [
          "教师材料限定近期重点；权威检索资料提供教学依据；学生记录决定复习重点。",
          ...(!teacherMaterials.length ? ["未找到该学生及课程的教师材料，本次仅依据目标和教学知识生成。"] : []),
          "本地演示数据，不包含托福 OG 或剑桥教材原文；不代表官方试题。",
        ],
      });
    },
  };
}
