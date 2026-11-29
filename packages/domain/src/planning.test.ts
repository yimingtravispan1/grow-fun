import { describe, expect, it } from "vitest";
import { planSubmissionSchema, planningRequestSchema } from "./planning.js";

describe("planning contracts", () => {
  it("defaults to TOEFL 2026 reading", () => {
    expect(planningRequestSchema.parse({ prompt: "做一组阅读" })).toMatchObject({ exam: "toefl_2026", section: "reading" });
  });

  it("rejects model-authored prose or citations in a plan submission", () => {
    const task = { taskType: "academic_passage", skill: "inference", questionCount: 3, minutes: 6, memoryRecordIds: [] };
    expect(planSubmissionSchema.safeParse({ strategy: "targeted", tasks: [task] }).success).toBe(true);
    expect(planSubmissionSchema.safeParse({ strategy: "targeted", tasks: [{ ...task, evidenceIds: ["x"] }] }).success).toBe(false);
    expect(planSubmissionSchema.safeParse({ strategy: "targeted", tasks: [task], rationale: "学生推断能力弱" }).success).toBe(false);
  });
});
