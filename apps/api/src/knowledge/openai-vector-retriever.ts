import { examIdSchema, taskTypeSchema, type KnowledgeMatch, type KnowledgeRetriever } from "@growfun/domain";
import OpenAI from "openai";

/**
 * Optional OpenAI Vector Store retriever. Files should carry attributes:
 * title, summary, sourceTitle, sourceUrl, exam ("ielts" | "toefl" | "general"),
 * taskTypes (comma-separated) and reviewStatus.
 */
export function createOpenAiVectorStoreRetriever(vectorStoreId: string): KnowledgeRetriever {
  const client = new OpenAI();

  return {
    async search(input) {
      const page = await client.vectorStores.search(vectorStoreId, {
        query: [input.query, input.exam ?? "", ...input.taskTypes].filter(Boolean).join("; "),
        max_num_results: Math.min(6, Math.max(1, input.limit ?? 4)),
        rewrite_query: true,
      });

      return page.data
        .map((result): KnowledgeMatch => {
          const attributes = result.attributes ?? {};
          const content = result.content
            .map((part) => (part.type === "text" ? part.text : ""))
            .filter(Boolean)
            .join("\n");
          const exam = examIdSchema.safeParse(attributes.exam);
          const taskTypes = String(attributes.taskTypes ?? "")
            .split(",")
            .map((value) => taskTypeSchema.safeParse(value.trim()))
            .flatMap((parsed) => (parsed.success ? [parsed.data] : []));
          const sourceUrl = typeof attributes.sourceUrl === "string" && URL.canParse(attributes.sourceUrl) ? attributes.sourceUrl : null;

          return {
            knowledgeId: result.file_id,
            title: String(attributes.title ?? result.filename),
            summary: String(attributes.summary ?? content.slice(0, 180)),
            sourceTitle: String(attributes.sourceTitle ?? result.filename),
            sourceUrl,
            reviewStatus: attributes.reviewStatus === "reviewed" ? "reviewed" : "pending_expert_review",
            score: result.score,
            content,
            keywords: [],
            exam: exam.success ? exam.data : "general",
            taskTypes,
          };
        })
        .filter((match) => input.exam === null || match.exam === "general" || match.exam === input.exam);
    },
  };
}
