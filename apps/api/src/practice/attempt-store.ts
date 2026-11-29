import type { ObjectiveResult, ResponseAssessment } from "@growfun/domain";

/**
 * The learner's latest graded result per practice item, written by program
 * code at grading time. The in-practice tutor reads it from here instead of
 * trusting a result the client sends.
 */
export type ItemAttempt =
  | { kind: "objective"; at: string; result: ObjectiveResult }
  | { kind: "assessment"; at: string; assessment: Pick<ResponseAssessment, "status" | "estimatedBand" | "summary" | "nextStep"> };

export interface ItemAttemptStore {
  save(setId: string, itemId: string, attempt: ItemAttempt): void;
  get(setId: string, itemId: string): ItemAttempt | undefined;
}

export class InMemoryItemAttemptStore implements ItemAttemptStore {
  private readonly attempts = new Map<string, ItemAttempt>();

  constructor(private readonly maximumEntries = 2000) {}

  save(setId: string, itemId: string, attempt: ItemAttempt) {
    const key = `${setId}\u0000${itemId}`;
    this.attempts.delete(key);
    this.attempts.set(key, attempt);
    if (this.attempts.size > this.maximumEntries) this.attempts.delete(this.attempts.keys().next().value!);
  }

  get(setId: string, itemId: string) {
    return this.attempts.get(`${setId}\u0000${itemId}`);
  }
}
