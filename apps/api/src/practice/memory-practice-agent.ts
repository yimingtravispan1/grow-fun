import type { PracticeGenerationAgent, PracticeReviewAgent } from "@growfun/domain";
import { examDefinitions, practiceDraftSchema, practiceReviewResultSchema, taskCatalog } from "@growfun/domain";
import { memorySeeds, seedToItem } from "./memory-content.js";

/** Scale default task durations down so the set fits the learner's time. */
export function fitDurations(defaults: number[], minutesAvailable: number) {
  const total = defaults.reduce((sum, value) => sum + value, 0);
  if (total <= minutesAvailable) return defaults;
  const scaled = defaults.map((value) => Math.max(1, Math.floor((value * minutesAvailable) / total)));
  return scaled;
}

/**
 * Deterministic generation agent for offline demos and tests. It rotates
 * through seed variants based on what the learner has already practised.
 */
export function createMemoryPracticeAgent(): PracticeGenerationAgent {
  return {
    mode: "memory",
    modelVersion: null,
    async generate({ request, evidence, recentSets, revisionIssues }) {
      const durations = fitDurations(
        request.taskTypes.map((taskType) => taskCatalog[taskType].defaultMinutes),
        request.minutesAvailable,
      );
      const usedTitles = new Set(recentSets.flatMap((set) => set.items.map((item) => item.title)));

      const items = request.taskTypes.map((taskType, index) => {
        const seeds = memorySeeds[taskType];
        const unused = seeds.filter((seed) => !usedTitles.has(seed.title));
        const pool = unused.length > 0 ? unused : seeds;
        const seed = pool[(recentSets.length + (revisionIssues.length > 0 ? 1 : 0)) % pool.length]!;
        const relevant = evidence.filter((match) => match.taskTypes.includes(taskType)).map(({ knowledgeId }) => knowledgeId);
        const fallback = evidence.filter((match) => match.exam === request.exam).map(({ knowledgeId }) => knowledgeId);
        const evidenceIds = (relevant.length > 0 ? relevant : fallback.length > 0 ? fallback : [evidence[0]!.knowledgeId]).slice(0, 2);
        return seedToItem(seed, {
          id: `item-${index + 1}`,
          taskType,
          language: request.supportLanguage,
          evidenceIds,
          durationMinutes: durations[index]!,
        });
      });

      const exam = examDefinitions[request.exam];
      const zh = request.supportLanguage === "zh-CN";
      return practiceDraftSchema.parse({
        title: zh ? `${exam.nameZh}专项练习：${request.focus}`.slice(0, 120) : `${exam.name} practice: ${request.focus}`.slice(0, 120),
        summary: zh
          ? `本套练习覆盖 ${items.length} 个${exam.nameZh}题型，按真实题型格式出题，并附中文说明和词汇注释。`
          : `This set covers ${items.length} ${exam.name} task type(s) in the real task format, with explanations and glossary.`,
        studyObjectives: items.slice(0, 4).map((item) => (zh ? `熟悉「${taskCatalog[item.taskType].nameZh}」的答题要求` : `Practise the ${taskCatalog[item.taskType].name} task`)),
        items,
        studyTip: zh
          ? "先限时完成，再看解析；写作和口语提交后对照各评分维度的反馈逐项修改。"
          : "Work under time pressure first, then review the explanations; revise writing and speaking against each criterion's feedback.",
        riskFlags: [],
      });
    },
  };
}

export function createMemoryReviewAgent(): PracticeReviewAgent {
  return {
    mode: "memory",
    modelVersion: null,
    async review({ draft, request }) {
      const zh = request.supportLanguage === "zh-CN";
      return practiceReviewResultSchema.parse({
        decision: "pass",
        issues: [],
        strengths: [zh ? `${draft.items.length} 道题均符合题型格式` : `All ${draft.items.length} items follow their task format`],
      });
    },
  };
}
