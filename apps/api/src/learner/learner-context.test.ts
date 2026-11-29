import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { LearnerEventInput, LearningContextSource } from "@growfun/domain";
import { describe, expect, it } from "vitest";
import { FileLearnerHistoryStore, InMemoryLearnerHistoryStore } from "./history-store.js";
import { createLearnerContextSource } from "./learner-context.js";

const emptySeed: LearningContextSource = { async load() { return { teacherMaterials: [], learningRecords: [], reviewConcepts: [], notes: [] }; } };
const objective: LearnerEventInput = { type: "objective_result", learnerId: "l1", exam: "toefl", taskType: "toefl_reading_academic_passage",
  setId: "s1", itemId: "i1", source: "generated", correct: 1, total: 4, targetSkills: ["inference"] };

describe("learner history", () => {
  it("turns real attempts into observed, citable records", async () => {
    const history = new InMemoryLearnerHistoryStore();
    const event = await history.append(objective);
    const context = await createLearnerContextSource(emptySeed, history).load({ learnerId: "l1", courseId: "c" });
    expect(context.learningRecords).toEqual([expect.objectContaining({ id: event.id, simulated: false, outcome: "incorrect" })]);
    expect(context.reviewConcepts).toEqual(["Read an Academic Passage"]);
    expect((await createLearnerContextSource(emptySeed, history).load({ learnerId: "other", courseId: "c" })).learningRecords).toEqual([]);
  });

  it("persists events per learner and refuses path-like learner IDs", async () => {
    const dir = await mkdtemp(join(tmpdir(), "learners-"));
    try {
      const store = new FileLearnerHistoryStore(pathToFileURL(`${dir}/`));
      await store.append({ ...objective, learnerId: "../escape" });
      await store.append(objective);
      expect(await new FileLearnerHistoryStore(pathToFileURL(`${dir}/`)).list("l1")).toHaveLength(1);
      expect(await store.list("../escape")).toHaveLength(1);
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});
