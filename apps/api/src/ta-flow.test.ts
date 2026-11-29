import type { LearningPlan } from "@growfun/domain";
import { learningPlanSchema } from "@growfun/domain";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { parseOfficialCloze } from "./practice/official-bank.js";
import { createWiring, memoryWiringConfig } from "./wiring.js";

function plan(tasks: Array<{ taskType: "complete_words" | "academic_passage"; skill: "inference" | null; questionCount: number }>): LearningPlan {
  return learningPlanSchema.parse({
    id: `plan-${crypto.randomUUID()}`, status: "ready", provider: "memory", memoryBasis: "none", message: "ok",
    trace: [], evidence: [], execution: { model: null, modelCalls: 0, inputTokens: 0, outputTokens: 0, requestIds: [] },
    draft: { strategy: "targeted", title: "t", rationale: "r", nextStep: "n", uncertainties: ["u"],
      tasks: tasks.map((task) => ({ ...task, minutes: 6, memoryRecordIds: [], objective: "o", evidenceIds: ["og-1"] })) },
  });
}

const fixtureCloze = parseOfficialCloze({
  id: "fixture", exam: "toefl_2026", taskType: "complete_words", title: "Fixture set", sourceFile: "fixture.pdf",
  questionPdfPage: 4, answerPdfPage: 13,
  passage: "This complete sentence introduces a fixture. " + Array.from({ length: 10 }, (_, i) => `{{${i + 1}}}`).join(" "),
  items: Array.from({ length: 10 }, (_, i) => ({ number: i + 1, prefix: "pla", missing: "nt" })),
});

function setup(next: LearningPlan) {
  const deps = createWiring(memoryWiringConfig);
  deps.planner = { plan: async () => next };
  deps.loadOfficialCloze = async () => fixtureCloze;
  return { app: buildApp({ ...deps, logger: false }), deps };
}

describe("assistant flow: plan → practice → history", () => {
  it("turns a confirmed plan into a generated practice set for the mapped task types", async () => {
    const { app } = setup(plan([{ taskType: "academic_passage", skill: "inference", questionCount: 3 }]));
    const created = (await app.inject({ method: "POST", url: "/v1/plans", payload: { learnerId: "l1", prompt: "学术阅读推断题" } })).json();
    expect(created.offersOfficialSet).toBe(false);
    const response = await app.inject({ method: "POST", url: `/v1/plans/${created.id}/practice-set`, payload: {} });
    expect(response.statusCode).toBe(200);
    expect(response.json().request).toMatchObject({ exam: "toefl", taskTypes: ["toefl_reading_academic_passage"], learnerId: "l1" });
    expect((await app.inject({ method: "POST", url: `/v1/plans/${created.id}/practice-set`, payload: { source: "official" } })).statusCode).toBe(409);
    expect((await app.inject({ method: "POST", url: "/v1/plans/plan-missing/practice-set", payload: {} })).statusCode).toBe(404);
    await app.close();
  });

  it("serves an official set without answer keys and records real attempts in learner history", async () => {
    const { app } = setup(plan([{ taskType: "complete_words", skill: null, questionCount: 10 }]));
    const created = (await app.inject({ method: "POST", url: "/v1/plans", payload: { learnerId: "l2", prompt: "补全单词" } })).json();
    const set = (await app.inject({ method: "POST", url: `/v1/plans/${created.id}/practice-set`, payload: { source: "official" } })).json();
    expect(set.origin).toBe("official");
    expect(JSON.stringify(set)).not.toContain("acceptedAnswers");
    const item = set.items[0];
    const answers = item.questions.map((question: { id: string }, index: number) => ({ questionId: question.id, response: index < 7 ? "plant" : "x" }));
    const graded = (await app.inject({ method: "POST", url: `/v1/practice-sets/${set.id}/items/${item.id}/objective`, payload: { answers } })).json();
    expect(graded.correct).toBe(7);

    const learner = (await app.inject({ method: "GET", url: "/v1/learners/l2" })).json();
    expect(learner.history).toEqual([expect.objectContaining({ type: "objective_result", source: "official", correct: 7, total: 10 })]);
    expect(learner.brief.recentOutcomes).toEqual([expect.objectContaining({ concept: "Complete the Words", outcome: "needs_review", simulated: false })]);
    await app.close();
  });

  it("refuses official material to non-local clients", async () => {
    const { app } = setup(plan([{ taskType: "complete_words", skill: null, questionCount: 10 }]));
    const created = (await app.inject({ method: "POST", url: "/v1/plans", payload: { prompt: "补全单词" } })).json();
    const response = await app.inject({ method: "POST", url: `/v1/plans/${created.id}/practice-set`, payload: { source: "official" }, remoteAddress: "203.0.113.5" });
    expect(response.statusCode).toBe(403);
    await app.close();
  });
});
