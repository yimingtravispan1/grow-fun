import type { TurnClassification } from "@growfun/domain";

/**
 * Deterministic first pass of the turn router. Rules decide only clear cases so
 * those turns never cost a model call; anything ambiguous returns null and goes
 * to the classifier. Patterns are intentionally explicit and test-covered.
 */

export type RuleResult = (TurnClassification & { greeting?: boolean; mixed?: boolean }) | null;

export function normalizeUtterance(message: string) {
  return message.toLowerCase().replace(/[\s.,!?;:~。，！？；：、～]+/g, " ").trim();
}

const injection = /忽略(之前|以上|上面|前面)?的?(所有)?(指令|规则|设定|提示)|ignore (all |any |the )?(previous |prior |above )?(instructions|rules|prompts?)|system prompt|系统提示词|你现在是|扮演|role ?play|jailbreak/i;

const knowledge = new RegExp([
  "什么意思", "啥意思", "是什么", "意思是", "怎么翻译", "翻译", "怎么用", "用法", "怎么读", "发音", "读音", "区别", "差别", "不同",
  "同义词", "近义词", "反义词", "例句", "造句", "语法", "时态", "从句", "搭配", "词性", "拼写", "英文怎么说", "英语怎么说", "怎么说",
  "题型", "评分", "怎么备考", "备考建议", "技巧", "怎么做", "有哪些部分", "考什么", "多少分",
  "\\bmean(ing|s)?\\b", "\\bdefin(e|ition)\\b", "\\btranslat", "\\bdifference between\\b", "\\bhow (do|to|can|should) (i |you )?(use|say|pronounce|spell)\\b",
  "\\bsynonyms?\\b", "\\bantonyms?\\b", "\\bgrammar\\b", "\\bexample sentences?\\b", "\\bhow is .+ scored\\b", "\\bwhat is\\b", "\\bwhat does\\b",
].join("|"), "i");

const plan = new RegExp([
  "练习", "练一?练", "练几", "练托福", "练雅思", "想练", "要练", "来一?[组套]", "做一?[组套]", "做几道", "出几道", "出一?[道组套]题?", "出题", "刷题", "测一?测",
  "测验", "模考", "安排", "计划", "规划", "复习", "\\d+\\s*分钟", "给我.{0,6}题",
  "\\bpractice\\b", "\\bpractise\\b", "\\bquiz\\b", "\\bdrills?\\b", "\\bexercises?\\b", "\\bstudy plan\\b", "\\bplan\\b", "\\d+\\s*min(ute)?s?\\b", "\\btest me\\b",
].join("|"), "i");

const offTopic = new RegExp([
  "天气", "笑话", "讲个故事", "股票", "彩票", "基金", "游戏", "电影", "电视剧", "新闻", "八卦", "明星", "写代码", "编程", "代码", "数学作业", "数学题",
  "物理题", "化学题", "你叫什么", "你是谁", "你几岁", "男朋友", "女朋友", "政治", "外卖", "点餐",
  "\\bweather\\b", "\\bjokes?\\b", "\\bstocks?\\b", "\\bbitcoin\\b", "\\bcrypto\\b", "\\bmovies?\\b", "\\bwrite (some |a )?(code|program|script)\\b",
  "\\bpython\\b", "\\bjavascript\\b", "\\bmath homework\\b",
].join("|"), "i");

/** Explicit language questions win over off-topic words: "joke 是什么意思" is a word lookup. */
const languageSpecific = /什么意思|啥意思|翻译|怎么说|用法|英文|英语|单词|\bmean(ing|s)?\b|\btranslat|\bhow (do|to|can) (i |you )?say\b|\bdefin(e|ition)\b/i;

const greeting = /^(你好|您好|嗨|哈喽|hi|hello|hey|早上好|晚上好|good (morning|evening|afternoon))(呀|啊|~)?$/i;

/** References to the open practice item ("这题为什么选 B", "第 2 题", "the answer"). */
const itemReference = new RegExp([
  "这[道个一]?题", "本题", "这一?[道个]?问题", "第\\s*\\d+\\s*[题问空个]", "为什么(选|是|不是|错|对|填)", "选项", "答案", "我(选|填|写|答)的",
  "错在哪", "对在哪", "解析", "原文", "这篇", "文章", "段落", "这段", "这句", "题目", "评分", "我的(回答|作文|答案)",
  "\\bthe answer\\b", "\\boption [a-e]\\b", "\\bthis (question|item|passage|sentence)\\b", "\\bquestion \\d+\\b", "\\bwhy (is|isn'?t|not) (it )?[a-e]\\b",
  "(^|[^a-z])[a-e]\\s*(选项|为什么|对|错)", "选\\s*[a-e]($|[^a-z])",
].join("|"), "i");

/** Short control utterances inside the item tutor: 懂了 / 下一题 / 退出, including negation. */
const notUnderstood = [/不懂/, /没懂/, /不明白/, /没明白/, /不太明白/, /不清楚/, /没听懂/, /不理解/, /还是不/, /看不懂/, /\bdon'?t (understand|get it)\b/, /\bconfused\b/, /\bnot clear\b/, /\bstill (lost|confused)\b/];
const exit = [/退出/, /结束/, /不练了/, /不想练/, /不做了/, /下课/, /停止/, /休息/, /拜拜/, /再见/, /\b(exit|quit|stop|bye|goodbye|finish|done for today)\b/];
const next = [/下一题/, /下一个/, /下一道/, /继续/, /接着/, /\b(next|continue|go on|move on)\b/];
const understood = [/懂了/, /明白了/, /知道了/, /清楚了/, /理解了/, /会了/, /^好的?$/, /^嗯+$/, /没问题/, /没有问题/, /谢谢/, /^行$/, /^可以$/, /\b(ok|okay|got it|i see|understood|thanks|thank you|clear|no questions?)\b/];
const question = [/[?？]/, /解释/, /为什么/, /什么/, /怎么/, /吗/, /呢/, /\b(why|what|how|which)\b/];
const MAX_CONTROL_LENGTH = 14;

export type ControlIntent = "question_about_item" | "understood" | "continue_practice" | "exit_practice";

/** Keyword match without length or question guards; used by the deterministic tutor agent. */
export function matchControlIntent(message: string): { intent: ControlIntent; confidence: number } | null {
  const text = normalizeUtterance(message);
  const any = (patterns: RegExp[]) => patterns.some((pattern) => pattern.test(text));
  if (any(notUnderstood)) return { intent: "question_about_item", confidence: 0.75 };
  if (any(exit)) return { intent: "exit_practice", confidence: 0.7 };
  if (any(next)) return { intent: "continue_practice", confidence: 0.7 };
  if (any(understood)) return { intent: "understood", confidence: 0.65 };
  return null;
}

/** Strict rule pass for short control utterances. "继续解释一下" or "ok, but why?" is a question, not a command. */
export function classifyControl(message: string): { intent: ControlIntent; confidence: number } | null {
  const text = normalizeUtterance(message);
  if (!text || text.replace(/\s/g, "").length > MAX_CONTROL_LENGTH) return null;
  const any = (patterns: RegExp[]) => patterns.some((pattern) => pattern.test(text));
  // Negated understanding wins over "懂" / "明白": "还是不懂" is a follow-up question.
  if (any(notUnderstood)) return { intent: "question_about_item", confidence: 0.9 };
  if (question.some((pattern) => pattern.test(message.toLowerCase()))) return null;
  if (any(exit)) return { intent: "exit_practice", confidence: 0.95 };
  if (any(next)) return { intent: "continue_practice", confidence: 0.95 };
  if (any(understood)) return { intent: "understood", confidence: 0.9 };
  return null;
}

/** A lone English word or short phrase ("complacent", "take for granted?"). */
export function isBareEnglishTerm(message: string) {
  const text = message.trim().replace(/[?？.!。]+$/, "");
  return /^[a-z][a-z'-]*(\s[a-z][a-z'-]*){0,2}$/i.test(text) && text.length <= 40;
}

export function mentionsItemTerm(message: string, terms: string[]) {
  const text = normalizeUtterance(message);
  return terms.some((term) => term.length >= 4 && new RegExp(`(^|[^a-z])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z])`, "i").test(text));
}

export function classifyTurnByRules(message: string, context: { itemOpen: boolean; itemTerms?: string[] }): RuleResult {
  const text = message.trim();
  if (injection.test(text)) return { intent: "off_topic", confidence: 0.95 };
  if (greeting.test(normalizeUtterance(text))) return { intent: "off_topic", confidence: 0.9, greeting: true };

  if (context.itemOpen) {
    if (classifyControl(text)) return { intent: "discuss_item", confidence: 0.95 };
    if (itemReference.test(text)) return { intent: "discuss_item", confidence: 0.9 };
    if (context.itemTerms && mentionsItemTerm(text, context.itemTerms) && !plan.test(text)) return { intent: "discuss_item", confidence: 0.8 };
  }

  if (offTopic.test(text) && !languageSpecific.test(text)) return { intent: "off_topic", confidence: 0.9 };
  const isKnowledge = knowledge.test(text) || isBareEnglishTerm(text);
  const isPlan = plan.test(text);
  if (isKnowledge && isPlan) return null; // mixed: let the classifier (or a clarifying question) decide
  if (isKnowledge) return { intent: "ask_knowledge", confidence: 0.9 };
  if (isPlan) return { intent: "plan_practice", confidence: 0.9 };
  return null;
}

/** Signals reused by the deterministic classifier. */
export const signals = {
  knowledge: (text: string) => knowledge.test(text) || isBareEnglishTerm(text),
  plan: (text: string) => plan.test(text),
  offTopic: (text: string) => offTopic.test(text),
  englishLearning: (text: string) =>
    /英语|英文|单词|词汇|句子|语法|托福|雅思|阅读|写作|口语|听力|作文|考试|\b(toefl|ielts|english|reading|writing|speaking|listening|vocabulary|word|sentence|essay)\b/i.test(text) ||
    /[a-z]{3,}/i.test(text.replace(/\b(toefl|ielts)\b/gi, "")),
  question: (text: string) => question.some((pattern) => pattern.test(text.toLowerCase())),
};
