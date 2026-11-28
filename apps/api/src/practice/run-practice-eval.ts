/**
 * Fixed evaluation: generate one practice item for every task type with the
 * configured providers and report which ones pass the publishing gate.
 * Usage: npm run eval:practice (memory) or with GENERATION_PROVIDER set.
 */
import { practiceSetRequestSchema, taskTypeIds, taskCatalog } from "@growfun/domain";
import { config } from "../config.js";
import { createWiring } from "../wiring.js";

const wiring = createWiring(config);
let failures = 0;

for (const taskType of taskTypeIds) {
  const exam = taskCatalog[taskType].exam;
  const started = Date.now();
  try {
    const set = await wiring.orchestrator.generate(
      practiceSetRequestSchema.parse({ learnerId: `eval-${taskType}`, exam, taskTypes: [taskType], focus: "general academic topics" }),
    );
    console.log(`PASS ${taskType} attempts=${set.orchestration.generation.attempts} review=${set.orchestration.review.status} ${Date.now() - started}ms`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${taskType} ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`\n${taskTypeIds.length - failures}/${taskTypeIds.length} task types passed.`);
process.exitCode = failures > 0 ? 1 : 0;
