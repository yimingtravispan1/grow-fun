import type { LearnerBrief, LearnerEvent, LearnerHistoryStore, LearningContextSource } from "@growfun/domain";
import { examDefinitions, learningContextSchema, taskCatalog } from "@growfun/domain";

type LearningRecord = Awaited<ReturnType<LearningContextSource["load"]>>["learningRecords"][number];

/** Turn program-written history events into citable, non-simulated learning records. */
export function observedRecords(events: LearnerEvent[], courseId: string): LearningRecord[] {
  return events.flatMap((event): LearningRecord[] => {
    if (event.type === "objective_result") {
      const ratio = event.correct / event.total;
      return [{
        id: event.id, learnerId: event.learnerId, courseId, concept: taskCatalog[event.taskType].name, observedAt: event.at,
        outcome: ratio >= 0.8 ? "mastered" : ratio >= 0.5 ? "needs_review" : "incorrect",
        evidence: `${event.correct}/${event.total} correct (${event.source === "official" ? "official set" : "generated set"} ${event.setId})`,
        simulated: false,
      }];
    }
    if (event.type === "assessment" && event.status !== "needs_retry" && event.estimatedBand !== null) {
      const { min, max, label } = examDefinitions[event.exam].scale;
      const ratio = (event.estimatedBand - min) / (max - min);
      return [{
        id: event.id, learnerId: event.learnerId, courseId, concept: taskCatalog[event.taskType].name, observedAt: event.at,
        outcome: ratio >= 0.75 ? "mastered" : ratio >= 0.55 ? "needs_review" : "incorrect",
        evidence: `Estimated ${event.estimatedBand} (${label}, ${event.status})`,
        simulated: false,
      }];
    }
    return [];
  });
}

/**
 * Learner context = teacher-authored seed (materials, profile, simulated demo
 * records) + records observed from this learner's own history.
 * The latest outcome per concept wins; at most 20 records reach a prompt.
 */
export function createLearnerContextSource(seed: LearningContextSource, history: LearnerHistoryStore): LearningContextSource {
  return {
    async load(request) {
      const [base, events] = await Promise.all([seed.load(request), history.list(request.learnerId, 200)]);
      const latest = new Map<string, LearningRecord>();
      for (const record of [...base.learningRecords, ...observedRecords(events, request.courseId)]) {
        const previous = latest.get(record.concept);
        if (!previous || record.observedAt > previous.observedAt) latest.set(record.concept, record);
      }
      const learningRecords = [...latest.values()].sort((a, b) => b.observedAt.localeCompare(a.observedAt)).slice(0, 20);
      return learningContextSchema.parse({
        ...base,
        learningRecords,
        reviewConcepts: request.reviewMode === "new" ? [] : learningRecords.filter((r) => r.outcome !== "mastered").map((r) => r.concept),
      });
    },
  };
}

/** Short, factual learner brief for conversational agents. Data, not instructions. */
export function learnerBrief(context: Awaited<ReturnType<LearningContextSource["load"]>>): LearnerBrief {
  return {
    teacherFocus: context.teacherMaterials.flatMap((material) => material.objectives).slice(0, 6),
    recentOutcomes: context.learningRecords.slice(0, 8).map(({ concept, outcome, evidence, simulated }) => ({ concept, outcome, evidence, simulated })),
    reviewConcepts: context.reviewConcepts.slice(0, 6),
  };
}
