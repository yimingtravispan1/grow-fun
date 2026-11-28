import { createAssessmentService } from "./assessment/assessment-service.js";
import { createLlmAssessmentProvider } from "./assessment/llm-assessment-provider.js";
import { memoryAssessmentProvider } from "./assessment/memory-assessment-provider.js";
import type { AppDependencies } from "./app.js";
import { createLlmInteractionAgent, createMemoryInteractionAgent } from "./interaction/interaction-agents.js";
import { createInteractionService } from "./interaction/interaction-service.js";
import { localKnowledgeRetriever } from "./knowledge/local-retriever.js";
import { createOpenAiVectorStoreRetriever } from "./knowledge/openai-vector-retriever.js";
import { createStructuredClient, type LlmTarget } from "./llm/structured-client.js";
import { createLlmPracticeAgent, createLlmReviewAgent } from "./practice/llm-practice-agents.js";
import { createMemoryPracticeAgent, createMemoryReviewAgent } from "./practice/memory-practice-agent.js";
import { createPracticeOrchestrator, type ReviewMode } from "./practice/practice-orchestrator.js";
import { InMemoryPracticeSetStore } from "./practice/practice-store.js";

export type WiringConfig = {
  ragProvider: "memory" | "openai";
  openAiVectorStoreId?: string | undefined;
  reviewMode: ReviewMode;
  generation: LlmTarget | null;
  review: LlmTarget | null;
  assessment: LlmTarget | null;
  interaction: LlmTarget | null;
};

/** Composition root: the only place that chooses concrete adapters. */
export function createWiring(config: WiringConfig): AppDependencies {
  const retriever =
    config.ragProvider === "openai" ? createOpenAiVectorStoreRetriever(config.openAiVectorStoreId as string) : localKnowledgeRetriever;
  const store = new InMemoryPracticeSetStore();
  const client = (target: LlmTarget | null) => (target ? createStructuredClient(target) : null);

  const generationClient = client(config.generation);
  const reviewClient = client(config.review);
  const assessmentClient = client(config.assessment);
  const interactionClient = client(config.interaction);

  return {
    retriever,
    store,
    orchestrator: createPracticeOrchestrator({
      retriever,
      store,
      reviewMode: config.reviewMode,
      generationAgent: generationClient ? createLlmPracticeAgent(generationClient) : createMemoryPracticeAgent(),
      reviewAgent: reviewClient ? createLlmReviewAgent(reviewClient) : createMemoryReviewAgent(),
    }),
    assessment: createAssessmentService(assessmentClient ? createLlmAssessmentProvider(assessmentClient) : memoryAssessmentProvider),
    interactions: createInteractionService(interactionClient ? createLlmInteractionAgent(interactionClient) : createMemoryInteractionAgent()),
  };
}

export const memoryWiringConfig: WiringConfig = {
  ragProvider: "memory",
  reviewMode: "auto",
  generation: null,
  review: null,
  assessment: null,
  interaction: null,
};
