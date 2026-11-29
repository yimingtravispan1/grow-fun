import { readFile, writeFile } from "node:fs/promises";
import OpenAI from "openai";
import { cosine } from "../apps/api/src/knowledge/og-retriever.js";

const cases = [
  { query: "托福阅读如何判断作者没有明说但能从原文推出的结论？", expected: ["inference"] },
  { query: "TOEFL reading inference questions implied meaning strategies", expected: ["inference"] },
  { query: "托福阅读 NOT EXCEPT 题如何排除干扰项？", expected: ["factual"] },
  { query: "阅读题问作者为什么提到一个例子，该怎样分析？", expected: ["purpose"] },
  { query: "How do I decide where to insert a sentence in a reading passage?", expected: ["insert-text"] },
  { query: "托福阅读代词 refer to 指代题怎么解？", expected: ["reference"] },
  { query: "托福阅读根据上下文确定单词含义的策略", expected: ["vocabulary"] },
  { query: "托福2026 Build a Sentence 句子重组题要求和技巧", expected: ["build-sentence", "build-sentence-strategies"] },
  { query: "Write an Email TOEFL scoring guide elaboration politeness grammar", expected: ["email-rubric"] },
  { query: "托福写邮件需要完成什么任务？", expected: ["email"] },
  { query: "Academic Discussion scoring guide relevance elaboration", expected: ["discussion-rubric"] },
  { query: "托福学术讨论写作如何回应教授和同学的观点？", expected: ["discussion", "discussion-samples"] },
];
async function main() {
const dir = new URL("../local-data/rag/og-text/", import.meta.url);
const index = JSON.parse(await readFile(new URL("index.json", dir), "utf8"));
const client = new OpenAI({ maxRetries: 0, timeout: 45000 });
const response = await client.embeddings.create({ model: index.model, input: cases.map(c => c.query), encoding_format: "float" });
const tokenize = (s: string) => new Set(s.toLowerCase().match(/[a-z]+|[\u4e00-\u9fff]/g) ?? []);
const results = cases.map((test, i) => {
  const queryWords = tokenize(test.query);
  // Deduplicate by teaching unit to avoid five windows of the same unit occupying all five positions.
  const unique = (rows: any[]) => rows.filter((row, j) => rows.findIndex(x => x.unitId === row.unitId) === j).slice(0, 5);
  const semantic = unique(index.chunks.map((c: any) => ({ id: c.id, unitId: c.unitId, pages: c.pages,
    score: cosine(c.embedding, response.data[i]!.embedding) })).sort((a: any, b: any) => b.score - a.score));
  const keyword = unique(index.chunks.map((c: any) => {
    const words = tokenize(`${c.title} ${c.text}`);
    return { unitId: c.unitId, score: [...queryWords].filter(w => words.has(w)).length };
  }).sort((a: any, b: any) => b.score - a.score));
  const rank = semantic.findIndex((x: any) => test.expected.includes(x.unitId));
  return { ...test, top5: semantic, hit5: rank >= 0, reciprocalRank: rank < 0 ? 0 : 1 / (rank + 1),
    keywordHit5: keyword.some((x: any) => test.expected.includes(x.unitId)) };
});
const report = { dataset: "12 development smoke cases, not independent held-out teacher evaluation", model: index.model,
  chunks: index.chunks.length, hit5: results.filter(x => x.hit5).length / results.length,
  mrr5: results.reduce((n, x) => n + x.reciprocalRank, 0) / results.length,
  keywordHit5: results.filter(x => x.keywordHit5).length / results.length,
  limitations: ["No calibrated similarity threshold or unsupported-topic abstention evaluation", "Does not measure generated answer correctness"], results };
await writeFile(new URL("retrieval-eval.json", dir), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ hit5: report.hit5, mrr5: report.mrr5, keywordHit5: report.keywordHit5, failures: results.filter(x => !x.hit5).map(x => x.query) }));
}
main().catch(error => { console.error({ stage: "retrieval-eval", status: error.status, code: error.code, message: error.status ? "Embedding API request failed" : error.message }); process.exitCode = 1; });
