import type { KnowledgeRetriever, LearnerHistoryStore, LearningPlanner, LearningContextSource } from "@growfun/domain";
import { createAssessmentService } from "./assessment/assessment-service.js";
import { createLlmAssessmentProvider } from "./assessment/llm-assessment-provider.js";
import { memoryAssessmentProvider } from "./assessment/memory-assessment-provider.js";
import type { AppDependencies } from "./app.js";
import { createAssistantService } from "./assistant/assistant-service.js";
import { createLlmItemTutorAgent, createMemoryItemTutorAgent } from "./assistant/item-tutor.js";
import { createLlmKnowledgeAgent, createMemoryKnowledgeAgent } from "./assistant/knowledge-answerer.js";
import { createLlmTurnClassifier, createMemoryTurnClassifier } from "./assistant/turn-classifier.js";
import { createFileContextSource } from "./context/file-context-source.js";
import { createLlmInteractionAgent, createMemoryInteractionAgent } from "./interaction/interaction-agents.js";
import { createInteractionService } from "./interaction/interaction-service.js";
import { createCompositeRetriever } from "./knowledge/composite-retriever.js";
import { localKnowledgeRetriever } from "./knowledge/local-retriever.js";
import { createOgRetriever } from "./knowledge/og-retriever.js";
import { createOpenAiVectorStoreRetriever } from "./knowledge/openai-vector-retriever.js";
import { FileLearnerHistoryStore, InMemoryLearnerHistoryStore } from "./learner/history-store.js";
import { createLearnerContextSource, learnerBrief } from "./learner/learner-context.js";
import { recordInteraction } from "./learner/record-events.js";
import { createStructuredClient, type LlmTarget } from "./llm/structured-client.js";
import { localDataUrl } from "./local-data.js";
import { createLearningPlanner, createOpenAiPlanningModel, createQwenPlanningModel } from "./planning/learning-planner.js";
import { createPlanningTools } from "./planning/og-planning-tools.js";
import { PlanStore } from "./planning/plan-practice.js";
import { createLlmPracticeAgent, createLlmReviewAgent } from "./practice/llm-practice-agents.js";
import { createMemoryPracticeAgent, createMemoryReviewAgent } from "./practice/memory-practice-agent.js";
import { loadOfficialCloze } from "./practice/official-bank.js";
import { createPracticeOrchestrator, type ReviewMode } from "./practice/practice-orchestrator.js";
import { InMemoryItemAttemptStore } from "./practice/attempt-store.js";
import { InMemoryPracticeSetStore } from "./practice/practice-store.js";

export type PlanningTarget =
  | { provider: "openai"; model: string }
  | { provider: "qwen"; model: string; apiKey: string; baseURL: string };

export type WiringConfig = {
  ragProvider: "memory" | "openai";
  openAiVectorStoreId?: string | undefined;
  /** Use the local ETS Official Guide index under local-data/rag/og-text. */
  officialGuide: boolean;
  /** "file" persists learner history under local-data/learners. */
  learnerHistory: "memory" | "file";
  reviewMode: ReviewMode;
  generation: LlmTarget | null;
  review: LlmTarget | null;
  assessment: LlmTarget | null;
  interaction: LlmTarget | null;
  /** Small model for assistant turn routing; null = deterministic classifier. */
  router: LlmTarget | null;
  /** Knowledge answers and the in-practice item tutor; null = deterministic agents. */
  tutor: LlmTarget | null;
  planning: PlanningTarget | null;
};

/** Composition root: the only place that chooses concrete adapters. */
export function createWiring(config: WiringConfig, overrides: { contextSeed?: LearningContextSource } = {}): AppDependencies {
  const examKnowledge: KnowledgeRetriever =
    config.ragProvider === "openai" ? createOpenAiVectorStoreRetriever(config.openAiVectorStoreId as string) : localKnowledgeRetriever;
  const officialGuide = createOgRetriever();
  const retriever = config.officialGuide
    ? createCompositeRetriever([
        { name: "exam-knowledge", retriever: examKnowledge },
        { name: "official-guide", retriever: officialGuide },
      ])
    : examKnowledge;

  const history: LearnerHistoryStore =
    config.learnerHistory === "file" ? new FileLearnerHistoryStore(localDataUrl("learners/")) : new InMemoryLearnerHistoryStore();
  const learnerContext = createLearnerContextSource(overrides.contextSeed ?? createFileContextSource(), history);

  const store = new InMemoryPracticeSetStore();
  const client = (target: LlmTarget | null) => (target ? createStructuredClient(target) : null);
  const generationClient = client(config.generation);
  const reviewClient = client(config.review);
  const assessmentClient = client(config.assessment);
  const interactionClient = client(config.interaction);
  const routerClient = client(config.router);
  const tutorClient = client(config.tutor);
  const attempts = new InMemoryItemAttemptStore();
  const plans = new PlanStore();

  const planner: LearningPlanner = createLearningPlanner({
    tools: createPlanningTools(officialGuide, learnerContext),
    ...(config.planning?.provider === "qwen"
      ? { provider: "qwen" as const, model: createQwenPlanningModel(config.planning) }
      : config.planning?.provider === "openai"
        ? { provider: "openai" as const, model: createOpenAiPlanningModel(config.planning.model) }
        : {}),
  });

  const dependencies: AppDependencies = {
    retriever,
    store,
    attempts,
    history,
    learnerContext,
    planner,
    plans,
    assistant: createAssistantService({
      classifier: routerClient ? createLlmTurnClassifier(routerClient) : createMemoryTurnClassifier(),
      knowledgeAgent: tutorClient ? createLlmKnowledgeAgent(tutorClient) : createMemoryKnowledgeAgent(),
      tutorAgent: tutorClient ? createLlmItemTutorAgent(tutorClient) : createMemoryItemTutorAgent(),
      retriever,
      // Resolved per call so tests (and future adapters) can swap the planner on the returned dependencies.
      planner: { plan: (request) => dependencies.planner.plan(request) },
      plans,
      store,
      attempts,
      learnerContext,
    }),
    loadOfficialCloze: () => loadOfficialCloze(),
    orchestrator: createPracticeOrchestrator({
      retriever,
      store,
      reviewMode: config.reviewMode,
      generationAgent: generationClient ? createLlmPracticeAgent(generationClient) : createMemoryPracticeAgent(),
      reviewAgent: reviewClient ? createLlmReviewAgent(reviewClient) : createMemoryReviewAgent(),
    }),
    assessment: createAssessmentService(assessmentClient ? createLlmAssessmentProvider(assessmentClient) : memoryAssessmentProvider),
    interactions: createInteractionService(interactionClient ? createLlmInteractionAgent(interactionClient) : createMemoryInteractionAgent(), {
      learnerBrief: async (learnerId) => learnerBrief(await learnerContext.load({ learnerId, courseId: "academic-english" })),
      onCompleted: (session) => recordInteraction(history, session),
    }),
  };
  return dependencies;
}

export const memoryWiringConfig: WiringConfig = {
  ragProvider: "memory",
  officialGuide: false,
  learnerHistory: "memory",
  reviewMode: "auto",
  generation: null,
  review: null,
  assessment: null,
  interaction: null,
  router: null,
  tutor: null,
  planning: null,
};
