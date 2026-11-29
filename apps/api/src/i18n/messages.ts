import type { SupportLanguage } from "@growfun/domain";

/**
 * Server-side learner-facing and workflow messages, one catalog per support
 * language. Adding a language = adding a catalog that satisfies `Messages`.
 */
type Messages = {
  received: string;
  retrieved: (count: number) => string;
  generated: (attempt: number) => string;
  validated: string;
  reviewed: (decision: string) => string;
  revisingSchema: string;
  revisingDeterministic: (issues: string[]) => string;
  revisingReview: (issues: string[]) => string;
  published: string;
  reviewSkipped: string;
  checks: string[];
  noveltyCheck: string;
  reviewCheck: (ran: boolean) => string;
  issueMissingTask: (taskType: string) => string;
  issueUnrequestedTask: (index: number, taskType: string) => string;
  issueTooLong: (total: number, limit: number) => string;
  issueUnknownEvidence: (index: number, ids: string[]) => string;
  issueExactDuplicates: (count: number) => string;
  issueNearDuplicates: (count: number) => string;
  warningNoGlossary: (index: number) => string;
  warningWeakRetrieval: string;
  pronunciationNotAssessed: string;
  responseTooShort: (words: number, minimum: number) => string;
  underLength: (words: number, minimum: number, cap: number) => string;
  emptyResponse: string;
  disclaimer: (examName: string, official: boolean) => string;
  repeatFeedback: (accuracy: number) => string;
  repeatMissing: (words: string[]) => string;
  repeatNextStep: string;
};

const zhCN: Messages = {
  received: "已接收并校验练习生成请求",
  retrieved: (count) => `检索到 ${count} 条考试与教学依据`,
  generated: (attempt) => `主生成 Agent 完成第 ${attempt} 次练习草稿`,
  validated: "题型、答案、时长、依据映射和重复度校验通过",
  reviewed: (decision) => `审核 Agent 返回 ${decision}`,
  revisingSchema: "上一次输出未通过结构化 Schema 校验，请完整重建练习并严格遵循字段契约。",
  revisingDeterministic: (issues) => `程序校验要求定向修改：${issues.join("；")}`,
  revisingReview: (issues) => `审核 Agent 要求定向修改：${issues.join("；")}`,
  published: "练习已通过发布门槛并写入学习历史",
  reviewSkipped: "成本策略：程序校验充分，本次不调用审核模型",
  checks: [
    "覆盖所有请求的题型且不含未请求题型",
    "总时长未超过可用时间",
    "选择题答案属于选项、选项不重复",
    "连词成句的词块与答案完全一致",
    "每道题都映射到本次检索的依据",
    "所有内容通过领域 Schema 校验",
  ],
  noveltyCheck: "与学习历史完成精确及近似查重",
  reviewCheck: (ran) => (ran ? "按成本策略完成审核 Agent 检查" : "按成本策略跳过非必要的审核模型"),
  issueMissingTask: (taskType) => `缺少请求的题型 ${taskType}。`,
  issueUnrequestedTask: (index, taskType) => `第 ${index + 1} 题使用了未请求的题型 ${taskType}。`,
  issueTooLong: (total, limit) => `练习总时长 ${total} 分钟超过可用的 ${limit} 分钟。`,
  issueUnknownEvidence: (index, ids) => `第 ${index + 1} 题引用了未检索到的依据：${ids.join("、")}。`,
  issueExactDuplicates: (count) => `发现 ${count} 道与历史完全重复的题目，请更换材料和答案。`,
  issueNearDuplicates: (count) => `发现 ${count} 道与历史高度相似的题目，请更换话题或材料。`,
  warningNoGlossary: (index) => `第 ${index + 1} 题没有提供中文词汇注释。`,
  warningWeakRetrieval: "首条检索依据相关度偏低",
  pronunciationNotAssessed: "当前未接入经过校准的语音评测服务，发音/语音表达维度不打分，避免给出不可靠的分数。",
  responseTooShort: (words, minimum) => `当前回答约 ${words} 词，远低于建议的 ${minimum} 词，暂不估分。`,
  underLength: (words, minimum, cap) => `字数不足：当前约 ${words} 词，低于题目要求的 ${minimum} 词，任务完成度最高按 ${cap} 分估计。先补足字数再提交。`,
  emptyResponse: "没有收到可评估的回答。",
  disclaimer: (examName, official) =>
    official
      ? `这是 GrowFun 依据 ${examName} 公开评分标准做出的练习估分，不是官方成绩，可能与真实考试存在偏差。`
      : `这是 GrowFun 自定义的 ${examName} 练习估分维度，不是官方评分标准或官方成绩。`,
  repeatFeedback: (accuracy) => `复述的词语准确率约为 ${Math.round(accuracy * 100)}%。`,
  repeatMissing: (words) => `遗漏或替换的词：${words.join(", ")}`,
  repeatNextStep: "先跟读原句 3 遍，注意句子的意群停顿，再完整复述一次。",
};

const en: Messages = {
  received: "Request received and validated",
  retrieved: (count) => `Retrieved ${count} exam and teaching references`,
  generated: (attempt) => `Generation agent produced draft ${attempt}`,
  validated: "Task types, answers, timing, evidence mapping and novelty checks passed",
  reviewed: (decision) => `Review agent returned ${decision}`,
  revisingSchema: "The previous output failed schema validation; rebuild the whole set following the contract exactly.",
  revisingDeterministic: (issues) => `Program checks requested targeted changes: ${issues.join("; ")}`,
  revisingReview: (issues) => `Review agent requested targeted changes: ${issues.join("; ")}`,
  published: "Practice set passed the publishing gate and was saved to history",
  reviewSkipped: "Cost policy: deterministic checks were sufficient; no review model call",
  checks: [
    "Every requested task type is covered and no other type is used",
    "Total time fits the available minutes",
    "Choice answers are among unique choices",
    "Build-a-sentence fragments match the answer exactly",
    "Every item maps to retrieved evidence",
    "All content passed the domain schema",
  ],
  noveltyCheck: "Checked for exact and near duplicates against history",
  reviewCheck: (ran) => (ran ? "Review agent check completed per cost policy" : "Review model skipped per cost policy"),
  issueMissingTask: (taskType) => `Requested task type ${taskType} is missing.`,
  issueUnrequestedTask: (index, taskType) => `Item ${index + 1} uses unrequested task type ${taskType}.`,
  issueTooLong: (total, limit) => `Total time ${total} minutes exceeds the available ${limit} minutes.`,
  issueUnknownEvidence: (index, ids) => `Item ${index + 1} cites evidence that was not retrieved: ${ids.join(", ")}.`,
  issueExactDuplicates: (count) => `${count} item(s) exactly repeat earlier practice; change the material and answers.`,
  issueNearDuplicates: (count) => `${count} item(s) are near-copies of earlier practice; change the topic or material.`,
  warningNoGlossary: (index) => `Item ${index + 1} has no glossary.`,
  warningWeakRetrieval: "Top retrieved evidence has low relevance",
  pronunciationNotAssessed: "No calibrated speech-assessment provider is connected, so pronunciation/delivery is not scored.",
  responseTooShort: (words, minimum) => `The response is about ${words} words, far below the suggested ${minimum}; no band is estimated.`,
  underLength: (words, minimum, cap) => `Under length: about ${words} words against the required ${minimum}, so task fulfilment is capped at ${cap}. Reach the word count before resubmitting.`,
  emptyResponse: "No response was received to assess.",
  disclaimer: (examName, official) =>
    official
      ? `This is a GrowFun practice estimate based on the public ${examName} criteria, not an official score.`
      : `These are GrowFun practice dimensions for ${examName}, not official scoring criteria or an official score.`,
  repeatFeedback: (accuracy) => `About ${Math.round(accuracy * 100)}% of the words were repeated accurately.`,
  repeatMissing: (words) => `Missing or changed words: ${words.join(", ")}`,
  repeatNextStep: "Shadow the sentence three times, pausing at meaning groups, then repeat it once more.",
};

const catalogs: Record<SupportLanguage, Messages> = { "zh-CN": zhCN, en };

export function messages(language: SupportLanguage): Messages {
  return catalogs[language];
}
