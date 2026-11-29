import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import type { LearningContextRequest } from "@growfun/domain";
import { createFileContextSource } from "./file-context-source.js";

const request: LearningContextRequest = { learnerId: "demo-toefl", courseId: "academic-english" };

describe("file-backed learning context", () => {
  it("isolates learners and courses and can disable targeted review", async () => {
    const source = createFileContextSource();
    expect((await source.load(request)).teacherMaterials).toHaveLength(1);
    expect((await source.load({ ...request, learnerId: "other" })).teacherMaterials).toHaveLength(0);
    expect((await source.load({ ...request, courseId: "other" })).learningRecords).toHaveLength(0);
    expect((await source.load({ ...request, reviewMode: "new" })).reviewConcepts).toEqual([]);
  });

  it("selects the latest published material and latest outcome per concept", async () => {
    const data = JSON.parse(await readFile(new URL("../data/learning-context.json", import.meta.url), "utf8"));
    data.teacherMaterials.push({ ...data.teacherMaterials[0], version: 2, title: "新版讲义" });
    data.teacherMaterials.push({ ...data.teacherMaterials[0], version: 3, status: "draft", title: "未发布" });
    data.learningRecords.push({ ...data.learningRecords[0], id: "latest", outcome: "mastered", observedAt: "2026-11-04T18:00:00Z" });
    const directory = await mkdtemp(join(tmpdir(), "growfun-context-"));
    try {
      const path = join(directory, "context.json");
      await writeFile(path, JSON.stringify(data));
      const context = await createFileContextSource(pathToFileURL(path)).load(request);
      expect(context.teacherMaterials[0]?.version).toBe(2);
      expect(context.reviewConcepts).not.toContain("hypothesis");
      expect(context.reviewConcepts).toContain("evidence");
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});
