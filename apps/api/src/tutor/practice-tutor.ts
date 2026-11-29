import type {
  LessonPlan,
  PracticeTutorAgent,
  TutorAgentResult,
  TutorChatRequest,
  TutorChatResponse,
  TutorIntent,
  TutorNextStep,
} from "@growfun/domain";
import { MAX_TUTOR_QUESTIONS_PER_ACTIVITY, tutorChatResponseSchema } from "@growfun/domain";
import type { FastifyBaseLogger } from "fastify";
import { isAnswerCorrect } from "./answer-checker.js";
import { classifyByRules } from "./intent-rules.js";
import { composeMemoryExplanation, createMemoryTutorAgent } from "./memory-tutor-agent.js";

export const CONFIRM_SUFFIX = "这样解释清楚了吗？还有不明白的地方可以继续问我。";
const MAX_REPLY_LENGTH = 600;

export interface PracticeTutor {
  respond(lesson: LessonPlan, request: TutorChatRequest, log?: FastifyBaseLogger): Promise<TutorChatResponse>;
}

/**
 * Deterministic dialog policy around the tutor agent.
 * Rules classify short control utterances first; the agent is called only for the rest.
 * The program, not the model, decides the next step and owns every non-explanation reply,
 * so an off-topic request can never surface model-generated content.
 */
export function createPracticeTutor(agent: PracticeTutorAgent): PracticeTutor {
  const fallbackAgent = createMemoryTutorAgent();

  return {
    async respond(lesson, request, log) {
      const activityIndex = lesson.activities.findIndex(({ id }) => id === request.activityId);
      const activity = lesson.activities[activityIndex];
      if (!activity) throw new Error("Activity does not belong to lesson.");
      const isLastActivity = activityIndex === lesson.activities.length - 1;
      const answerCorrect = request.learnerResponse ? isAnswerCorrect(activity, request.learnerResponse) : null;
      const questionsAsked = request.history.filter(({ role }) => role === "learner").length;
      const questionsRemaining = Math.max(0, MAX_TUTOR_QUESTIONS_PER_ACTIVITY - questionsAsked - 1);

      const finish = (
        intent: TutorIntent,
        reply: string,
        nextStep: TutorNextStep,
        classification: TutorChatResponse["classification"],
      ) =>
        tutorChatResponseSchema.parse({ intent, reply, nextStep, isLastActivity, questionsRemaining, classification });

      let result: TutorAgentResult;
      let source: TutorChatResponse["classification"]["source"];
      const ruleMatch = classifyByRules(request.message);
      const agentInput = {
        lesson,
        activity,
        learnerResponse: request.learnerResponse,
        answerCorrect,
        history: request.history,
        message: request.message,
      };

      if (ruleMatch && ruleMatch.intent !== "question_about_activity") {
        result = { ...ruleMatch, reply: "" };
        source = "rules";
      } else {
        try {
          result = await agent.respond(agentInput);
          source = agent.mode;
        } catch (error) {
          log?.warn({ error }, "Tutor agent failed; using deterministic fallback");
          result = await fallbackAgent.respond(agentInput);
          source = "memory";
        }
        // A rule-detected "还是不懂" is always a follow-up question, whatever the model said.
        if (ruleMatch) result = { ...result, intent: "question_about_activity" };
      }
      const classification = { source, confidence: result.confidence };

      switch (result.intent) {
        case "continue_practice":
          return isLastActivity
            ? finish(result.intent, "这已经是本节最后一题，本节练习完成啦！", "end_lesson", classification)
            : finish(result.intent, "好的，我们进入下一题！", "advance", classification);
        case "exit_lesson":
          return finish(result.intent, "好的，本节练习先到这里，辛苦啦！", "end_lesson", classification);
        case "understood":
          return finish(
            result.intent,
            isLastActivity
              ? "太好了！这是本节最后一题。要结束本节练习吗？"
              : "太好了！要继续下一题，还是先结束本节练习？",
            "offer_continue_or_exit",
            classification,
          );
        case "off_topic":
          return finish(
            result.intent,
            `这个问题和我们正在做的练习无关，我只能讲解「${activity.title}」这道题哦。可以问我这道题的答案、单词或句子；没有问题的话，可以继续下一题或结束本节练习。`,
            "await_question",
            classification,
          );
        case "question_about_activity": {
          if (questionsAsked >= MAX_TUTOR_QUESTIONS_PER_ACTIVITY) {
            return finish(
              result.intent,
              "这道题我们已经讨论很多次啦，可以先请家长帮忙再听一遍。要继续下一题，还是先结束本节练习？",
              "offer_continue_or_exit",
              classification,
            );
          }
          const draft = result.reply.trim();
          const explanation =
            draft.length > 0 && draft.length <= MAX_REPLY_LENGTH
              ? draft
              : composeMemoryExplanation(activity, request.message, request.learnerResponse, answerCorrect).slice(0, MAX_REPLY_LENGTH);
          return finish(result.intent, `${explanation}\n\n${CONFIRM_SUFFIX}`, "confirm_understanding", classification);
        }
      }
    },
  };
}
