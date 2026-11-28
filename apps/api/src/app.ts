import type { KnowledgeRetriever, PracticeOrchestrator } from "@growfun/domain";
import {
  criterionCatalog,
  examDefinitions,
  interactionModeCatalog,
  interactionStartSchema,
  knowledgeQuerySchema,
  learnerFeedbackSchema,
  learnerTurnSchema,
  objectiveSubmissionSchema,
  openResponseSubmissionSchema,
  practiceSetRequestSchema,
  supportLanguageCatalog,
  taskCatalog,
  toLearnerView,
} from "@growfun/domain";
import cors from "@fastify/cors";
import Fastify from "fastify";
import type { AssessmentService } from "./assessment/assessment-service.js";
import { gradeObjective } from "./assessment/objective-grader.js";
import { InteractionError, type InteractionService } from "./interaction/interaction-service.js";
import type { PracticeSetStore } from "./practice/practice-store.js";

export type AppDependencies = {
  retriever: KnowledgeRetriever;
  orchestrator: PracticeOrchestrator;
  store: PracticeSetStore;
  assessment: AssessmentService;
  interactions: InteractionService;
  logger?: boolean;
};

type ItemParams = { setId: string; itemId: string };

export function buildApp(deps: AppDependencies) {
  const app = Fastify({ logger: deps.logger ?? true });
  app.register(cors, {
    origin: (origin, callback) => {
      const allowed = !origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      callback(allowed ? null : new Error("Origin is not allowed"), allowed);
    },
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.get("/v1/catalog", async () => ({
    exams: examDefinitions,
    tasks: taskCatalog,
    criteria: criterionCatalog,
    supportLanguages: supportLanguageCatalog,
    interactionModes: interactionModeCatalog,
  }));

  app.post("/v1/knowledge/search", async (request, reply) => {
    const parsed = knowledgeQuerySchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    const matches = await deps.retriever.search(parsed.data);
    return reply.send({ matches: matches.map(({ content: _content, keywords: _keywords, ...match }) => match) });
  });

  app.post("/v1/practice-sets", async (request, reply) => {
    const parsed = practiceSetRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    try {
      return reply.send(toLearnerView(await deps.orchestrator.generate(parsed.data)));
    } catch (error) {
      request.log.warn({ error }, "Practice set workflow could not be completed");
      return reply.code(422).send({ error: "practice_generation_failed", reason: error instanceof Error ? error.message : "unknown" });
    }
  });

  app.post<{ Params: ItemParams }>("/v1/practice-sets/:setId/items/:itemId/objective", async (request, reply) => {
    const set = deps.store.get(request.params.setId);
    const item = set?.items.find(({ id }) => id === request.params.itemId);
    if (!set || !item) return reply.code(404).send({ error: "item_not_found" });
    if (taskCatalog[item.taskType].responseMode !== "objective") return reply.code(409).send({ error: "not_an_objective_item" });
    const parsed = objectiveSubmissionSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    try {
      return reply.send(gradeObjective(set.id, item, parsed.data));
    } catch {
      return reply.code(400).send({ error: "invalid_submission" });
    }
  });

  app.post<{ Params: ItemParams }>("/v1/practice-sets/:setId/items/:itemId/response", async (request, reply) => {
    const set = deps.store.get(request.params.setId);
    const item = set?.items.find(({ id }) => id === request.params.itemId);
    if (!set || !item) return reply.code(404).send({ error: "item_not_found" });
    if (taskCatalog[item.taskType].responseMode === "objective") return reply.code(409).send({ error: "not_an_open_item" });
    const parsed = openResponseSubmissionSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    try {
      const assessment = await deps.assessment.assess(set, item, parsed.data);
      return reply.send({ assessment, sampleResponse: item.openTask?.sampleResponse ?? null });
    } catch (error) {
      request.log.warn({ error }, "Response could not be assessed");
      return reply.code(422).send({ error: "assessment_failed" });
    }
  });

  app.post("/v1/interactions", async (request, reply) => {
    const parsed = interactionStartSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    try {
      return reply.send(await deps.interactions.start(parsed.data));
    } catch (error) {
      request.log.warn({ error }, "Interaction could not be started");
      return reply.code(422).send({ error: "interaction_failed" });
    }
  });

  app.post<{ Params: { sessionId: string } }>("/v1/interactions/:sessionId/turns", async (request, reply) => {
    const parsed = learnerTurnSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    try {
      return reply.send(await deps.interactions.turn(request.params.sessionId, parsed.data));
    } catch (error) {
      if (error instanceof InteractionError) {
        return reply.code(error.code === "session_not_found" ? 404 : 409).send({ error: error.code });
      }
      request.log.warn({ error }, "Interaction turn failed");
      return reply.code(422).send({ error: "interaction_failed" });
    }
  });

  app.post("/v1/feedback", async (request, reply) => {
    const parsed = learnerFeedbackSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    return reply.code(202).send({ accepted: true });
  });

  return app;
}
