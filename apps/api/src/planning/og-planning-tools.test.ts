import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { createPlanningTools } from "./og-planning-tools.js";

describe("planning guide lookup", () => {
  it("loads both task and skill guides by indexed metadata without an embedding call", async () => {
    const dir = await mkdtemp(join(tmpdir(), "growfun-planning-"));
    try {
      const units = ["daily-academic", "inference", "complete-words"].map((id, i) => ({ id, title: id, section: "reading", pages: [50+i], sourceHash: "source-a", text: `${id} guide` }));
      await writeFile(join(dir, "units.json"), JSON.stringify(units));
      await writeFile(join(dir, "index.json"), JSON.stringify({ chunks: units.map(u => ({ id: `${u.id}-p${u.pages[0]}-1`, unitId: u.id, pages: u.pages, sourceHash: u.sourceHash })) }));
      const search = vi.fn(async () => []);
      const tools = createPlanningTools({ search }, { load: async () => { throw new Error("not needed"); } },
        { unitsPath: pathToFileURL(join(dir, "units.json")), indexPath: pathToFileURL(join(dir, "index.json")) });
      const hits = await tools.search("inference", { taskType: "academic_passage", skill: "inference" });
      expect(hits.map(h => h.unitId)).toEqual(["daily-academic", "inference"]);
      expect(hits[1]?.content).toBe("inference guide");
      const cloze = await tools.search("complete words", { taskType: "complete_words", skill: null });
      expect(cloze.map(h => h.unitId)).toEqual(["complete-words"]);
      expect(search).not.toHaveBeenCalled();
      // A stale index must not manufacture a citation to the current parent.
      await writeFile(join(dir, "index.json"), JSON.stringify({ chunks: [{ id: "inference-p51-1", unitId: "inference", pages: [51], sourceHash: "different-source" }] }));
      expect(await tools.search("inference", { taskType: "academic_passage", skill: "inference" })).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
