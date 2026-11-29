import type { LessonActivity, PracticeTutorAgent, TutorAgentResult } from "@growfun/domain";
import { tutorAgentResultSchema } from "@growfun/domain";
import { matchControlIntent, normalizeUtterance } from "./intent-rules.js";

/** Words that signal a question about learning content even when no activity term is mentioned. */
const learningKeywords = [
  "答案", "意思", "怎么读", "读音", "发音", "单词", "词", "句子", "句型", "语法", "这道题", "这题", "题目", "选项",
  "为什么选", "为什么是", "为什么不是", "为什么错", "为什么对", "错在", "对在", "听到", "听力", "原文", "翻译",
  "英文", "英语", "怎么说", "拼写", "解释", "例句", "提示", "复数", "时态",
  "mean", "meaning", "answer", "pronounce", "spell", "word", "sentence", "grammar", "translate",
];

function activityTerms(activity: LessonActivity) {
  const englishWords = `${activity.stimulus} ${activity.answer} ${activity.choices.join(" ")}`
    .toLowerCase()
    .match(/[a-z]{3,}/g) ?? [];
  const stopWords = new Set(["the", "and", "you", "are", "can", "this", "that", "for", "with", "but", "not", "does", "before", "one"]);
  return [
    ...new Set([
      ...englishWords.filter((word) => !stopWords.has(word)),
      ...activity.targetConcepts.map((concept) => concept.toLowerCase()),
      activity.title.toLowerCase(),
    ]),
  ];
}

function mentionedTerm(text: string, activity: LessonActivity) {
  return activityTerms(activity).find((term) => text.includes(term));
}

export function classifyMemoryIntent(message: string, activity: LessonActivity): Pick<TutorAgentResult, "intent" | "confidence"> {
  const text = normalizeUtterance(message);
  if (learningKeywords.some((keyword) => text.includes(keyword)) || mentionedTerm(text, activity)) {
    return { intent: "question_about_activity", confidence: 0.7 };
  }
  const control = matchControlIntent(message);
  if (control) return control;
  return { intent: "off_topic", confidence: 0.6 };
}

export function composeMemoryExplanation(activity: LessonActivity, message: string, learnerResponse: string, answerCorrect: boolean | null) {
  const text = normalizeUtterance(message);
  const parts: string[] = [];

  if (/发音|怎么读|读音|pronounce/.test(text)) {
    parts.push("可以点击题目里的播放按钮多听几遍，跟着慢慢读。GrowFun 目前不能自动判断发音是否准确，可以请家长一起听。");
  }
  if (/意思|翻译|原文|听到|mean|translate/.test(text)) {
    parts.push(`这道题的听力原文是："${activity.stimulus}"`);
  }

  const otherChoice = activity.choices.find(
    (choice) => choice !== activity.answer && text.includes(choice.toLowerCase()),
  );
  if (otherChoice && normalizeUtterance(learnerResponse) !== otherChoice.toLowerCase()) {
    parts.push(`「${otherChoice}」不是这道题要找的答案。`);
  }

  if (activity.type === "guided_speaking") {
    parts.push(`这道题没有唯一标准答案，示例回答是「${activity.answer}」。${activity.answerExplanation}`);
    if (activity.languageSupport.length > 0) {
      parts.push(`可以试试这些句型：${activity.languageSupport.join("、")}`);
    }
  } else {
    const verdict = answerCorrect === true ? "你选对了，" : answerCorrect === false && learnerResponse ? `你刚才选的是「${learnerResponse}」，` : "";
    parts.push(`${verdict}正确答案是「${activity.answer}」：${activity.answerExplanation}`);
  }

  return parts.join("\n");
}

export function createMemoryTutorAgent(): PracticeTutorAgent {
  return {
    mode: "memory",
    modelVersion: null,
    async respond({ activity, message, learnerResponse, answerCorrect }) {
      const classification = classifyMemoryIntent(message, activity);
      return tutorAgentResultSchema.parse({
        ...classification,
        reply:
          classification.intent === "question_about_activity"
            ? composeMemoryExplanation(activity, message, learnerResponse, answerCorrect)
            : "",
      });
    },
  };
}
