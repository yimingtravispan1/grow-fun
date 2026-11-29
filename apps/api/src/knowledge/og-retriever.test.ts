import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { cosine, rankOg, createOgRetriever } from "./og-retriever.js";
import type { OgChunk } from "./og-retriever.js";

describe("OG retrieval", () => {
  it("uses cosine similarity and rejects different embedding dimensions", () => {
    expect(cosine([1, 0], [1, 0])).toBe(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(() => cosine([1], [1, 0])).toThrow("dimensions");
  });
  it("deduplicates windows of the same teaching unit", () => {
    const chunks = [
      { id: "a1", unitId: "a", embedding: [1, 0] },
      { id: "a2", unitId: "a", embedding: [0.9, 0.1] },
      { id: "b1", unitId: "b", embedding: [0.7, 0.3] },
    ] as OgChunk[];
    expect(rankOg(chunks, [1, 0], 2).map(x => x.chunk.unitId)).toEqual(["a", "b"]);
  });
  it("does not return TOEFL materials for explicit IELTS requests", async () => {
    const retriever = createOgRetriever({ embed: async () => { throw new Error("Must not call model"); } });
    expect(await retriever.search({ exam: null, taskTypes: [], query: "雅思阅读", limit: 3 })).toEqual([]);
    expect(await retriever.search({ exam: "ielts", taskTypes: [], query: "reading", limit: 3 })).toEqual([]);
  });
  it("looks up known task types by metadata without calling the embedding model", async () => {
    const dir = await mkdtemp(join(tmpdir(), "og-"));
    try {
      const chunk = { unitId: "complete-words", title: "Complete the Words", text: "guide", pages: [52], sourceTitle: "OG",
        sourceUrl: "https://www.ets.org/toefl", exam: "toefl_ibt", examVersion: "2026", section: "reading", role: "guide", sourceHash: "h" };
      const path = join(dir, "index.json");
      await writeFile(path, JSON.stringify({ model: "m", chunks: [{ ...chunk, id: "complete-words-p52-1" }] }));
      const retriever = createOgRetriever({ indexPath: pathToFileURL(path), embed: async () => { throw new Error("Must not call model"); } });
      const hits = await retriever.search({ exam: "toefl", taskTypes: ["toefl_reading_complete_words"], query: "x" });
      expect(hits.map((hit) => [hit.knowledgeId, hit.score, hit.taskTypes])).toEqual([["complete-words-p52-1", 1, ["toefl_reading_complete_words"]]]);
      expect(await retriever.search({ exam: "toefl", taskTypes: ["toefl_listening_conversation"], query: "x" })).toEqual([]);
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});
