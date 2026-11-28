import { examDefinitions, type LearnerPracticeSet, type ResponseAssessmentProvider } from "@growfun/domain";
import { describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { createWiring, memoryWiringConfig } from "../wiring.js";
import { createAssessmentService, underLengthCap } from "./assessment-service.js";
import { findCommonErrors } from "./memory-assessment-provider.js";

// 178 words with three deliberate errors: "can not", "a educated", "they has".
const shortEssay =
  "Some people think university should be free for everyone, while others believe students should pay. In my opinion, university education should be free, although some limits are necessary. Firstly, free education gives poor students equal chance. For example, in my country many talented students can not afford the fees, so they give up their dream. If the tuition is free, society will benefit from their skills. Secondly, a educated population helps the economy grow. Countries such as Germany offer free university and they has a strong industry. On the other hand, free education costs the government a lot of money. Taxpayers must pay for students who may not finish their degree. However, this problem can be solved by setting academic requirements. Students who fail many courses could be asked to pay part of the cost. In conclusion, I believe the benefits of free university outweigh the costs, as long as the government sets clear rules to prevent waste. This policy can create a fairer and more productive society for the future generations and it is a good investment.";

/** An assessor that rates everything highly, to prove the cap is applied by code, not by the provider. */
const generousProvider: ResponseAssessmentProvider = {
  mode: "openai",
  modelVersion: "stub",
  async assess(input) {
    return {
      criteria: input.criteria.map((criterionId) => ({ criterionId, band: 8, evidence: ["quote"], feedback: "Strong.", improvements: [] })),
      corrections: [],
      summary: "Strong essay.",
      nextStep: "Keep going.",
      confidence: 0.9,
    };
  },
};

async function assessEssay(provider: ResponseAssessmentProvider | null, essay: string) {
  const deps = createWiring(memoryWiringConfig);
  const app = buildApp({ ...deps, ...(provider ? { assessment: createAssessmentService(provider) } : {}), logger: false });
  const set = (
    await app.inject({ method: "POST", url: "/v1/practice-sets", payload: { exam: "ielts", taskTypes: ["ielts_writing_task2"], focus: "education" } })
  ).json() as LearnerPracticeSet;
  const response = await app.inject({
    method: "POST",
    url: `/v1/practice-sets/${set.id}/items/${set.items[0]!.id}/response`,
    payload: { response: essay, source: "typed" },
  });
  await app.close();
  return response.json().assessment;
}

describe("under-length cap", () => {
  const ielts = examDefinitions.ielts.scale;
  const toefl = examDefinitions.toefl.scale;

  it("scales with how far below the minimum the response is", () => {
    expect(underLengthCap(125, 250, ielts)).toBe(5);
    expect(underLengthCap(178, 250, ielts)).toBe(5.5);
    expect(underLengthCap(249, 250, ielts)).toBe(6.5);
    expect(underLengthCap(178, 250, toefl)).toBe(4);
  });

  it("caps task response for any assessor and explains why", async () => {
    const assessment = await assessEssay(generousProvider, shortEssay);
    const task = assessment.criteria.find((c: { criterionId: string }) => c.criterionId === "ielts_task_response");
    expect(task.band).toBe(5.5);
    expect(task.feedback).toContain("字数不足");
    // Other criteria are left to the assessor.
    expect(assessment.criteria.find((c: { criterionId: string }) => c.criterionId === "ielts_lexical_resource").band).toBe(8);
    expect(assessment.nextStep).toContain("250");
  });

  it("does not cap a response that meets the minimum", async () => {
    const assessment = await assessEssay(generousProvider, `${shortEssay} ${shortEssay}`);
    expect(assessment.criteria.find((c: { criterionId: string }) => c.criterionId === "ielts_task_response").band).toBe(8);
  });
});

describe("memory assessor", () => {
  it("finds frequent learner errors without flagging correct articles", () => {
    const hits = findCommonErrors("They has a educated view. He have an idea. I can not go. A university and an hour are fine. i think so.");
    expect(hits.map(({ original, suggestion }) => `${original}->${suggestion}`)).toEqual([
      "They has->They have",
      "a educated->an educated",
      "He have->He has",
      "can not->cannot",
      "i->I",
    ]);
  });

  it("returns corrections and a different evidence quote per criterion", async () => {
    const assessment = await assessEssay(null, shortEssay);
    const originals = assessment.corrections.map((c: { original: string }) => c.original);
    expect(originals).toEqual(expect.arrayContaining(["can not", "a educated", "they has"]));
    const quotes = new Set(assessment.criteria.map((c: { evidence: string[] }) => c.evidence[0]));
    expect(quotes.size).toBeGreaterThan(1);
    expect(assessment.criteria.find((c: { criterionId: string }) => c.criterionId === "ielts_task_response").band).toBeLessThanOrEqual(5.5);
  });
});
