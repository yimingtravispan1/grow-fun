import type { LessonPlan, RecentLessonSummary } from "@growfun/domain";

export interface LessonHistoryStore {
  recent(learnerId: string, limit?: number): RecentLessonSummary[];
  save(learnerId: string, lesson: LessonPlan): void;
  get(lessonId: string): LessonPlan | undefined;
}

export class InMemoryLessonHistoryStore implements LessonHistoryStore {
  private readonly lessonsByLearner = new Map<string, LessonPlan[]>();

  constructor(private readonly maximumLessonsPerLearner = 50) {}

  recent(learnerId: string, limit = 10): RecentLessonSummary[] {
    return (this.lessonsByLearner.get(learnerId) ?? [])
      .slice(-limit)
      .reverse()
      .map(({ id, title, learningObjectives, activities }) => ({ id, title, learningObjectives, activities }));
  }

  get(lessonId: string) {
    for (const lessons of this.lessonsByLearner.values()) {
      const match = lessons.find((lesson) => lesson.id === lessonId);
      if (match) return match;
    }
    return undefined;
  }

  save(learnerId: string, lesson: LessonPlan) {
    const lessons = [...(this.lessonsByLearner.get(learnerId) ?? []), lesson].slice(-this.maximumLessonsPerLearner);
    this.lessonsByLearner.set(learnerId, lessons);
  }
}

