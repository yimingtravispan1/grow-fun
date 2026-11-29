import { mkdir, writeFile } from "node:fs/promises";
import { planningRequestSchema } from "../packages/domain/src/index.ts";
import { createLearningPlanner, createOpenAiPlanningModel, createQwenPlanningModel } from "../apps/api/src/planning/learning-planner.ts";
import { createPlanningTools } from "../apps/api/src/planning/og-planning-tools.ts";
import { createOgRetriever } from "../apps/api/src/knowledge/og-retriever.ts";
import { createFileContextSource } from "../apps/api/src/lesson/file-context-source.ts";

async function main() {
  const provider = process.env.PLANNING_TEST_PROVIDER ?? "openai";
  if (provider !== "openai" && provider !== "qwen") throw new Error("PLANNING_TEST_PROVIDER must be openai or qwen");
  if (provider === "qwen" && (!process.env.QWEN_API_KEY || !process.env.QWEN_BASE_URL || !process.env.QWEN_MODEL)) {
    throw new Error("Configure QWEN_API_KEY, QWEN_BASE_URL and QWEN_MODEL first.");
  }
  const dir = new URL(provider === "qwen" ? "../local-data/rag/planning-validation-qwen/" : "../local-data/rag/planning-validation/", import.meta.url);
  await mkdir(dir, { recursive: true });
  const cases = [
    { id: "explicit-inference", input: { learnerId: "new-learner", prompt: "练习新版托福阅读推断题，10分钟，没有学习记录。", requestedSkill: "inference" } },
    { id: "cold-start", input: { learnerId: "new-learner", prompt: "我想提高托福阅读，今天10分钟，没有错题记录。" } },
    { id: "simulated-memory", input: { learnerId: "demo-toefl", prompt: "根据近期词汇错题安排10分钟托福阅读训练，模拟记录仅用于演示。", requestedSkill: "vocabulary" } },
  ];
  const results: unknown[] = [];
  for (const test of cases) {
    const submissions: unknown[] = [], toolErrors: string[] = [], actions: string[] = [];
    const model = provider === "qwen" ? createQwenPlanningModel({ model: process.env.QWEN_MODEL!,
      apiKey: process.env.QWEN_API_KEY!, baseURL: process.env.QWEN_BASE_URL! }) :
      createOpenAiPlanningModel(process.env.OPENAI_PLANNING_MODEL ?? process.env.OPENAI_MODEL ?? "");
    const planner = createLearningPlanner({
      provider,
      tools: createPlanningTools(createOgRetriever(), createFileContextSource()),
      model: async (messages, allowed, constraints) => {
        const last = messages.at(-1);
        if (last?.role === "tool" && typeof last.content === "string") {
          try { const output = JSON.parse(last.content); if (output.error) toolErrors.push(output.error); } catch {}
        }
        const result = await model(messages, allowed, constraints);
        for (const call of result.calls) {
          actions.push(call.name);
          if (call.name === "submit_plan") submissions.push(JSON.parse(call.arguments));
        }
        return result;
      },
    });
    const start = Date.now();
    let output: unknown;
    try {
      const plan = await planner.plan(planningRequestSchema.parse(test.input));
      output = { id: test.id, input: test.input, elapsedMs: Date.now() - start, status: plan.status,
        passed: plan.status === "ready", plan, actions, toolErrors, submissions };
    } catch (error) {
      output = { id: test.id, input: test.input, elapsedMs: Date.now() - start, status: "error", passed: false,
        error: error instanceof Error ? error.message : String(error), actions, toolErrors, submissions };
    }
    results.push(output);
    await writeFile(new URL(`${test.id}.json`, dir), JSON.stringify(output, null, 2));
    console.log(JSON.stringify(output));
  }
  const apiCases = [
    { id: "ielts", body: { prompt: "提高雅思阅读", exam: "ielts_academic" }, expected: "unsupported", expectedHttp: 200 },
    { id: "listening", body: { prompt: "练习听力", section: "listening" }, expected: "unsupported", expectedHttp: 200 },
    { id: "invalid-time", body: { prompt: "提高托福阅读", minutesAvailable: 999 }, expected: "invalid_plan_request", expectedHttp: 400 },
    { id: "reading-negative-keyword", body: { prompt: "只练托福阅读，不需要听力" }, expected: "ready", expectedHttp: 200 },
  ];
  for (const test of apiCases) {
    const response = await fetch("http://127.0.0.1:3000/v1/plans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(test.body) });
    const output = await response.json();
    const result = { id: test.id, input: test.body, httpStatus: response.status, output,
      passed: response.status === test.expectedHttp && (output.status ?? output.error) === test.expected };
    results.push(result); console.log(JSON.stringify(result));
  }
  await writeFile(new URL("results.json", dir), JSON.stringify({ provider, testedAt: new Date().toISOString(), results }, null, 2));
}
main().catch(error => { console.error({ message: error.message }); process.exitCode = 1; });
