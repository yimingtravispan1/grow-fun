import type { TutorIntent } from "@growfun/domain";

/**
 * Deterministic first-pass intent rules. They only decide short, unambiguous control
 * utterances ("懂了", "下一题", "退出") so those turns never cost a model call.
 * Anything longer or ambiguous returns null and goes to the tutor agent.
 */

const MAX_RULE_LENGTH = 14;

const notUnderstoodPatterns = [
  /不懂/, /没懂/, /不明白/, /没明白/, /不太明白/, /不清楚/, /没听懂/, /不理解/, /还是不/, /没听清/,
  /\bdon'?t (understand|get it)\b/, /\bconfused\b/, /\bnot clear\b/,
];
const exitPatterns = [
  /退出/, /结束/, /不练了/, /不想练/, /不玩了/, /下课/, /停止/, /休息/, /拜拜/, /再见/,
  /\b(exit|quit|stop|bye|goodbye|finish|done for today)\b/,
];
const continuePatterns = [/下一题/, /下一个/, /下一道/, /继续/, /接着/, /\b(next|continue|go on|move on)\b/];
const understoodPatterns = [
  /懂了/, /明白了/, /知道了/, /清楚了/, /理解了/, /会了/, /^好的?$/, /^嗯+$/, /没问题/, /没有问题/, /谢谢/, /^行$/, /^可以$/,
  /\b(ok|okay|got it|i see|understood|thanks|thank you|clear|no questions?)\b/,
];

const questionPatterns = [/[?？]/, /解释/, /为什么/, /什么/, /怎么/, /吗/, /呢/, /\b(why|what|how|which)\b/];

export function normalizeUtterance(message: string) {
  return message
    .toLowerCase()
    .replace(/[\s.,!?;:~。，！？；：、～]+/g, " ")
    .trim();
}

type RuleMatch = { intent: TutorIntent; confidence: number };

/** Control-intent keyword match with no length or question guard; used by the deterministic tutor agent. */
export function matchControlIntent(message: string): RuleMatch | null {
  const text = normalizeUtterance(message);
  const matches = (patterns: RegExp[]) => patterns.some((pattern) => pattern.test(text));
  if (matches(notUnderstoodPatterns)) return { intent: "question_about_activity", confidence: 0.75 };
  if (matches(exitPatterns)) return { intent: "exit_lesson", confidence: 0.7 };
  if (matches(continuePatterns)) return { intent: "continue_practice", confidence: 0.7 };
  if (matches(understoodPatterns)) return { intent: "understood", confidence: 0.65 };
  return null;
}

export function classifyByRules(message: string): RuleMatch | null {
  const text = normalizeUtterance(message);
  if (!text) return null;
  if (text.replace(/\s/g, "").length > MAX_RULE_LENGTH) return null;

  const matches = (patterns: RegExp[]) => patterns.some((pattern) => pattern.test(text));

  // Negated understanding must win over "懂" / "明白" so "还是不懂" is treated as a follow-up question.
  if (matches(notUnderstoodPatterns)) return { intent: "question_about_activity", confidence: 0.9 };
  // "继续解释一下" or "ok, but why?" is a question, not a control command.
  if (questionPatterns.some((pattern) => pattern.test(message.toLowerCase()))) return null;
  if (matches(exitPatterns)) return { intent: "exit_lesson", confidence: 0.95 };
  if (matches(continuePatterns)) return { intent: "continue_practice", confidence: 0.95 };
  if (matches(understoodPatterns)) return { intent: "understood", confidence: 0.9 };
  return null;
}
