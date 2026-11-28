import type { PracticeSet, RecentPracticeSummary } from "@growfun/domain";

/** Repository port for published practice sets. In-memory for the demo. */
export interface PracticeSetStore {
  get(setId: string): PracticeSet | undefined;
  recent(learnerId: string, limit?: number): RecentPracticeSummary[];
  save(set: PracticeSet): void;
}

export class InMemoryPracticeSetStore implements PracticeSetStore {
  private readonly byId = new Map<string, PracticeSet>();
  private readonly byLearner = new Map<string, string[]>();

  constructor(private readonly maximumSetsPerLearner = 50) {}

  get(setId: string) {
    return this.byId.get(setId);
  }

  recent(learnerId: string, limit = 10): RecentPracticeSummary[] {
    return (this.byLearner.get(learnerId) ?? [])
      .slice(-limit)
      .reverse()
      .flatMap((id) => {
        const set = this.byId.get(id);
        return set ? [{ id: set.id, title: set.title, items: set.items }] : [];
      });
  }

  save(set: PracticeSet) {
    this.byId.set(set.id, set);
    const ids = [...(this.byLearner.get(set.request.learnerId) ?? []), set.id];
    const kept = ids.slice(-this.maximumSetsPerLearner);
    for (const dropped of ids.slice(0, ids.length - kept.length)) this.byId.delete(dropped);
    this.byLearner.set(set.request.learnerId, kept);
  }
}
