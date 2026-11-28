import type { PracticeGenerationAgent, PracticeSetRequest } from "@growfun/domain";
import { practiceSetRequestSchema, taskTypeIds, taskCatalog } from "@growfun/domain";
import { describe, expect, it } from "vitest";
import { localKnowledgeRetriever } from "../knowledge/local-retriever.js";
import { createMemoryPracticeAgent, createMemoryReviewAgent } from "./memory-practice-agent.js";
import { createPracticeOrchestrator } from "./practice-orchestrator.js";
import { InMemoryPracticeSetStore } from "./practice-store.js";

function orchestrator(generationAgent: PracticeGenerationAgent = createMemoryPracticeAgent(), reviewMode: "auto" | "always" = "auto") {
  return createPracticeOrchestrator({
    retriever: localKnowledgeRetriever,
    generationAgent,
    reviewAgent: createMemoryReviewAgent(),
    store: new InMemoryPracticeSetStore(),
    reviewMode,
  });
}

const request = (input: Partial<PracticeSetRequest> & Pick<PracticeSetRequest, "exam" | "taskTypes">) =>
  practiceSetRequestSchema.parse({ focus: "academic topics", ...input });

describe("practice orchestrator", () => {
  it("publishes every task type through the deterministic gates", async () => {
    for (const taskType of taskTypeIds) {
      const set = await orchestrator().generate(request({ exam: taskCatalog[taskType].exam, taskTypes: [taskType] }));
      expect(set.items[0]!.taskType).toBe(taskType);
      expect(set.orchestration.status).toBe("published");
    }
  });

  it("fits the learner's time and avoids repeating the previous set", async () => {
    const workflow = orchestrator();
    const first = await workflow.generate(
      request({ exam: "ielts", taskTypes: ["ielts_reading_passage", "ielts_writing_task2"], minutesAvailable: 20 }),
    );
    expect(first.items.reduce((sum, item) => sum + item.durationMinutes, 0)).toBeLessThanOrEqual(20);
    const second = await workflow.generate(first.request);
    expect(second.orchestration.novelty.comparedSets).toBe(1);
    expect(second.items.map((item) => item.title)).not.toEqual(first.items.map((item) => item.title));
  });

  it("writes explanations in the requested support language", async () => {
    const zh = await orchestrator().generate(request({ exam: "toefl", taskTypes: ["toefl_reading_daily_life"] }));
    const en = await orchestrator().generate(request({ exam: "toefl", taskTypes: ["toefl_reading_daily_life"], supportLanguage: "en" }));
    expect(zh.items[0]!.instructions).toMatch(/[一-鿿]/);
    expect(en.items[0]!.instructions).not.toMatch(/[一-鿿]/);
    expect(en.orchestration.events[0]!.detail).toBe("Request received and validated");
  });

  it("asks for one targeted revision when a draft breaks business rules, then publishes", async () => {
    const memory = createMemoryPracticeAgent();
    let calls = 0;
    const flaky: PracticeGenerationAgent = {
      mode: "memory",
      modelVersion: null,
      async generate(input) {
        calls += 1;
        const draft = await memory.generate(input);
        if (calls === 1) draft.items[0]!.evidenceIds = ["invented-source"];
        return draft;
      },
    };
    const set = await orchestrator(flaky).generate(request({ exam: "ielts", taskTypes: ["ielts_speaking_part2"] }));
    expect(set.orchestration.generation.attempts).toBe(2);
    expect(set.orchestration.events.some(({ state }) => state === "revising")).toBe(true);
  });

  it("runs the review agent when the policy requires it", async () => {
    const set = await orchestrator(undefined, "always").generate(request({ exam: "ielts", taskTypes: ["ielts_listening_section"] }));
    expect(set.orchestration.review.status).toBe("passed");
    expect(set.orchestration.review.source).toBe("memory");
  });
});
