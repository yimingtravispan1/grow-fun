import { describe, expect, it } from "vitest";
import { planningRequestSchema } from "@growfun/domain";
import type { LearningContext, PlanSubmission } from "@growfun/domain";
import { createLearningPlanner } from "./learning-planner.js";
import type { PlanningModel } from "./learning-planner.js";
import type { PlanningTools } from "./og-planning-tools.js";

const request = planningRequestSchema.parse({ prompt: "提高托福阅读" });
const empty: LearningContext = { teacherMaterials: [], learningRecords: [], reviewConcepts: [], notes: [] };
const hits = ["daily-academic", "complete-words", "factual", "inference", "vocabulary"].map(skill => ({ id: `${skill}-p1-1`, unitId: skill,
  title: skill, source: "ETS OG test fixture", pages: [1], content: "test evidence", score: 0.6 }));
function tools(context = empty): PlanningTools {
  return { context: async () => context, search: async () => hits };
}
const draft: PlanSubmission = { strategy: "diagnostic",
  tasks: [{ taskType: "academic_passage", skill: "factual", questionCount: 2, minutes: 8,
    memoryRecordIds: [] }] };
function scripted(actions: { name: string; args: unknown }[]): PlanningModel {
  let i = 0;
  return async () => {
    const action = actions[i++]!;
    const call = { id: `c${i}`, name: action.name, arguments: JSON.stringify(action.args) };
    return { calls: [call], message: { role: "assistant", content: null,
      tool_calls: [{ id: call.id, type: "function", function: { name: call.name, arguments: call.arguments } }] } };
  };
}
const preparation = [
  { name: "search_og", args: { query: "factual questions", taskType: "academic_passage", skill: "factual" } },
];
describe("learning planner", () => {
  it("creates a cold-start diagnostic without inventing ability evidence", async () => {
    const plan = await createLearningPlanner({ tools: tools() }).plan(request);
    expect(plan.status).toBe("ready"); expect(plan.memoryBasis).toBe("none");
    expect(plan.draft?.strategy).toBe("diagnostic");
    expect(plan.draft?.tasks[0]?.memoryRecordIds).toEqual([]);
  });
  it("respects a user-selected skill", async () => {
    const plan = await createLearningPlanner({ tools: tools() }).plan({ ...request, requestedSkill: "inference" });
    expect(plan.draft?.tasks[0]?.skill).toBe("inference");
  });
  it("marks simulated records instead of claiming observed proficiency", async () => {
    const context = { ...empty, learningRecords: [{ id: "m1", learnerId: request.learnerId,
      courseId: request.courseId, concept: "word", observedAt: "2026-11-01T00:00:00Z",
      outcome: "incorrect" as const, evidence: "demo", simulated: true }], reviewConcepts: ["word"] };
    const plan = await createLearningPlanner({ tools: tools(context) }).plan(request);
    expect(plan.memoryBasis).toBe("simulated");
    expect(plan.draft?.tasks[0]?.skill).toBe("vocabulary");
    expect(plan.draft?.strategy).not.toBe("personalized");
  });
  it("stops unsupported exams before using tools", async () => {
    const never = { context: async () => { throw new Error("Unexpected tool"); }, search: async () => [] };
    expect((await createLearningPlanner({ tools: never }).plan({ ...request, exam: "ielts_academic" })).status).toBe("unsupported");
  });
  it("reports missing OG evidence instead of fabricating citations", async () => {
    const plan = await createLearningPlanner({ tools: { ...tools(), search: async () => [] } }).plan(request);
    expect(plan.status).toBe("insufficient_evidence"); expect(plan.draft).toBeNull();
  });
  it("executes model tool decisions and rejects a fabricated citation before repair", async () => {
    const model = scripted([...preparation,
      { name: "submit_plan", args: { ...draft, tasks: [{ ...draft.tasks[0]!, evidenceIds: ["fake"] }] } },
      { name: "submit_plan", args: draft }]);
    const plan = await createLearningPlanner({ tools: tools(), model }).plan(request);
    expect(plan.status).toBe("ready"); expect(plan.provider).toBe("openai");
    expect(plan.trace.some(t => t.detail.includes("invalid_arguments"))).toBe(true);
  });
  it("rejects over-budget plans and then accepts a corrected plan", async () => {
    const model = scripted([...preparation,
      { name: "submit_plan", args: { ...draft, tasks: [{ ...draft.tasks[0]!, minutes: 15 }] } },
      { name: "submit_plan", args: draft }]);
    const plan = await createLearningPlanner({ tools: tools(), model }).plan(request);
    expect(plan.draft?.tasks[0]?.minutes).toBe(8);
  });
  it("ends after the model decision budget", async () => {
    const model = scripted(Array.from({ length: 7 }, () => ({ name: "get_capability_map", args: {} })));
    expect((await createLearningPlanner({ tools: tools(), model }).plan(request)).status).toBe("insufficient_evidence");
  });
  it.each(["只练托福阅读，不需要听力", "只练阅读不练听力和口语", "TOEFL reading without listening", "I don't need listening or speaking, only reading"])("does not reject an explicitly excluded section: %s", async prompt => {
    const plan = await createLearningPlanner({ tools: tools() }).plan({ ...request, prompt });
    expect(plan.status).toBe("ready");
  });
  it.each(["练习听力", "不练听力但要口语", "reading and listening", "不是阅读而是写作"])("still rejects a positively requested unsupported section: %s", async prompt => {
    expect((await createLearningPlanner({ tools: tools() }).plan({ ...request, prompt })).status).toBe("unsupported");
  });
  it("plans Complete the Words separately from insert-text", async () => {
    const plan = await createLearningPlanner({ tools: tools() }).plan({ ...request, prompt: "只练 Complete the Words 补全单词，不要改成选择词义题" });
    expect(plan.status).toBe("ready");
    expect(plan.draft?.tasks[0]).toMatchObject({ taskType: "complete_words", skill: null, questionCount: 10 });
    expect(plan.draft?.tasks[0]?.evidenceIds).toEqual(["complete-words-p1-1"]);
  });
  it("rejects conflicting task and skill selections before reading data", async () => {
    const plan = await createLearningPlanner({ tools: tools() }).plan({ ...request, requestedTaskType: "complete_words", requestedSkill: "inference" });
    expect(plan.status).toBe("unsupported"); expect(plan.trace).toEqual([]);
  });
  it("does not publish model-written history claims in any prose field", async () => {
    const model = scripted([...preparation,
      { name: "submit_plan", args: { ...draft, rationale: "根据你的历史错题，你的推断能力薄弱" } },
      { name: "submit_plan", args: draft }]);
    const plan = await createLearningPlanner({ tools: tools(), model }).plan(request);
    expect(plan.status).toBe("ready");
    expect(plan.trace.some(t => t.detail.includes("invalid_arguments"))).toBe(true);
    expect(plan.draft?.rationale).toContain("没有历史练习记录");
    expect(JSON.stringify(plan.draft)).not.toContain("能力薄弱");
  });
  it("rejects fabricated memory IDs, with a specific trace error", async () => {
    const plan = await createLearningPlanner({ tools: tools(), model: scripted([...preparation,
      { name: "submit_plan", args: { ...draft, tasks: [{ ...draft.tasks[0]!, memoryRecordIds: ["fake-record"] }] } },
      { name: "submit_plan", args: draft }]) }).plan(request);
    expect(plan.status).toBe("ready"); expect(plan.trace.some(t => t.detail.includes("unknown_memory"))).toBe(true);
    expect(plan.draft?.tasks[0]?.memoryRecordIds).toEqual([]);
  });
  it("requires a task guide as well as a skill guide", async () => {
    const plan = await createLearningPlanner({ tools: { ...tools(), search: async () => hits.filter(h => h.unitId !== "daily-academic") },
      model: scripted([...preparation, ...Array.from({ length: 4 }, () => ({ name: "submit_plan", args: draft }))]) }).plan(request);
    expect(plan.status).toBe("insufficient_evidence"); expect(plan.trace.some(t => t.detail.includes("missing_guide"))).toBe(true);
  });
  it("does not let a requested cloze task be silently replaced", async () => {
    const cloze = { strategy: "targeted", tasks: [{ ...draft.tasks[0]!, taskType: "complete_words", skill: null, questionCount: 10 }] };
    const plan = await createLearningPlanner({ tools: tools(), model: scripted([
      { name: "search_og", args: { query: "complete words", taskType: "complete_words", skill: null } },
      { name: "submit_plan", args: draft }, { name: "submit_plan", args: cloze }]) }).plan({ ...request, requestedTaskType: "complete_words" });
    expect(plan.status).toBe("ready"); expect(plan.trace.some(t => t.detail.includes("requested_task"))).toBe(true);
  });
  it("prepares context once and restricts available tools by phase", async () => {
    let reads = 0;
    const phases: string[][] = [];
    const original = scripted([...preparation, { name: "submit_plan", args: draft }]);
    const model: PlanningModel = async (messages, allowed) => { phases.push(allowed!); return original(messages); };
    const plan = await createLearningPlanner({ tools: { ...tools(), context: async () => { reads++; return empty; } }, model }).plan(request);
    expect(reads).toBe(1); expect(plan.execution.modelCalls).toBe(2);
    expect(phases).toEqual([["search_og"], ["search_og", "submit_plan"]]);
  });
  it("stops exposing search after two lookups and keeps aggregate usage", async () => {
    const phases: string[][] = [];
    const original = scripted([...preparation, ...preparation, { name: "submit_plan", args: draft }]);
    const model: PlanningModel = async (messages, allowed) => { phases.push(allowed!); return { ...await original(messages),
      meta: { model: "test-snapshot", requestId: `req-${phases.length}`, inputTokens: 100, outputTokens: 20 } }; };
    const plan = await createLearningPlanner({ tools: tools(), model }).plan(request);
    expect(phases[2]).toEqual(["submit_plan"]);
    expect(plan.execution).toMatchObject({ model: "test-snapshot", modelCalls: 3, inputTokens: 300, outputTokens: 60 });
  });
  it("cannot personalize based only on simulated records", async () => {
    const plan = await createLearningPlanner({ tools: tools(), model: scripted([...preparation,
      { name: "submit_plan", args: { ...draft, strategy: "personalized" } },
      { name: "submit_plan", args: draft }]) }).plan(request);
    expect(plan.status).toBe("ready"); expect(plan.trace.some(t => t.detail.includes("observed_records"))).toBe(true);
  });
  it("prevents fresh searches once an explicitly requested target is grounded", async () => {
    const phases: string[][] = [];
    const seen: unknown[] = [];
    const original = scripted([
      { name: "search_og", args: { query: "inference", taskType: "academic_passage", skill: "inference" } },
      { name: "submit_plan", args: { ...draft, tasks: [{ ...draft.tasks[0]!, skill: "inference" }] } },
    ]);
    const model: PlanningModel = async (messages, allowed, constraints) => { phases.push(allowed!); seen.push(constraints); return original(messages); };
    const plan = await createLearningPlanner({ tools: tools(), model }).plan({ ...request, requestedSkill: "inference" });
    expect(plan.status).toBe("ready"); expect(phases[1]).toEqual(["submit_plan"]);
    expect(seen[1]).toMatchObject({ retrievedTargets: [{ taskType: "academic_passage", skill: "inference" }] });
    expect(plan.draft?.tasks[0]?.evidenceIds).toEqual(["daily-academic-p1-1", "inference-p1-1"]);
  });
  it("locally rejects an unsearched task even if it shares a parent guide", async () => {
    const plan = await createLearningPlanner({ tools: tools(), model: scripted([...preparation,
      { name: "submit_plan", args: { ...draft, tasks: [{ ...draft.tasks[0]!, taskType: "daily_life" }] } },
      { name: "submit_plan", args: draft }]) }).plan(request);
    expect(plan.status).toBe("ready"); expect(plan.trace.some(t => t.detail.includes("unretrieved_target"))).toBe(true);
  });
});
