import type { ActivityAnswerResult, LessonActivity } from "@growfun/domain";
import { activityAnswerResultSchema } from "@growfun/domain";

export function normalizeAnswer(value: string) {
  return value
    .toLowerCase()
    .replace(/[.,!?;:'"“”‘’。，！？；：、]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Sentence stems such as "I would like..." with the trailing ellipsis removed. */
function supportStems(activity: LessonActivity) {
  return activity.languageSupport
    .map((support) => normalizeAnswer(support.replace(/(\.\.\.|…)+/g, " ")))
    .filter((stem) => stem.length >= 3);
}

/** Deterministic answer check. Closed activities compare against the published answer; guided speaking has no single correct answer. */
export function isAnswerCorrect(activity: LessonActivity, response: string): boolean | null {
  if (activity.type === "guided_speaking") return null;
  return normalizeAnswer(response) === normalizeAnswer(activity.answer);
}

export function checkActivityAnswer(lessonId: string, activity: LessonActivity, response: string): ActivityAnswerResult {
  const correct = isAnswerCorrect(activity, response);
  let feedback: string;
  if (correct === true) {
    feedback = "答对了！";
  } else if (correct === false) {
    feedback = "这次没选对，没关系！";
  } else {
    const normalized = normalizeAnswer(response);
    const usedStem = activity.languageSupport.find((_, index) => {
      const stem = supportStems(activity)[index];
      return stem ? normalized.includes(stem) : false;
    });
    feedback = usedStem
      ? `完成表达！用到了句型「${usedStem}」，很棒。可以对照示例回答再说一遍。`
      : "完成表达！可以对照示例回答，试着用上提示句型再说一遍。";
  }

  return activityAnswerResultSchema.parse({
    lessonId,
    activityId: activity.id,
    correct,
    referenceAnswer: activity.answer,
    explanation: activity.answerExplanation,
    feedback,
  });
}
