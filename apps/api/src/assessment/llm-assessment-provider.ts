import type { ResponseAssessmentProvider } from "@growfun/domain";
import { criterionCatalog, examDefinitions, modelAssessmentSchema, supportLanguageCatalog, taskCatalog } from "@growfun/domain";
import { untrustedInputNotice, type StructuredClient } from "../llm/structured-client.js";

export const ASSESSMENT_PROMPT_VERSION = "response-assessment@2026-11-19";

const system = `You are GrowFun's exam response assessor for IELTS and TOEFL iBT practice.
Estimate a band for EACH listed criterion on the given scale, using the exam owner's public scoring descriptions for official criteria and the given dimension descriptions otherwise.
- Return exactly the listed criterionIds, nothing else. Bands use the scale step.
- evidence: short verbatim quotes from the learner's response that justify the band.
- feedback, improvements, corrections.explanation, summary and nextStep are written in the learner's support language. corrections.original must be verbatim from the response; corrections.suggestion is corrected English.
- If the response is a speech transcript, do not penalise transcription artefacts such as missing punctuation, and never judge pronunciation.
- If the response is off-topic, memorised, or not in English, lower the bands and the confidence and say so.
- Never claim the estimate is an official score.
${untrustedInputNotice}`;

export function createLlmAssessmentProvider(client: StructuredClient): ResponseAssessmentProvider {
  return {
    mode: client.mode,
    modelVersion: client.model,
    async assess(input) {
      const task = taskCatalog[input.taskType];
      return client.call({
        schema: modelAssessmentSchema,
        name: "growfun_response_assessment",
        system,
        data: {
          promptVersion: ASSESSMENT_PROMPT_VERSION,
          exam: examDefinitions[input.exam].name,
          task: { name: task.name, skill: task.skill, wordRange: task.wordRange, responseSeconds: task.responseSeconds },
          scale: input.scale,
          criteria: input.criteria.map((id) => ({ criterionId: id, name: criterionCatalog[id].name, official: criterionCatalog[id].official })),
          supportLanguage: supportLanguageCatalog[input.supportLanguage].englishName,
          stimulus: input.stimulus,
          taskPrompt: input.taskPrompt,
          responseSource: input.responseSource,
          response: input.response,
        },
      });
    },
  };
}
