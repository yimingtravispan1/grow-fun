import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Licensed or private local material (OG index, question bank, learner history)
 * lives in one git-ignored directory. Override with LOCAL_DATA_DIR.
 *
 *   local-data/sources/        original PDFs
 *   local-data/rag/og-text/    extracted OG units, chunks and embeddings
 *   local-data/question-bank/  official question sets (answer keys stay server-side)
 *   local-data/learners/       per-learner event history
 */
const root = process.env.LOCAL_DATA_DIR
  ? pathToFileURL(`${resolve(process.env.LOCAL_DATA_DIR)}/`)
  : new URL("../../../local-data/", import.meta.url);

export function localDataUrl(relativePath: string) {
  return new URL(relativePath, root);
}
