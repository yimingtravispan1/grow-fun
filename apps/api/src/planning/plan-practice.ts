import type { LearningPlan, PlanningRequest, PracticeSetRequest, ReadingTaskType, SupportLanguage, TaskType } from "@growfun/domain";
import { practiceSetRequestSchema } from "@growfun/domain";
import { skillLabels } from "./reading-rules.js";

export const catalogTaskFor: Record<ReadingTaskType, TaskType> = {
  complete_words: "toefl_reading_complete_words",
  daily_life: "toefl_reading_daily_life",
  academic_passage: "toefl_reading_academic_passage",
};

/** Keeps ready plans server-side so a client can only confirm a plan the planner actually produced. */
export class PlanStore {
  private readonly plans = new Map<string, { plan: LearningPlan; request: PlanningRequest; savedAt: number }>();

  constructor(private readonly ttlMs = 60 * 60 * 1000, private readonly capacity = 200) {}

  save(plan: LearningPlan, request: PlanningRequest) {
    if (plan.status !== "ready" || !plan.draft) return;
    this.plans.set(plan.id, { plan, request, savedAt: Date.now() });
    while (this.plans.size > this.capacity) this.plans.delete(this.plans.keys().next().value!);
  }

  get(planId: string) {
    const entry = this.plans.get(planId);
    if (!entry || Date.now() - entry.savedAt > this.ttlMs) {
      this.plans.delete(planId);
      return undefined;
    }
    return entry;
  }
}

/** A confirmed plan becomes an ordinary practice-set request for the practice orchestrator. */
export function practiceRequestFromPlan(
  entry: { plan: LearningPlan; request: PlanningRequest },
  supportLanguage: SupportLanguage,
): PracticeSetRequest {
  const tasks = entry.plan.draft!.tasks;
  const skills = [...new Set(tasks.flatMap((task) => (task.skill ? [skillLabels[task.skill]] : [])))];
  const focus = [entry.request.prompt, skills.length ? `重点技能：${skills.join("、")}` : ""].filter(Boolean).join("；").slice(0, 500);
  return practiceSetRequestSchema.parse({
    learnerId: entry.request.learnerId,
    exam: "toefl",
    taskTypes: [...new Set(tasks.map((task) => catalogTaskFor[task.taskType]))],
    focus: focus.length >= 2 ? focus : "TOEFL reading",
    supportLanguage,
    minutesAvailable: Math.max(5, tasks.reduce((sum, task) => sum + task.minutes, 0)),
  });
}

export function planOffersOfficialCloze(plan: LearningPlan) {
  return Boolean(plan.draft?.tasks.some((task) => task.taskType === "complete_words" && task.questionCount === 10));
}
