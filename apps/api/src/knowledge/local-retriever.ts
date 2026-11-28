import type { KnowledgeMatch, KnowledgeQuery, KnowledgeRetriever } from "@growfun/domain";
import { examKnowledge } from "./exam-knowledge.js";

function normalize(value: string) {
  return value.toLocaleLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
}

/**
 * Deterministic retriever: exam and task-type metadata dominate, keywords
 * break ties. Exam-specific documents for another exam are never returned.
 */
export const localKnowledgeRetriever: KnowledgeRetriever = {
  async search(input: KnowledgeQuery): Promise<KnowledgeMatch[]> {
    const query = normalize(input.query);
    const limit = Math.min(6, Math.max(1, input.limit ?? 4));

    return examKnowledge
      .filter((document) => input.exam === null || document.exam === "general" || document.exam === input.exam)
      .map((document) => {
        let score = 0.05;
        if (input.exam !== null && document.exam === input.exam) score += 0.2;
        const taskOverlap = document.taskTypes.filter((taskType) => input.taskTypes.includes(taskType)).length;
        score += Math.min(0.45, taskOverlap * 0.3);
        for (const keyword of document.keywords) {
          if (query.includes(normalize(keyword))) score += 0.1;
        }
        return { ...document, score: Math.min(1, Number(score.toFixed(3))) };
      })
      .sort((left, right) => right.score - left.score)
      .slice(0, limit);
  },
};
