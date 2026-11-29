import type { KnowledgeRetriever, LearnerHistoryStore, LearningContextSource, LearningPlanner, PracticeOrchestrator } from "@growfun/domain";
import {
  assistantTurnRequestSchema,
  criterionCatalog,
  examDefinitions,
  interactionModeCatalog,
  interactionStartSchema,
  knowledgeQuerySchema,
  learnerFeedbackSchema,
  learnerTurnSchema,
  objectiveSubmissionSchema,
  openResponseSubmissionSchema,
  planningRequestSchema,
  practiceSetRequestSchema,
  supportLanguageCatalog,
  supportLanguageSchema,
  taskCatalog,
  toLearnerView,
} from "@growfun/domain";
import cors from "@fastify/cors";
import Fastify from "fastify";
import { z } from "zod";
import { AssistantError, type AssistantService } from "./assistant/assistant-service.js";
import type { AssessmentService } from "./assessment/assessment-service.js";
import { gradeObjective } from "./assessment/objective-grader.js";
import { InteractionError, type InteractionService } from "./interaction/interaction-service.js";
import { learnerBrief } from "./learner/learner-context.js";
import { recordAssessment, recordObjective } from "./learner/record-events.js";
import { type PlanStore, planOffersOfficialCloze, practiceRequestFromPlan } from "./planning/plan-practice.js";
import { officialClozeToPracticeSet, type loadOfficialCloze } from "./practice/official-bank.js";
import type { ItemAttemptStore } from "./practice/attempt-store.js";
import type { PracticeSetStore } from "./practice/practice-store.js";

export type AppDependencies = {
  retriever: KnowledgeRetriever;
  orchestrator: PracticeOrchestrator;
  store: PracticeSetStore;
  /** Latest graded result per item, for the in-practice tutor. */
  attempts: ItemAttemptStore;
  /** Assistant chat turns: router → knowledge answer | planner | item tutor | fixed text. */
  assistant: AssistantService;
  assessment: AssessmentService;
  interactions: InteractionService;
  history: LearnerHistoryStore;
  learnerContext: LearningContextSource;
  planner: LearningPlanner;
  plans: PlanStore;
  loadOfficialCloze: typeof loadOfficialCloze;
  logger?: boolean;
};

const isLoopback = (ip: string) => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip);
const planPracticeSchema = z.object({
  source: z.enum(["generated", "official"]).default("generated"),
  supportLanguage: supportLanguageSchema.default("zh-CN"),
});

type ItemParams = { setId: string; itemId: string };

export function buildApp(deps: AppDependencies) {
  const app = Fastify({ logger: deps.logger ?? true });
  // History is best-effort: a failed write must not fail the learner's request.
  const record = (write: Promise<void>, log: { warn: (value: object, message: string) => void }) =>
    write.catch((error: unknown) => log.warn({ err: error }, "Learner history write failed"));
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
      request.log.warn({ err: error }, "Practice set workflow could not be completed");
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
      const result = gradeObjective(set.id, item, parsed.data);
      deps.attempts.save(set.id, item.id, { kind: "objective", at: new Date().toISOString(), result });
      await record(recordObjective(deps.history, set, item, result), request.log);
      return reply.send(result);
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
      const { status, estimatedBand, summary, nextStep } = assessment;
      deps.attempts.save(set.id, item.id, { kind: "assessment", at: new Date().toISOString(), assessment: { status, estimatedBand, summary, nextStep } });
      await record(recordAssessment(deps.history, set, assessment), request.log);
      return reply.send({ assessment, sampleResponse: item.openTask?.sampleResponse ?? null });
    } catch (error) {
      request.log.warn({ err: error }, "Response could not be assessed");
      return reply.code(422).send({ error: "assessment_failed" });
    }
  });

  app.post("/v1/interactions", async (request, reply) => {
    const parsed = interactionStartSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    try {
      return reply.send(await deps.interactions.start(parsed.data));
    } catch (error) {
      request.log.warn({ err: error }, "Interaction could not be started");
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
      request.log.warn({ err: error }, "Interaction turn failed");
      return reply.code(422).send({ error: "interaction_failed" });
    }
  });

  // One assistant chat turn. Nothing here writes learner history: chat replies are model- or template-authored.
  app.post("/v1/assistant/turns", async (request, reply) => {
    const parsed = assistantTurnRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    try {
      return reply.send(await deps.assistant.turn(parsed.data, request.log));
    } catch (error) {
      if (error instanceof AssistantError) return reply.code(404).send({ error: error.code });
      request.log.warn({ err: error }, "Assistant turn failed");
      return reply.code(422).send({ error: "assistant_turn_failed" });
    }
  });

  app.post("/v1/plans", async (request, reply) => {
    const parsed = planningRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_plan_request", details: parsed.error.flatten() });
    try {
      const plan = await deps.planner.plan(parsed.data);
      deps.plans.save(plan, parsed.data);
      return reply.send({ ...plan, offersOfficialSet: planOffersOfficialCloze(plan) });
    } catch (error) {
      request.log.warn({ err: error }, "Learning planning failed");
      return reply.code(422).send({ error: "planning_failed" });
    }
  });

  app.post<{ Params: { planId: string } }>("/v1/plans/:planId/practice-set", async (request, reply) => {
    const entry = deps.plans.get(request.params.planId);
    if (!entry) return reply.code(404).send({ error: "plan_not_found_or_expired" });
    const parsed = planPracticeSchema.safeParse(request.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    try {
      if (parsed.data.source === "official") {
        // Licensed local material: never serve it beyond this machine.
        if (!isLoopback(request.ip)) return reply.code(403).send({ error: "official_practice_local_only" });
        if (!planOffersOfficialCloze(entry.plan)) return reply.code(409).send({ error: "official_set_not_available_for_plan" });
        const set = officialClozeToPracticeSet(await deps.loadOfficialCloze(), {
          learnerId: entry.request.learnerId, supportLanguage: parsed.data.supportLanguage,
        });
        deps.store.save(set);
        return reply.send(toLearnerView(set));
      }
      return reply.send(toLearnerView(await deps.orchestrator.generate(practiceRequestFromPlan(entry, parsed.data.supportLanguage))));
    } catch (error) {
      const code = error instanceof Error && error.message === "official_bank_unavailable" ? "official_bank_unavailable" : "practice_generation_failed";
      request.log.warn({ err: error }, "Plan could not be turned into a practice set");
      return reply.code(422).send({ error: code, reason: error instanceof Error ? error.message.slice(0, 500) : "unknown" });
    }
  });

  app.get<{ Params: { learnerId: string } }>("/v1/learners/:learnerId", async (request) => {
    const context = await deps.learnerContext.load({ learnerId: request.params.learnerId, courseId: "academic-english" });
    return { brief: learnerBrief(context), history: await deps.history.list(request.params.learnerId, 30) };
  });

  app.post("/v1/feedback", async (request, reply) => {
    const parsed = learnerFeedbackSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", details: parsed.error.flatten() });
    return reply.code(202).send({ accepted: true });
  });

  return app;
}
