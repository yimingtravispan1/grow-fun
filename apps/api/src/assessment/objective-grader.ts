import type { ObjectiveResult, ObjectiveSubmission, PracticeItem } from "@growfun/domain";
import { objectiveResultSchema, sentenceTokens } from "@growfun/domain";

function normalizeAnswer(value: string) {
  return sentenceTokens(value).join(" ");
}

/** Program-code grading for choice, short-answer and ordering questions. */
export function gradeObjective(setId: string, item: PracticeItem, submission: ObjectiveSubmission): ObjectiveResult {
  const responses = new Map(submission.answers.map(({ questionId, response }) => [questionId, response]));
  for (const questionId of responses.keys()) {
    if (!item.questions.some((question) => question.id === questionId)) {
      throw new Error(`Unknown question: ${questionId}`);
    }
  }

  const results = item.questions.map((question) => {
    const response = responses.get(question.id) ?? "";
    let isCorrect: boolean;
    let correctAnswer: string;
    if (question.kind === "choice") {
      isCorrect = response === question.answer;
      correctAnswer = question.answer;
    } else if (question.kind === "short_answer") {
      isCorrect = question.acceptedAnswers.some((accepted) => normalizeAnswer(accepted) === normalizeAnswer(response));
      correctAnswer = question.acceptedAnswers[0]!;
    } else {
      isCorrect = normalizeAnswer(response) === normalizeAnswer(question.answer);
      correctAnswer = question.answer;
    }
    return { questionId: question.id, response, isCorrect, correctAnswer, explanation: question.explanation };
  });

  return objectiveResultSchema.parse({
    setId,
    itemId: item.id,
    correct: results.filter(({ isCorrect }) => isCorrect).length,
    total: results.length,
    results,
  });
}
