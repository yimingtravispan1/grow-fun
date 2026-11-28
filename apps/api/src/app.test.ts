import { taskTypeIds, type LearnerPracticeSet } from "@growfun/domain";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { createWiring, memoryWiringConfig } from "./wiring.js";

function setup() {
  const deps = createWiring(memoryWiringConfig);
  return { app: buildApp({ ...deps, logger: false }), deps };
}

async function generate(app: ReturnType<typeof buildApp>, payload: Record<string, unknown>) {
  const response = await app.inject({ method: "POST", url: "/v1/practice-sets", payload });
  return response;
}

describe("API", () => {
  it("reports health and serves the exam catalog", async () => {
    const { app } = setup();
    expect((await app.inject({ method: "GET", url: "/health" })).json()).toEqual({ status: "ok" });
    const catalog = (await app.inject({ method: "GET", url: "/v1/catalog" })).json();
    expect(Object.keys(catalog.tasks)).toHaveLength(taskTypeIds.length);
    expect(catalog.exams.toefl.scale.max).toBe(6);
    await app.close();
  });

  it("retrieves only knowledge for the selected exam", async () => {
    const { app } = setup();
    const response = await app.inject({
      method: "POST",
      url: "/v1/knowledge/search",
      payload: { exam: "toefl", taskTypes: ["toefl_writing_email"], query: "写邮件 email" },
    });
    const matches = response.json().matches as Array<{ knowledgeId: string; exam: string; content?: string }>;
    expect(matches[0]!.knowledgeId).toBe("toefl-writing-tasks");
    expect(matches.every(({ exam }) => exam !== "ielts")).toBe(true);
    expect(matches[0]!.content).toBeUndefined();
    await app.close();
  });

  it("generates a learner view that hides answers, then grades objective answers on the server", async () => {
    const { app, deps } = setup();
    const response = await generate(app, {
      exam: "toefl",
      taskTypes: ["toefl_reading_daily_life", "toefl_writing_build_sentence"],
      focus: "campus life",
    });
    expect(response.statusCode).toBe(200);
    const set = response.json() as LearnerPracticeSet;
    const raw = JSON.stringify(set);
    expect(raw).not.toContain("\"answer\"");
    expect(raw).not.toContain("acceptedAnswers");
    expect(raw).not.toContain("sampleResponse");

    const stored = deps.store.get(set.id)!;
    const reading = stored.items[0]!;
    const answers = reading.questions.map((question) => ({
      questionId: question.id,
      response: question.kind === "choice" ? question.answer : "",
    }));
    const graded = await app.inject({
      method: "POST",
      url: `/v1/practice-sets/${set.id}/items/${reading.id}/objective`,
      payload: { answers },
    });
    expect(graded.statusCode).toBe(200);
    expect(graded.json().correct).toBe(graded.json().total);

    const ordering = stored.items[1]!;
    const first = ordering.questions[0]!;
    const wrongOrder = await app.inject({
      method: "POST",
      url: `/v1/practice-sets/${set.id}/items/${ordering.id}/objective`,
      payload: { answers: [{ questionId: first.id, response: "still I need to add the conclusion" }] },
    });
    expect(wrongOrder.json().results[0].isCorrect).toBe(false);
    await app.close();
  });

  it("assesses a written response per criterion and never scores audio criteria", async () => {
    const { app } = setup();
    const set = (await generate(app, { exam: "ielts", taskTypes: ["ielts_writing_task2"], focus: "education" })).json() as LearnerPracticeSet;
    const essay =
      "It is often argued that university education should be free. However, others believe students should pay. In my view, free tuition is better because it widens access. For example, talented students from poor families can study without debt. Moreover, society benefits from a more educated workforce. On the other hand, free education costs taxpayers a lot, and some students may not value it. Nevertheless, I believe the advantages outweigh the drawbacks. Therefore, governments should fund higher education, while asking graduates who earn high salaries to contribute through taxes. Overall, free university education is a worthwhile investment for the whole of society and for the next generation of workers and citizens.";
    const response = await app.inject({
      method: "POST",
      url: `/v1/practice-sets/${set.id}/items/${set.items[0]!.id}/response`,
      payload: { response: essay, source: "typed" },
    });
    expect(response.statusCode).toBe(200);
    const { assessment, sampleResponse } = response.json();
    expect(sampleResponse).toBeTruthy();
    expect(assessment.status).toBe("needs_retry"); // ~110 words is under half of 250
    expect(assessment.estimatedBand).toBeNull();

    const long = await app.inject({
      method: "POST",
      url: `/v1/practice-sets/${set.id}/items/${set.items[0]!.id}/response`,
      payload: { response: `${essay} ${essay}`, source: "typed" },
    });
    const estimated = long.json().assessment;
    expect(estimated.status).toBe("estimated");
    expect(estimated.criteria).toHaveLength(4);
    expect(estimated.estimatedBand).toBeGreaterThanOrEqual(0);
    expect(estimated.estimatedBand).toBeLessThanOrEqual(9);
    expect((estimated.estimatedBand * 2) % 1).toBe(0);
    expect(estimated.supportLanguage).toBe("zh-CN");
    await app.close();
  });

  it("scores TOEFL Listen and Repeat deterministically and leaves delivery not assessed", async () => {
    const { app, deps } = setup();
    const set = (await generate(app, { exam: "toefl", taskTypes: ["toefl_speaking_listen_repeat"], focus: "campus" })).json() as LearnerPracticeSet;
    const item = deps.store.get(set.id)!.items[0]!;
    const response = await app.inject({
      method: "POST",
      url: `/v1/practice-sets/${set.id}/items/${item.id}/response`,
      payload: { response: item.stimulus, source: "speech_transcript" },
    });
    const { assessment } = response.json();
    expect(assessment.estimatedBand).toBe(6);
    expect(assessment.criteria.find((c: { criterionId: string }) => c.criterionId === "toefl_delivery").status).toBe("not_assessed");
    expect(assessment.coverage).toBe(0.5);
    await app.close();
  });

  it("runs a bounded speaking-interview interaction", async () => {
    const { app } = setup();
    const started = await app.inject({
      method: "POST",
      url: "/v1/interactions",
      payload: { mode: "speaking_interview", exam: "toefl", taskType: "toefl_speaking_interview" },
    });
    expect(started.statusCode).toBe(200);
    let session = started.json();
    expect(session.turns[0].role).toBe("agent");

    for (let index = 0; index < 4; index += 1) {
      const next = await app.inject({
        method: "POST",
        url: `/v1/interactions/${session.id}/turns`,
        payload: { text: "I usually go for a walk because it helps me relax after studying." },
      });
      expect(next.statusCode).toBe(200);
      session = next.json();
    }
    expect(session.status).toBe("completed");
    const afterEnd = await app.inject({ method: "POST", url: `/v1/interactions/${session.id}/turns`, payload: { text: "hello" } });
    expect(afterEnd.statusCode).toBe(409);
    await app.close();
  });

  it("rejects mismatched exam/task requests", async () => {
    const { app } = setup();
    const response = await generate(app, { exam: "ielts", taskTypes: ["toefl_writing_email"], focus: "x topic" });
    expect(response.statusCode).toBe(400);
    await app.close();
  });
});
