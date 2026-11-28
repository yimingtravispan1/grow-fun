import type {
  KnowledgeRetriever,
  PracticeGenerationAgent,
  PracticeOrchestrator,
  PracticeReviewAgent,
  PracticeSet,
  PracticeSetRequest,
} from "@growfun/domain";
import { practiceSetSchema } from "@growfun/domain";
import { messages } from "../i18n/messages.js";
import type { PracticeSetStore } from "./practice-store.js";
import { inspectNovelty, toEvidence, validateDraft } from "./practice-tools.js";

export type ReviewMode = "auto" | "always" | "never";
type WorkflowState = PracticeSet["orchestration"]["events"][number]["state"];

function event(state: WorkflowState, detail: string) {
  return { state, detail: detail.slice(0, 400), at: new Date().toISOString() };
}

function isRepairableModelOutputError(error: unknown) {
  return error instanceof SyntaxError || (error instanceof Error && error.name === "ZodError");
}

/**
 * Deterministic orchestrator (ordinary code, not an LLM):
 * retrieve → generate → validate + novelty → conditional review → at most one
 * targeted revision → publish. Retry limits and publication are owned here.
 */
export function createPracticeOrchestrator(options: {
  retriever: KnowledgeRetriever;
  generationAgent: PracticeGenerationAgent;
  reviewAgent: PracticeReviewAgent;
  store: PracticeSetStore;
  reviewMode: ReviewMode;
}): PracticeOrchestrator {
  return {
    async generate(request: PracticeSetRequest) {
      const text = messages(request.supportLanguage);
      const events: PracticeSet["orchestration"]["events"] = [event("received", text.received)];
      const evidence = await options.retriever.search({
        exam: request.exam,
        taskTypes: request.taskTypes,
        query: request.focus,
        limit: 6,
      });
      if (evidence.length === 0) throw new Error("No exam knowledge was retrieved.");
      events.push(event("retrieved", text.retrieved(evidence.length)));

      const recentSets = options.store.recent(request.learnerId, 10);
      let revisionIssues: string[] = [];
      let reviewerTriggered = false;
      let reviewerRequestedRevision = false;

      for (let attempt = 1; attempt <= 2; attempt += 1) {
        let draft;
        try {
          draft = await options.generationAgent.generate({ request, evidence, recentSets, revisionIssues });
        } catch (error) {
          if (attempt === 1 && isRepairableModelOutputError(error)) {
            revisionIssues = [text.revisingSchema];
            events.push(event("revising", text.revisingSchema));
            continue;
          }
          throw error;
        }
        events.push(event("generated", text.generated(attempt)));

        const validation = validateDraft(draft, request, evidence);
        const novelty = inspectNovelty(draft, recentSets, request);
        const deterministicIssues = [...validation.issues, ...novelty.issues];
        if (deterministicIssues.length > 0) {
          if (attempt === 2) throw new Error(`Practice set failed deterministic validation: ${deterministicIssues.join(" ")}`);
          revisionIssues = deterministicIssues;
          events.push(event("revising", text.revisingDeterministic(deterministicIssues)));
          continue;
        }
        events.push(event("validated", text.validated));

        const autoReviewReasons = [
          ...draft.riskFlags,
          ...validation.warnings,
          ...(evidence[0] && evidence[0].score < 0.3 ? [text.warningWeakRetrieval] : []),
        ];
        const shouldReview = options.reviewMode === "always" || (options.reviewMode === "auto" && autoReviewReasons.length > 0);
        let reviewStatus: PracticeSet["orchestration"]["review"]["status"] = "not_required";
        let reviewReasons = [text.reviewSkipped];

        if (shouldReview) {
          reviewerTriggered = true;
          const review = await options.reviewAgent.review({ request, draft, evidence });
          events.push(event("reviewed", text.reviewed(review.decision)));
          if (review.decision === "revise") {
            reviewerRequestedRevision = true;
            if (attempt === 2) throw new Error(`Practice set review failed: ${review.issues.join(" ")}`);
            revisionIssues = review.issues;
            events.push(event("revising", text.revisingReview(review.issues)));
            continue;
          }
          reviewStatus = reviewerRequestedRevision ? "revised" : "passed";
          reviewReasons = review.strengths.length > 0 ? review.strengths : reviewReasons;
        }

        events.push(event("published", text.published));
        const set = practiceSetSchema.parse({
          id: `set-${crypto.randomUUID()}`,
          version: "1.0.0",
          title: draft.title,
          summary: draft.summary,
          studyObjectives: draft.studyObjectives,
          items: draft.items,
          studyTip: draft.studyTip,
          request,
          evidence: evidence.slice(0, 6).map(toEvidence),
          orchestration: {
            workflowId: `workflow-${crypto.randomUUID()}`,
            status: "published",
            events,
            generation: {
              source: options.generationAgent.mode,
              modelVersion: options.generationAgent.modelVersion,
              attempts: attempt,
            },
            review: {
              status: reviewStatus,
              source: reviewerTriggered ? options.reviewAgent.mode : null,
              modelVersion: reviewerTriggered ? options.reviewAgent.modelVersion : null,
              reasons: reviewReasons.map((reason) => reason.slice(0, 300)),
            },
            novelty: {
              comparedSets: novelty.comparedSets,
              exactDuplicates: novelty.exactDuplicates,
              nearDuplicates: novelty.nearDuplicates,
            },
            validationChecks: [...validation.checks, text.noveltyCheck, text.reviewCheck(shouldReview)],
          },
        });
        options.store.save(set);
        return set;
      }

      throw new Error("Practice generation exhausted the maximum of two attempts.");
    },
  };
}
