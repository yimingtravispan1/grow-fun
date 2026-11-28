import type { PracticeGenerationAgent, PracticeReviewAgent } from "@growfun/domain";
import {
  examDefinitions,
  practiceDraftSchema,
  practiceReviewResultSchema,
  supportLanguageCatalog,
  taskCatalog,
} from "@growfun/domain";
import { untrustedInputNotice, type StructuredClient } from "../llm/structured-client.js";

export const GENERATION_PROMPT_VERSION = "practice-generation@2026-11-19";
export const REVIEW_PROMPT_VERSION = "practice-review@2026-11-19";

const generationSystem = `You are GrowFun's exam-practice generation agent for IELTS and TOEFL iBT (2026 format) candidates.
Create ORIGINAL practice items in the exact format of each requested task type (see taskSpecs). Never copy or claim to reproduce official test items.
Rules:
- Create exactly one item per requested task type, in the given order, with ids "item-1", "item-2", ...
- English is the target language for stimuli, questions, choices, answers and sample responses.
- Write instructions, explanations and glossary explanations in the learner's support language (supportLanguage).
- Use only the question kinds listed for each task. Choice answers must be copied verbatim from the choices. Ordering fragments must contain exactly the words of the answer sentence, listed in the correct order.
- Objective tasks: questions non-empty and openTask null. Written/spoken tasks: questions empty and openTask filled with a prompt, a realistic sample response and useful language.
- Listening tasks: the stimulus is the transcript that will be played with text-to-speech; make it natural spoken English.
- Pitch difficulty at the learner's target score when given. Ground the approach in approvedEvidence and cite only its knowledgeIds.
- Avoid repeating topics, passages or questions from recentSets. Address every revisionIssue.
- Fit the total durationMinutes within maximumMinutes. Put any uncertainty in riskFlags.
${untrustedInputNotice}`;

const reviewSystem = `You are GrowFun's exam-practice review agent. You do not rewrite content. Check that each item matches its official task format, that answers are unambiguous and correct, that difficulty fits the target score, that explanations in the support language are accurate, that evidence is applied correctly and that nothing is copied from official tests. Return "revise" with concrete, actionable issues only for substantive problems; otherwise "pass". Do not request changes for style preferences.
${untrustedInputNotice}`;

function taskSpecs(taskTypes: string[]) {
  return taskTypes.map((id) => {
    const task = taskCatalog[id as keyof typeof taskCatalog];
    return {
      taskType: task.id,
      name: task.name,
      skill: task.skill,
      responseMode: task.responseMode,
      stimulusMode: task.stimulusMode,
      questionKinds: task.questionKinds,
      wordRange: task.wordRange,
      responseSeconds: task.responseSeconds,
      defaultMinutes: task.defaultMinutes,
    };
  });
}

export function createLlmPracticeAgent(client: StructuredClient): PracticeGenerationAgent {
  return {
    mode: client.mode,
    modelVersion: client.model,
    async generate({ request, evidence, recentSets, revisionIssues }) {
      return client.call({
        schema: practiceDraftSchema,
        name: "growfun_practice_draft",
        system: generationSystem,
        data: {
          promptVersion: GENERATION_PROMPT_VERSION,
          exam: examDefinitions[request.exam].name,
          scale: examDefinitions[request.exam].scale,
          focus: request.focus,
          targetScore: request.targetScore,
          supportLanguage: supportLanguageCatalog[request.supportLanguage].englishName,
          accent: request.accent,
          maximumMinutes: request.minutesAvailable,
          taskSpecs: taskSpecs(request.taskTypes),
          approvedEvidence: evidence.map(({ knowledgeId, title, summary, content }) => ({ knowledgeId, title, summary, content })),
          recentSets: recentSets.map((set) => ({
            title: set.title,
            items: set.items.map(({ taskType, title, stimulus }) => ({ taskType, title, stimulus: stimulus.slice(0, 300) })),
          })),
          revisionIssues,
        },
      });
    },
  };
}

export function createLlmReviewAgent(client: StructuredClient): PracticeReviewAgent {
  return {
    mode: client.mode,
    modelVersion: client.model,
    async review({ request, draft, evidence }) {
      return client.call({
        schema: practiceReviewResultSchema,
        name: "growfun_practice_review",
        system: reviewSystem,
        data: {
          promptVersion: REVIEW_PROMPT_VERSION,
          exam: examDefinitions[request.exam].name,
          targetScore: request.targetScore,
          supportLanguage: supportLanguageCatalog[request.supportLanguage].englishName,
          taskSpecs: taskSpecs(request.taskTypes),
          draft,
          evidence: evidence.map(({ knowledgeId, title, summary }) => ({ knowledgeId, title, summary })),
        },
      });
    },
  };
}
