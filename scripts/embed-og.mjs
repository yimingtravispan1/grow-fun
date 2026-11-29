import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import OpenAI from "openai";

const dir = new URL("../local-data/rag/og-text/", import.meta.url);
const chunks = JSON.parse(await readFile(new URL("chunks.json", dir), "utf8"));
const model = "text-embedding-3-small";
const client = new OpenAI({ maxRetries: 0, timeout: 45000 });
let saved;
try { saved = JSON.parse(await readFile(new URL("vectors.json", dir), "utf8")); }
catch (error) { if (error.code !== "ENOENT") throw error; saved = { model, entries: {}, tokens: 0 }; }
if (saved.model !== model) throw new Error("Embedding model mismatch; use a separate index.");
const inputText = c => `${c.exam} ${c.examVersion} ${c.section}\n${c.title}\n${c.text}`;
const hash = c => createHash("sha256").update(inputText(c)).digest("hex");
const pending = chunks.filter(c => !saved.entries[hash(c)]);
for (let i = 0; i < pending.length; i += 16) {
  const batch = pending.slice(i, i + 16);
  try {
    const response = await client.embeddings.create({ model, input: batch.map(inputText), encoding_format: "float" });
    if (response.data.length !== batch.length) throw new Error("Embedding response count mismatch.");
    for (const row of response.data) saved.entries[hash(batch[row.index])] = row.embedding;
    saved.tokens += response.usage.total_tokens;
    await writeFile(new URL("vectors.json", dir), JSON.stringify(saved));
    console.log(`Embedded ${Math.min(i + 16, pending.length)}/${pending.length}`);
  } catch (error) {
    console.error(JSON.stringify({ stage: "embedding", status: error.status, code: error.code,
      message: error.status ? "Embedding API rejected request; inspect account permissions or quota." : error.message }));
    process.exit(1);
  }
}
const index = { model, tokens: saved.tokens, builtAt: new Date().toISOString(),
  chunks: chunks.map(c => ({ ...c, embedding: saved.entries[hash(c)] })) };
if (index.chunks.some(c => !c.embedding)) throw new Error("Incomplete embeddings.");
await writeFile(new URL("index.json", dir), JSON.stringify(index));
console.log(JSON.stringify({ indexed: index.chunks.length, model, tokens: saved.tokens }));
