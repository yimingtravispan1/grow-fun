import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { KnowledgeRetriever, LearningContextSource, PlanningRequest, ReadingSkill, ReadingTaskType } from "@growfun/domain";
import { localDataUrl } from "../local-data.js";
import { guideUnits } from "./reading-rules.js";

export const readingCapabilities = [
  { skill: "factual", label: "事实与否定事实", unitId: "factual" },
  { skill: "vocabulary", label: "语境词汇", unitId: "vocabulary" },
  { skill: "inference", label: "推断", unitId: "inference" },
  { skill: "reference", label: "指代", unitId: "reference" },
  { skill: "purpose", label: "修辞目的", unitId: "purpose" },
  { skill: "insert-text", label: "句子插入", unitId: "insert-text" },
  { skill: "select-sentence", label: "选择句子", unitId: "select-sentence" },
  { skill: "simplification", label: "句子简化", unitId: "simplification" },
] as const;

const unitSchema = z.object({ id: z.string(), title: z.string(), section: z.string(),
  pages: z.array(z.number().int()), text: z.string(), sourceHash: z.string() });

export function createPlanningTools(retriever: KnowledgeRetriever, source: LearningContextSource, options: { unitsPath?: URL; indexPath?: URL } = {}) {
  return {
    async context(request: PlanningRequest) {
      return source.load({ learnerId: request.learnerId, courseId: request.courseId });
    },
    async search(query: string, selection?: { taskType: ReadingTaskType; skill: ReadingSkill | null }) {
      const units = z.array(unitSchema).parse(JSON.parse(await readFile(
        options.unitsPath ?? localDataUrl("rag/og-text/units.json"), "utf8")));
      // A known task/skill is an exact metadata lookup, not a fuzzy search for an
      // already-known identifier. Cite only chunks actually present in the index.
      if (selection) {
        const index = z.object({ chunks: z.array(z.object({ id: z.string(), unitId: z.string(), sourceHash: z.string(), pages: z.array(z.number().int()) })) })
          .parse(JSON.parse(await readFile(options.indexPath ?? localDataUrl("rag/og-text/index.json"), "utf8")));
        return guideUnits(selection.taskType, selection.skill).flatMap(id => {
          const unit = units.find(u => u.id === id && u.section === "reading");
          const chunk = index.chunks.find(c => c.unitId === id && c.sourceHash === unit?.sourceHash && unit.pages.includes(c.pages[0]!));
          return unit && chunk ? [{ id: chunk.id, unitId: unit.id, title: unit.title,
            // 1 denotes an exact identifier match, not semantic confidence.
            source: "ETS Official Guide Pocket Edition 2026", pages: unit.pages, content: unit.text, score: 1 }] : [];
        });
      }
      const hits = await retriever.search({ exam: "toefl", taskTypes: [], query: `TOEFL 2026 reading 阅读 ${query}`, limit: 3 });
      // Hydrate complete parent units; a random pedagogy retriever is not accepted as OG evidence.
      return hits.flatMap(hit => {
        const unit = units.find(u => hit.knowledgeId.startsWith(`${u.id}-p`));
        return unit && unit.section === "reading" ? [{ id: hit.knowledgeId, unitId: unit.id,
          title: unit.title, source: "ETS Official Guide Pocket Edition 2026", pages: unit.pages,
          content: unit.text, score: hit.score }] : [];
      });
    },
  };
}
export type PlanningTools = ReturnType<typeof createPlanningTools>;
