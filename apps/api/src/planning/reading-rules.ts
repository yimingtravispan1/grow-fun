import type { PlanningRequest, ReadingSkill, ReadingTaskType } from "@growfun/domain";

export const taskTypes = [
  { id: "complete_words", label: "补全单词", officialName: "Complete the Words", unitId: "complete-words", skills: [], itemsPerTask: 10 },
  { id: "daily_life", label: "日常生活阅读", officialName: "Read in Daily Life", unitId: "daily-academic" },
  { id: "academic_passage", label: "学术文章阅读", officialName: "Read an Academic Passage", unitId: "daily-academic" },
] as const;

export const skillLabels: Record<ReadingSkill, string> = { factual: "事实理解", vocabulary: "语境词汇", inference: "推断",
  reference: "指代", purpose: "修辞目的", "insert-text": "句子插入", "select-sentence": "选择句子", simplification: "句子简化" };

// This is a versioned practice capability map, not an implementation of ETS's
// adaptive exam or a claim that practice time predicts official scores.
export const examRules = { exam: "toefl_2026", section: "reading", checkedOn: "2026-11-09",
  sourceUrl: "https://www.ets.org/toefl/test-takers/ibt/about/content.html", taskTypes } as const;

export function guideUnits(taskType: ReadingTaskType, skill: ReadingSkill | null): string[] {
  const type = taskTypes.find(t => t.id === taskType)!;
  return taskType === "complete_words" ? [type.unitId] : [type.unitId, ...(skill ? [skill] : [])];
}

export function positiveGoal(prompt: string) {
  // Remove explicit exclusions only until a clause/contrast boundary. Keep the
  // rest, so "不练听力但要口语" still correctly rejects the requested speaking.
  return prompt.replace(/(?:不需要|不想要?|不要|不用|不练|不做|不包含|排除|不是|无需|without\b|no\s+(?:need\s+(?:for\s+|to\s+)?|listening\b|speaking\b|writing\b)|(?:do\s+not|don't)\s+(?:need|want|practice|include)\b|not\s+(?:listening\b|speaking\b|writing\b))(?:(?!但是|但|而是|而要|\bbut\b|\binstead\b)[^，,。;；\n])*/gi, " ");
}

export function resolveGoal(request: PlanningRequest) {
  const prompt = positiveGoal(request.prompt);
  const taskMatches: ReadingTaskType[] = [];
  if (/complete\s+the\s+words|补全单词|单词补全|填词|不完整单词/i.test(prompt)) taskMatches.push("complete_words");
  if (/read\s+in\s+daily\s+life|日常(?:生活)?阅读/i.test(prompt)) taskMatches.push("daily_life");
  if (/read\s+an?\s+academic\s+passage|学术(?:文章)?阅读|学术文章/i.test(prompt)) taskMatches.push("academic_passage");
  const taskType = request.requestedTaskType ?? (taskMatches.length === 1 ? taskMatches[0]! : null);
  const skillPatterns: [ReadingSkill, RegExp][] = [["inference", /推断|infer/i], ["vocabulary", /词汇|词义|vocab/i],
    ["insert-text", /句子插入|insert.?text/i], ["select-sentence", /选择句子|select.?sentence/i],
    ["simplification", /句子简化|simplification/i], ["reference", /指代|reference/i],
    ["purpose", /修辞目的|rhetorical\s+purpose/i], ["factual", /事实|factual/i]];
  const skill = request.requestedSkill ?? (taskType === "complete_words" ? null : skillPatterns.find(([, pattern]) => pattern.test(prompt))?.[0] ?? null);
  return { taskType, skill,
    unsupported: request.exam !== "toefl_2026" || request.section !== "reading" || /雅思|IELTS|听力|口语|写作|listening|speaking|writing/i.test(prompt),
    conflict: (taskType === "complete_words" && skill !== null) ||
      (request.requestedTaskType !== null && taskMatches.length === 1 && taskMatches[0] !== request.requestedTaskType),
  };
}
