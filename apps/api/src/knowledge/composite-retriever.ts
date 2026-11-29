import type { KnowledgeMatch, KnowledgeRetriever } from "@growfun/domain";

/**
 * Queries several knowledge sources and merges by score. A source that fails
 * (for example a missing local OG index) is skipped so the others still answer.
 */
export function createCompositeRetriever(
  sources: Array<{ name: string; retriever: KnowledgeRetriever }>,
  onSourceError: (name: string, error: unknown) => void = () => {},
): KnowledgeRetriever {
  return {
    async search(input) {
      const results = await Promise.all(sources.map(async ({ name, retriever }) => {
        try {
          return await retriever.search(input);
        } catch (error) {
          onSourceError(name, error);
          return [] as KnowledgeMatch[];
        }
      }));
      const seen = new Set<string>();
      return results.flat()
        .sort((left, right) => right.score - left.score)
        .filter(({ knowledgeId }) => !seen.has(knowledgeId) && Boolean(seen.add(knowledgeId)))
        .slice(0, Math.min(6, Math.max(1, input.limit ?? 4)));
    },
  };
}
