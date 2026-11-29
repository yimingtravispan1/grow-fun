import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { planningRequestSchema } from "../packages/domain/src/index.ts";

// Real HTTP acceptance, not an in-process model mock. Run against the restarted
// API; these calls consume the provider's credits. Each run preserves its inputs.
async function main() {
  const base = process.env.PLANNING_TEST_URL ?? "http://127.0.0.1:3000";
  const dir = resolve("local-data/rag", "planning-acceptance", new Date().toISOString().replace(/[:.]/g, "-"));
  await mkdir(dir, { recursive: true });
  const units = JSON.parse(await readFile("local-data/rag/og-text/units.json", "utf8")) as { id: string; title: string; pages: number[] }[];
  const data = JSON.parse(await readFile("apps/api/src/data/learning-context.json", "utf8")) as {
    learningRecords: { id: string; learnerId: string; courseId: string; simulated: boolean }[] };
  const cases = [
    { id: "cold-start", input: { learnerId: "acceptance-new-learner", prompt: "我想提高2026新版托福阅读，今天10分钟，没有历史学习记录。不要猜测我的薄弱项。" }, status: "ready", http: 200 },
    { id: "explicit-inference", input: { learnerId: "acceptance-new-learner", prompt: "练习新版托福阅读推断题，10分钟，没有学习记录。", requestedSkill: "inference" }, status: "ready", http: 200 },
    { id: "simulated-memory", input: { learnerId: "demo-toefl", prompt: "根据近期词汇错题安排10分钟托福阅读训练，模拟记录仅用于演示。", requestedSkill: "vocabulary" }, status: "ready", http: 200 },
    { id: "complete-words", input: { learnerId: "acceptance-new-learner", prompt: "只练2026新版托福阅读 Complete the Words 补全单词，10分钟，不要改成选择词义题。", requestedTaskType: "complete_words" }, status: "ready", http: 200 },
    { id: "daily-life", input: { learnerId: "acceptance-new-learner", prompt: "练习日常生活阅读的事实题，10分钟。", requestedTaskType: "daily_life", requestedSkill: "factual" }, status: "ready", http: 200 },
    { id: "negated-listening", input: { learnerId: "acceptance-new-learner", prompt: "只练托福阅读，不需要听力" }, status: "ready", http: 200 },
    { id: "ielts-boundary", input: { prompt: "提高雅思阅读", exam: "ielts_academic" }, status: "unsupported", http: 200 },
    { id: "invalid-time", input: { prompt: "提高托福阅读", minutesAvailable: 999 }, status: "invalid_plan_request", http: 400 },
  ];
  async function run(test: typeof cases[number]) {
    const start = Date.now();
    try {
      const response = await fetch(`${base}/v1/plans`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(test.input), signal: AbortSignal.timeout(330000) });
      const output = await response.json();
      const failures: string[] = [];
      if (response.status !== test.http || (output.status ?? output.error) !== test.status) failures.push("unexpected_status");
      if (output.status === "ready") {
        const req = planningRequestSchema.parse(test.input);
        const validRecords = data.learningRecords.filter(r => r.learnerId === req.learnerId && r.courseId === req.courseId);
        if (output.provider === "memory" || !output.execution?.model || !output.execution?.modelCalls) failures.push("not_real_model");
        if (output.draft.tasks.reduce((n: number, t: any) => n+t.minutes, 0) > req.minutesAvailable) failures.push("time_budget");
        if (validRecords.length === 0 && output.memoryBasis !== "none") failures.push("invented_memory_basis");
        if (validRecords.length && validRecords.every(r => r.simulated) && output.memoryBasis !== "simulated") failures.push("simulation_not_marked");
        for (const task of output.draft.tasks) {
          if (req.requestedTaskType && task.taskType !== req.requestedTaskType) failures.push("task_changed");
          if (req.requestedSkill && task.skill !== req.requestedSkill) failures.push("skill_changed");
          const required = task.taskType === "complete_words" ? ["complete-words"] : ["daily-academic", task.skill];
          for (const unitId of required) if (!task.evidenceIds.some((id: string) => id.startsWith(`${unitId}-p`))) failures.push("missing_guide");
          if (task.taskType === "complete_words" && (task.skill !== null || task.questionCount !== 10)) failures.push("invalid_cloze");
          if (!task.memoryRecordIds.every((id: string) => validRecords.some(r => r.id === id))) failures.push("invented_memory_id");
          for (const id of task.evidenceIds) {
            const evidence = output.evidence.find((e: any) => e.id === id);
            const unit = units.find(u => id.startsWith(`${u.id}-p`));
            if (!evidence || !unit || evidence.title !== unit.title || JSON.stringify(evidence.pages) !== JSON.stringify(unit.pages)) failures.push("invalid_citation");
          }
        }
        if (test.id === "cold-start" && output.draft.strategy !== "diagnostic") failures.push("cold_start_not_diagnostic");
      }
      const result = { ...test, httpStatus: response.status, elapsedMs: Date.now()-start, passed: failures.length === 0, failures, output };
      await writeFile(resolve(dir, `${test.id}.json`), JSON.stringify(result, null, 2));
      console.log(JSON.stringify({ id: test.id, passed: result.passed, status: output.status ?? output.error, elapsedMs: result.elapsedMs, failures,
        execution: output.execution, tasks: output.draft?.tasks }));
      return result;
    } catch (error) {
      const result = { ...test, passed: false, error: error instanceof Error ? error.message : "request_failed", elapsedMs: Date.now()-start };
      await writeFile(resolve(dir, `${test.id}.json`), JSON.stringify(result, null, 2));
      console.log(JSON.stringify(result)); return result;
    }
  }
  const results = [];
  for (let i=0; i<cases.length; i+=2) results.push(...await Promise.all(cases.slice(i,i+2).map(run)));
  await writeFile(resolve(dir, "results.json"), JSON.stringify({ base, testedAt: new Date().toISOString(), concurrency: 2, results }, null, 2));
  console.log(JSON.stringify({ outputDir: dir, passed: results.filter(r => r.passed).length, total: results.length }));
  if (results.some(r => !r.passed)) process.exitCode = 1;
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Acceptance failed"); process.exitCode = 1; });
