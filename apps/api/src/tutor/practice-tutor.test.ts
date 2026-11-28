import type { LessonPlan, PracticeTutorAgent } from "@growfun/domain";
import { describe, expect, it, vi } from "vitest";
import { localKnowledgeRetriever } from "../knowledge/local-retriever.js";
import { InMemoryLessonHistoryStore } from "../lesson/in-memory-lesson-history.js";
import { createLessonOrchestrator } from "../lesson/lesson-orchestrator.js";
import { createMemoryLessonAgent } from "../lesson/memory-lesson-agent.js";
import { createMemoryLessonReviewAgent } from "../lesson/lesson-review-agents.js";
import { checkActivityAnswer } from "./answer-checker.js";
import { classifyByRules } from "./intent-rules.js";
import { createMemoryTutorAgent } from "./memory-tutor-agent.js";
import { CONFIRM_SUFFIX, createPracticeTutor } from "./practice-tutor.js";

async function generateLesson(): Promise<LessonPlan> {
  const orchestrator = createLessonOrchestrator({
    retriever: localKnowledgeRetriever,
    generationAgent: createMemoryLessonAgent(),
    reviewAgent: createMemoryLessonReviewAgent(),
    history: new InMemoryLessonHistoryStore(),
    reviewMode: "never",
  });
  return orchestrator.generate({
    learnerId: "tutor-test",
    childAgeBand: "6–8 岁",
    prompt: "水果主题听说练习",
    accent: "en-US",
    minutesAvailable: 10,
    activityCount: 4,
  });
}

function chat(lesson: LessonPlan, activityIndex: number, message: string, history: Array<{ role: "learner" | "tutor"; content: string }> = []) {
  const activity = lesson.activities[activityIndex]!;
  return { lessonId: lesson.id, activityId: activity.id, learnerResponse: activity.choices[0] ?? "", history, message };
}

describe("intent rules", () => {
  it.each([
    ["懂了", "understood"],
    ["明白了，谢谢！", "understood"],
    ["OK got it", "understood"],
    ["下一题", "continue_practice"],
    ["好的，继续", "continue_practice"],
    ["next", "continue_practice"],
    ["退出", "exit_lesson"],
    ["今天不练了", "exit_lesson"],
    ["还是不懂", "question_about_activity"],
    ["没听懂", "question_about_activity"],
  ])("classifies %s as %s", (message, intent) => {
    expect(classifyByRules(message)?.intent).toBe(intent);
  });

  it.each(["继续解释一下", "为什么答案是 apple？", "可以告诉我今天天气怎么样吗，我想出去玩一会儿"])(
    "leaves %s to the agent",
    (message) => {
      expect(classifyByRules(message)).toBeNull();
    },
  );
});

describe("answer checker", () => {
  it("checks closed answers deterministically and leaves speaking open", async () => {
    const lesson = await generateLesson();
    const closed = lesson.activities.find(({ type }) => type !== "guided_speaking")!;
    expect(checkActivityAnswer(lesson.id, closed, ` ${closed.answer.toUpperCase()}! `).correct).toBe(true);
    const wrong = closed.choices.find((choice) => choice !== closed.answer)!;
    expect(checkActivityAnswer(lesson.id, closed, wrong).correct).toBe(false);

    const speaking = lesson.activities.find(({ type }) => type === "guided_speaking");
    if (speaking) expect(checkActivityAnswer(lesson.id, speaking, "I would like a banana, please.").correct).toBeNull();
  });
});

describe("practice tutor dialog policy", () => {
  it("explains an in-scope question and asks whether it is clear", async () => {
    const lesson = await generateLesson();
    const tutor = createPracticeTutor(createMemoryTutorAgent());
    const activity = lesson.activities[0]!;
    const response = await tutor.respond(lesson, chat(lesson, 0, `为什么答案是 ${activity.answer}？`));
    expect(response.intent).toBe("question_about_activity");
    expect(response.nextStep).toBe("confirm_understanding");
    expect(response.reply).toContain(activity.answer);
    expect(response.reply.endsWith(CONFIRM_SUFFIX)).toBe(true);
  });

  it("offers continue or exit once the learner understands", async () => {
    const lesson = await generateLesson();
    const tutor = createPracticeTutor(createMemoryTutorAgent());
    const response = await tutor.respond(lesson, chat(lesson, 0, "懂了"));
    expect(response).toMatchObject({ intent: "understood", nextStep: "offer_continue_or_exit" });
    expect(response.classification.source).toBe("rules");
  });

  it("advances, or ends the lesson on the last activity", async () => {
    const lesson = await generateLesson();
    const tutor = createPracticeTutor(createMemoryTutorAgent());
    expect((await tutor.respond(lesson, chat(lesson, 0, "下一题"))).nextStep).toBe("advance");
    expect((await tutor.respond(lesson, chat(lesson, lesson.activities.length - 1, "下一题"))).nextStep).toBe("end_lesson");
    expect((await tutor.respond(lesson, chat(lesson, 0, "退出"))).nextStep).toBe("end_lesson");
  });

  it("filters off-topic requests without surfacing model text", async () => {
    const lesson = await generateLesson();
    const leakyAgent: PracticeTutorAgent = {
      mode: "openai",
      modelVersion: "test",
      respond: vi.fn(async () => ({ intent: "off_topic" as const, confidence: 0.9, reply: "Here is a joke..." })),
    };
    const tutor = createPracticeTutor(leakyAgent);
    const response = await tutor.respond(lesson, chat(lesson, 0, "给我讲一个笑话吧，越好笑越好"));
    expect(response.intent).toBe("off_topic");
    expect(response.nextStep).toBe("await_question");
    expect(response.reply).not.toContain("joke");
    expect(response.reply).toContain(lesson.activities[0]!.title);
  });

  it("filters off-topic requests with the deterministic agent", async () => {
    const lesson = await generateLesson();
    const tutor = createPracticeTutor(createMemoryTutorAgent());
    for (const message of ["今天天气怎么样？", "帮我写数学作业", "你叫什么名字"]) {
      expect((await tutor.respond(lesson, chat(lesson, 0, message))).intent).toBe("off_topic");
    }
  });

  it("does not call the agent for control utterances and falls back when the agent fails", async () => {
    const lesson = await generateLesson();
    const failingAgent: PracticeTutorAgent = {
      mode: "openai",
      modelVersion: "test",
      respond: vi.fn(async () => {
        throw new Error("network down");
      }),
    };
    const tutor = createPracticeTutor(failingAgent);
    await tutor.respond(lesson, chat(lesson, 0, "懂了"));
    expect(failingAgent.respond).not.toHaveBeenCalled();

    const response = await tutor.respond(lesson, chat(lesson, 0, "这道题的答案为什么是这个？"));
    expect(failingAgent.respond).toHaveBeenCalledOnce();
    expect(response.classification.source).toBe("memory");
    expect(response.nextStep).toBe("confirm_understanding");
  });

  it("caps questions per activity and offers to move on", async () => {
    const lesson = await generateLesson();
    const tutor = createPracticeTutor(createMemoryTutorAgent());
    const history = Array.from({ length: 6 }, () => [
      { role: "learner" as const, content: "答案是什么意思？" },
      { role: "tutor" as const, content: "解释" },
    ]).flat();
    const response = await tutor.respond(lesson, chat(lesson, 0, "答案是什么意思？", history));
    expect(response.nextStep).toBe("offer_continue_or_exit");
    expect(response.questionsRemaining).toBe(0);
  });
});
