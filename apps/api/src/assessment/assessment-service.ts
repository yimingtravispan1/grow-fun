import type {
  CriterionAssessment,
  OpenResponseSubmission,
  PracticeItem,
  PracticeSet,
  ResponseAssessment,
  ResponseAssessmentProvider,
  ScoreScale,
} from "@growfun/domain";
import { criterionCatalog, examDefinitions, responseAssessmentSchema, sentenceTokens, snapToScale, taskCatalog } from "@growfun/domain";
import { messages } from "../i18n/messages.js";

export const RUBRIC_VERSION = "growfun-exam-estimate@2026-11-28";

/** Criteria that judge whether the task was fully answered; capped when a written response is under length. */
const taskFulfilmentCriteria = new Set<string>(["ielts_task_achievement", "ielts_task_response", "toefl_task_fulfillment"]);

/**
 * Highest band a task-fulfilment criterion may receive when a written response
 * is under the required length. Scales from ~55% of the range at half length to
 * ~70% just below the minimum (IELTS 178/250 words -> 5.5). Applied by code so it
 * holds for every assessor, model or heuristic.
 */
export function underLengthCap(words: number, minimum: number, scale: ScoreScale) {
  const ratio = Math.min(1, Math.max(0, words / minimum));
  return snapToScale(scale.min + (scale.max - scale.min) * (0.4 + 0.3 * ratio), scale);
}

export interface AssessmentService {
  assess(set: PracticeSet, item: PracticeItem, submission: OpenResponseSubmission): Promise<ResponseAssessment>;
}

/** Word-level alignment for Listen and Repeat (longest common subsequence). */
export function repeatAccuracy(target: string, response: string) {
  const expected = sentenceTokens(target);
  const actual = sentenceTokens(response);
  const table = Array.from({ length: expected.length + 1 }, () => new Array<number>(actual.length + 1).fill(0));
  for (let i = 1; i <= expected.length; i += 1) {
    for (let j = 1; j <= actual.length; j += 1) {
      table[i]![j] = expected[i - 1] === actual[j - 1] ? table[i - 1]![j - 1]! + 1 : Math.max(table[i - 1]![j]!, table[i]![j - 1]!);
    }
  }
  const matched: boolean[] = new Array(expected.length).fill(false);
  for (let i = expected.length, j = actual.length; i > 0 && j > 0; ) {
    if (expected[i - 1] === actual[j - 1]) {
      matched[i - 1] = true;
      i -= 1;
      j -= 1;
    } else if (table[i - 1]![j]! >= table[i]![j - 1]!) i -= 1;
    else j -= 1;
  }
  const lcs = table[expected.length]![actual.length]!;
  const denominator = Math.max(expected.length, actual.length, 1);
  return { accuracy: lcs / denominator, missing: expected.filter((_, index) => !matched[index]) };
}

/**
 * Deterministic wrapper around a model assessor. The model may only estimate
 * the non-audio, non-deterministic criteria of the task; this service snaps
 * bands to the exam scale, adds not_assessed entries, computes the overall
 * estimate and coverage, and decides retry/review status.
 */
export function createAssessmentService(provider: ResponseAssessmentProvider): AssessmentService {
  return {
    async assess(set, item, submission) {
      const task = taskCatalog[item.taskType];
      const exam = examDefinitions[task.exam];
      const language = set.request.supportLanguage;
      const text = messages(language);
      const words = sentenceTokens(submission.response).length;
      const criteria: CriterionAssessment[] = [];
      let summary = "";
      let nextStep = "";
      let corrections: ResponseAssessment["corrections"] = [];
      let confidence = 1;
      let status: ResponseAssessment["status"] = "estimated";
      let mode: ResponseAssessment["provenance"]["mode"] = provider.mode;
      let modelVersion = provider.modelVersion;

      const audioCriteria = task.criteria.filter((id) => criterionCatalog[id].requiresAudio);
      const deterministicCriteria = task.criteria.filter((id) => criterionCatalog[id].deterministic);
      const modelCriteria = task.criteria.filter((id) => !criterionCatalog[id].requiresAudio && !criterionCatalog[id].deterministic);
      const minimumWords = task.wordRange ? Math.floor(task.wordRange.min / 2) : 5;

      if (words === 0 || (modelCriteria.length > 0 && words < minimumWords)) {
        status = "needs_retry";
        summary = words === 0 ? text.emptyResponse : text.responseTooShort(words, task.wordRange?.min ?? minimumWords * 2);
        nextStep = summary;
        confidence = 0;
        for (const id of [...deterministicCriteria, ...modelCriteria]) {
          criteria.push({ criterionId: id, status: "not_assessed", band: null, evidence: [], feedback: summary, improvements: [] });
        }
      } else {
        for (const id of deterministicCriteria) {
          // toefl_repeat_accuracy is the only deterministic criterion today.
          const target = item.openTask?.sampleResponse ?? item.stimulus;
          const { accuracy, missing } = repeatAccuracy(target, submission.response);
          criteria.push({
            criterionId: id,
            status: "estimated",
            band: snapToScale(exam.scale.min + accuracy * (exam.scale.max - exam.scale.min), exam.scale),
            evidence: [submission.response.slice(0, 300)],
            feedback: text.repeatFeedback(accuracy),
            improvements: missing.length > 0 ? [text.repeatMissing(missing.slice(0, 12))] : [],
          });
          summary = text.repeatFeedback(accuracy);
          nextStep = text.repeatNextStep;
          if (modelCriteria.length === 0) {
            mode = "memory";
            modelVersion = null;
          }
        }

        if (modelCriteria.length > 0) {
          const result = await provider.assess({
            exam: task.exam,
            taskType: task.id,
            criteria: modelCriteria,
            scale: exam.scale,
            instructions: item.instructions,
            stimulus: item.stimulus,
            taskPrompt: item.openTask?.prompt ?? "",
            response: submission.response,
            responseSource: submission.source,
            supportLanguage: language,
          });
          const byId = new Map(result.criteria.map((criterion) => [criterion.criterionId, criterion]));
          const underLength = task.wordRange !== null && words < task.wordRange.min;
          const cap = underLength ? underLengthCap(words, task.wordRange!.min, exam.scale) : null;
          for (const id of modelCriteria) {
            const estimate = byId.get(id);
            if (!estimate) {
              status = "needs_review";
              criteria.push({ criterionId: id, status: "not_assessed", band: null, evidence: [], feedback: "—", improvements: [] });
              continue;
            }
            const band = snapToScale(estimate.band, exam.scale);
            const capped = cap !== null && taskFulfilmentCriteria.has(id) && band > cap;
            criteria.push({
              criterionId: id,
              status: "estimated",
              band: capped ? cap : band,
              evidence: estimate.evidence,
              feedback: capped ? `${text.underLength(words, task.wordRange!.min, cap)} ${estimate.feedback}`.slice(0, 600) : estimate.feedback,
              improvements: estimate.improvements,
            });
          }
          summary = result.summary;
          nextStep = cap !== null ? text.underLength(words, task.wordRange!.min, cap).slice(0, 400) : result.nextStep;
          corrections = result.corrections;
          confidence = result.confidence;
          if (confidence < 0.55) status = "needs_review";
        }
      }

      for (const id of audioCriteria) {
        criteria.push({ criterionId: id, status: "not_assessed", band: null, evidence: [], feedback: text.pronunciationNotAssessed, improvements: [] });
      }

      const estimated = criteria.filter((criterion) => criterion.status === "estimated" && criterion.band !== null);
      const estimatedBand =
        status === "needs_retry" || estimated.length === 0
          ? null
          : snapToScale(estimated.reduce((sum, criterion) => sum + criterion.band!, 0) / estimated.length, exam.scale);
      const official = task.criteria.every((id) => criterionCatalog[id].official);

      return responseAssessmentSchema.parse({
        id: `assessment-${crypto.randomUUID()}`,
        setId: set.id,
        itemId: item.id,
        exam: task.exam,
        taskType: task.id,
        status,
        estimatedBand,
        scale: exam.scale,
        coverage: Number((estimated.length / task.criteria.length).toFixed(2)),
        criteria,
        corrections,
        summary: summary || "—",
        nextStep: nextStep || "—",
        confidence: Math.round(confidence * 100) / 100,
        disclaimer: text.disclaimer(exam.name, official),
        supportLanguage: language,
        provenance: { mode, modelVersion, rubricVersion: RUBRIC_VERSION, createdAt: new Date().toISOString() },
      });
    },
  };
}
