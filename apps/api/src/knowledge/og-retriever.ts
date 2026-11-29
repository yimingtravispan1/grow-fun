import { readFile } from "node:fs/promises";
import OpenAI from "openai";
import { z } from "zod";
import type { KnowledgeMatch, KnowledgeQuery, KnowledgeRetriever, TaskType } from "@growfun/domain";
import { localDataUrl } from "../local-data.js";

const chunkSchema = z.object({
  id: z.string(), unitId: z.string(), title: z.string(), text: z.string(),
  pages: z.array(z.number().int()), sourceTitle: z.string(), sourceUrl: z.string().url(),
  exam: z.literal("toefl_ibt"), examVersion: z.literal("2026"),
  section: z.enum(["reading", "writing"]), role: z.enum(["guide", "example", "rubric"]),
  sourceHash: z.string(), embedding: z.array(z.number()).optional(),
});
export type OgChunk = z.infer<typeof chunkSchema>;

export function cosine(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) throw new Error("Embedding dimensions mismatch.");
  let dot = 0, left = 0, right = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!; left += a[i]! ** 2; right += b[i]! ** 2;
  }
  return left && right ? dot / Math.sqrt(left * right) : 0;
}

export function rankOg(chunks: OgChunk[], vector: number[], limit = 5) {
  return chunks.map(chunk => ({ chunk, score: cosine(chunk.embedding ?? [], vector) }))
    .sort((a, b) => b.score - a.score)
    .filter((item, i, rows) => rows.findIndex(other => other.chunk.unitId === item.chunk.unitId) === i)
    .slice(0, limit);
}

/** OG teaching units that support each GrowFun task type. */
export const ogUnitsByTask: Partial<Record<TaskType, string[]>> = {
  toefl_reading_complete_words: ["complete-words"],
  toefl_reading_daily_life: ["daily-academic", "reading-strategies"],
  toefl_reading_academic_passage: ["daily-academic", "reading-strategies"],
  toefl_writing_build_sentence: ["build-sentence", "build-sentence-strategies"],
  toefl_writing_email: ["email", "email-rubric"],
  toefl_writing_academic_discussion: ["discussion", "discussion-rubric"],
};

const indexSchema = z.object({ model: z.string(), chunks: z.array(chunkSchema) });

/**
 * ETS Official Guide (TOEFL 2026 reading/writing) retriever.
 * Known task types are an exact metadata lookup and never call the embedding
 * model; only free-text queries use the vector index.
 */
export function createOgRetriever(options: {
  indexPath?: URL;
  embed?: (query: string, model: string) => Promise<number[]>;
} = {}): KnowledgeRetriever {
  const path = options.indexPath ?? localDataUrl("rag/og-text/index.json");
  let client: OpenAI | undefined;

  const toMatch = (chunk: OgChunk, score: number): KnowledgeMatch => ({
    knowledgeId: chunk.id,
    title: chunk.title,
    summary: `[${chunk.role}] PDF p.${chunk.pages.join(",")}`,
    sourceTitle: chunk.sourceTitle,
    sourceUrl: chunk.sourceUrl,
    reviewStatus: "reviewed",
    score: Math.max(0, Math.min(1, score)),
    content: `Source: ${chunk.sourceTitle} (PDF p.${chunk.pages.join(",")})\nRole: ${chunk.role}\n${chunk.text}`,
    keywords: [],
    exam: "toefl",
    taskTypes: (Object.entries(ogUnitsByTask) as [TaskType, string[]][])
      .filter(([, units]) => units.includes(chunk.unitId)).map(([taskType]) => taskType),
  });

  return {
    async search(input: KnowledgeQuery) {
      // This corpus contains only TOEFL 2026 reading/writing. Never label it as IELTS knowledge.
      if (input.exam === "ielts" || /ielts|雅思/i.test(input.query)) return [];
      const limit = Math.min(6, Math.max(1, input.limit ?? 3));
      const index = indexSchema.parse(JSON.parse(await readFile(path, "utf8")));

      const units = [...new Set(input.taskTypes.flatMap((taskType) => ogUnitsByTask[taskType] ?? []))];
      if (units.length > 0) {
        // 1 denotes an exact identifier match, not semantic confidence.
        return units.flatMap((unitId) => {
          const chunk = index.chunks.find((candidate) => candidate.unitId === unitId);
          return chunk ? [toMatch(chunk, 1)] : [];
        }).slice(0, limit);
      }
      if (input.taskTypes.length > 0) return [];

      const vector = options.embed ? await options.embed(input.query, index.model) :
        (await (client ??= new OpenAI({ maxRetries: 0, timeout: 30000 })).embeddings.create({
          model: index.model, input: input.query, encoding_format: "float",
        })).data[0]!.embedding;
      const reading = /阅读|reading/i.test(input.query), writing = /写作|writing|email|邮件|discussion/i.test(input.query);
      const candidates = index.chunks.filter((chunk) => reading === writing || chunk.section === (reading ? "reading" : "writing"));
      return rankOg(candidates, vector, limit).map(({ chunk, score }) => toMatch(chunk, score));
    },
  };
}
