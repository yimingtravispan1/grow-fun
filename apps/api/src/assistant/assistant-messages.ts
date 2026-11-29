import type { SupportLanguage } from "@growfun/domain";

/**
 * Fixed, program-owned assistant text. Off-topic redirects, clarifying
 * questions and dialog control replies come only from here, never from a model.
 */
type AssistantMessages = {
  offTopic: string;
  offTopicDuringItem: (title: string) => string;
  greeting: string;
  clarify: string;
  clarifyMixed: string;
  noItemOpen: string;
  optionExplain: string;
  optionPlan: string;
  wordPracticeUnsupported: (word: string) => string;
  optionExplainWord: (word: string) => string;
  optionVocabularySet: string;
  vocabularySetMessage: string;
  optionGeneralPlan: string;
  generalPlanMessage: string;
  // item tutor
  confirmSuffix: string;
  advance: string;
  lastItemDone: string;
  exitPractice: string;
  understood: string;
  understoodLast: string;
  tutorOffTopic: (title: string) => string;
  tutorCap: string;
  notAttempted: (instructions: string) => string;
  demoNoAnswer: (term: string | null) => string;
  demoWordAnswer: (term: string, gloss: string, example: string | null) => string;
  demoEvidence: (title: string, summary: string) => string;
  demoNotice: string;
};

const zhCN: AssistantMessages = {
  offTopic: "这个问题和英语学习或备考无关，我只能帮你解答英语知识、讲解题目和安排雅思/托福练习。可以问我单词、语法、题型，或者说「用 10 分钟练托福阅读」。",
  offTopicDuringItem: (title) => `这个问题和英语学习无关。你正在做「${title}」，可以问我这道题的答案、单词或句子；也可以说「下一题」或「退出练习」。`,
  greeting: "你好！我可以解释单词和语法、讲解你正在做的题，或者帮你安排一组练习。比如问「complacent 是什么意思」，或说「用 10 分钟练托福学术阅读的推断题」。",
  clarify: "我不太确定你想做什么：是想让我解释这个内容，还是安排一组练习？",
  clarifyMixed: "你的消息里既有提问也有练习需求。先做哪一个？",
  noItemOpen: "现在没有打开的题目。可以先在练习界面打开一组题，或者直接问我英语知识。",
  optionExplain: "先解释",
  optionPlan: "安排练习",
  wordPracticeUnsupported: (word) => `对话规划目前只能安排托福阅读题组，还不能只围绕「${word}」一个词出题。可以先让我解释它，或者练一组托福阅读的语境词汇题。`,
  optionExplainWord: (word) => `解释 ${word}`,
  optionVocabularySet: "练语境词汇题",
  vocabularySetMessage: "用 10 分钟练托福学术阅读的语境词汇题",
  optionGeneralPlan: "按记录安排练习",
  generalPlanMessage: "用 10 分钟练托福阅读",
  confirmSuffix: "这样解释清楚了吗？还有不明白的地方可以继续问我。",
  advance: "好的，我们进入下一题。",
  lastItemDone: "这已经是本组最后一题，本组练习完成了！",
  exitPractice: "好的，这组练习先到这里。需要的话可以随时回来继续。",
  understood: "太好了！要继续下一题，还是先结束练习？",
  understoodLast: "太好了！这是本组最后一题。要结束练习吗？",
  tutorOffTopic: (title) => `这个问题和我们正在做的题无关，我只能讲解「${title}」。可以问我这道题的答案、单词或句子；没有问题的话，可以继续下一题或结束练习。`,
  tutorCap: "这道题我们已经讨论很多次了，建议先对照解析再读一遍原文。要继续下一题，还是先结束练习？",
  notAttempted: (instructions) => `你还没有提交这道题，我先不直接给答案。提示：${instructions} 提交后我可以逐题讲解为什么对、为什么错。`,
  demoNoAnswer: (term) => term
    ? `演示模式只能解释内置词表里的词，暂时没有「${term}」的释义。配置 TUTOR_PROVIDER=openai 或 open_source 后可以得到完整解答。`
    : "演示模式无法回答这个问题。配置 TUTOR_PROVIDER=openai 或 open_source 后可以得到完整解答。",
  demoWordAnswer: (term, gloss, example) => `${term}：${gloss}${example ? `\n例句：${example}` : ""}`,
  demoEvidence: (title, summary) => `参考资料「${title}」：${summary}`,
  demoNotice: "（演示模式：回答来自内置词表和资料摘要。）",
};

const en: AssistantMessages = {
  offTopic: "That isn't about learning English or exam preparation. I can answer English questions, explain practice items and plan IELTS/TOEFL practice. Ask me about a word, grammar or a task type, or say \"10 minutes of TOEFL reading\".",
  offTopicDuringItem: (title) => `That isn't about learning English. You're working on "${title}" — ask me about its answer, words or sentences, or say "next" or "exit".`,
  greeting: "Hi! I can explain words and grammar, talk through the item you're working on, or plan a practice set. Try \"what does complacent mean\" or \"10 minutes of TOEFL academic reading, inference\".",
  clarify: "I'm not sure what you'd like: should I explain this, or plan a practice set?",
  clarifyMixed: "Your message has both a question and a practice request. Which first?",
  noItemOpen: "No practice item is open. Open a set first, or ask me an English question.",
  optionExplain: "Explain first",
  optionPlan: "Plan practice",
  wordPracticeUnsupported: (word) => `Conversational planning only builds TOEFL reading sets for now; it can't build a set around the single word "${word}". I can explain it, or plan a TOEFL reading vocabulary-in-context set.`,
  optionExplainWord: (word) => `Explain ${word}`,
  optionVocabularySet: "Vocabulary-in-context set",
  vocabularySetMessage: "10 minutes of TOEFL academic reading, vocabulary questions",
  optionGeneralPlan: "Plan from my history",
  generalPlanMessage: "10 minutes of TOEFL reading",
  confirmSuffix: "Is that clear? Ask me anything that still isn't.",
  advance: "OK, on to the next item.",
  lastItemDone: "That was the last item in this set — set complete!",
  exitPractice: "OK, let's stop this set here. Come back any time.",
  understood: "Great! Next item, or finish for now?",
  understoodLast: "Great! This is the last item. Finish the set?",
  tutorOffTopic: (title) => `That isn't about the item we're on. I can only explain "${title}" — ask about its answer, words or sentences, or move on.`,
  tutorCap: "We've discussed this item a lot. Re-read the explanation and the passage, then move on or finish.",
  notAttempted: (instructions) => `You haven't submitted this item yet, so I won't give the answer. Hint: ${instructions} Once you submit, I can explain each question.`,
  demoNoAnswer: (term) => term
    ? `Demo mode only knows a built-in word list and has no entry for "${term}". Set TUTOR_PROVIDER=openai or open_source for full answers.`
    : "Demo mode can't answer this. Set TUTOR_PROVIDER=openai or open_source for full answers.",
  demoWordAnswer: (term, gloss, example) => `${term}: ${gloss}${example ? `\nExample: ${example}` : ""}`,
  demoEvidence: (title, summary) => `From "${title}": ${summary}`,
  demoNotice: "(Demo mode: answer from a built-in word list and source summaries.)",
};

const catalogs: Record<SupportLanguage, AssistantMessages> = { "zh-CN": zhCN, en };

export function assistantMessages(language: SupportLanguage): AssistantMessages {
  return catalogs[language];
}
