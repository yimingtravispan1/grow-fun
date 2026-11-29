import type { InteractionSession, LearnerHistoryStore, ObjectiveResult, PracticeItem, PracticeSet, ResponseAssessment } from "@growfun/domain";

/** Event writers. History is written by program code from what actually happened, never by a model. */
export async function recordObjective(history: LearnerHistoryStore, set: PracticeSet, item: PracticeItem, result: ObjectiveResult) {
  await history.append({
    type: "objective_result", learnerId: set.request.learnerId, exam: set.request.exam, taskType: item.taskType,
    setId: set.id, itemId: item.id, source: set.origin, correct: result.correct, total: result.total, targetSkills: item.targetSkills,
  });
}

export async function recordAssessment(history: LearnerHistoryStore, set: PracticeSet, assessment: ResponseAssessment) {
  await history.append({
    type: "assessment", learnerId: set.request.learnerId, exam: assessment.exam, taskType: assessment.taskType,
    setId: set.id, itemId: assessment.itemId, status: assessment.status, estimatedBand: assessment.estimatedBand,
    criteria: assessment.criteria.slice(0, 8).map(({ criterionId, band }) => ({ criterion: criterionId, band })),
  });
}

export async function recordInteraction(history: LearnerHistoryStore, session: InteractionSession) {
  await history.append({
    type: "interaction", learnerId: session.request.learnerId, sessionId: session.id, mode: session.request.mode,
    exam: session.request.exam, taskType: session.request.taskType, learnerTurns: session.learnerTurns,
    completed: session.status === "completed",
  });
}
