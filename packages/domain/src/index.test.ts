import { describe, expect, it } from "vitest";
import {
  examDefinitions,
  interactionStartSchema,
  practiceItemSchema,
  practiceSetRequestSchema,
  snapToScale,
  taskCatalog,
  taskTypeIds,
  tasksForExam,
} from "./index.js";

describe("exam catalog", () => {
  it("assigns every task type to exactly one exam and keeps criteria within that exam", () => {
    for (const id of taskTypeIds) {
      const definition = taskCatalog[id];
      expect(definition.id).toBe(id);
      expect(id.startsWith(`${definition.exam}_`)).toBe(true);
      if (definition.responseMode === "objective") {
        expect(definition.questionKinds.length).toBeGreaterThan(0);
        expect(definition.criteria).toHaveLength(0);
      } else {
        expect(definition.criteria.length).toBeGreaterThan(0);
        expect(definition.criteria.every((criterion) => criterion.startsWith(definition.exam))).toBe(true);
      }
    }
    expect(tasksForExam("ielts").length + tasksForExam("toefl").length).toBe(taskTypeIds.length);
  });

  it("snaps bands to each exam's scale", () => {
    expect(snapToScale(6.3, examDefinitions.ielts.scale)).toBe(6.5);
    expect(snapToScale(9.7, examDefinitions.ielts.scale)).toBe(9);
    expect(snapToScale(0.2, examDefinitions.toefl.scale)).toBe(1);
    expect(snapToScale(4.74, examDefinitions.toefl.scale)).toBe(4.5);
  });
});

describe("practiceSetRequestSchema", () => {
  it("applies Chinese support language and defaults", () => {
    const request = practiceSetRequestSchema.parse({ exam: "ielts", taskTypes: ["ielts_writing_task2"], focus: "education topics" });
    expect(request.supportLanguage).toBe("zh-CN");
    expect(request.minutesAvailable).toBe(30);
    expect(request.targetScore).toBeNull();
  });

  it("rejects task types from another exam and out-of-scale targets", () => {
    expect(
      practiceSetRequestSchema.safeParse({ exam: "toefl", taskTypes: ["ielts_writing_task2"], focus: "x topic" }).success,
    ).toBe(false);
    expect(
      practiceSetRequestSchema.safeParse({ exam: "toefl", taskTypes: ["toefl_writing_email"], focus: "x topic", targetScore: 7 }).success,
    ).toBe(false);
  });
});

describe("practiceItemSchema", () => {
  const base = {
    id: "item-1",
    title: "t",
    instructions: "i",
    glossary: [],
    targetSkills: ["s"],
    evidenceIds: ["e"],
    durationMinutes: 3,
  };

  it("requires choice answers to be one of the choices", () => {
    const result = practiceItemSchema.safeParse({
      ...base,
      taskType: "toefl_reading_daily_life",
      stimulus: "Notice text",
      openTask: null,
      questions: [{ kind: "choice", id: "q1", prompt: "p", choices: ["a", "b"], answer: "c", explanation: "x" }],
    });
    expect(result.success).toBe(false);
  });

  it("requires ordering fragments to match the answer's words", () => {
    const valid = {
      ...base,
      taskType: "toefl_writing_build_sentence",
      stimulus: "",
      openTask: null,
      questions: [
        { kind: "ordering", id: "q1", prompt: "p", fragments: ["the library", "closes", "at nine"], answer: "The library closes at nine.", explanation: "x" },
      ],
    };
    expect(practiceItemSchema.safeParse(valid).success).toBe(true);
    const broken = structuredClone(valid);
    broken.questions[0]!.fragments = ["the library", "opens", "at nine"];
    expect(practiceItemSchema.safeParse(broken).success).toBe(false);
  });

  it("requires open tasks for written tasks and rejects question kinds the task does not use", () => {
    expect(
      practiceItemSchema.safeParse({ ...base, taskType: "ielts_writing_task2", stimulus: "", openTask: null, questions: [] }).success,
    ).toBe(false);
    expect(
      practiceItemSchema.safeParse({
        ...base,
        taskType: "toefl_reading_daily_life",
        stimulus: "s",
        openTask: null,
        questions: [{ kind: "short_answer", id: "q1", prompt: "p", acceptedAnswers: ["a"], explanation: "x" }],
      }).success,
    ).toBe(false);
  });
});

describe("interactionStartSchema", () => {
  it("requires an exam for speaking interviews but not for the language helper", () => {
    expect(interactionStartSchema.safeParse({ mode: "speaking_interview" }).success).toBe(false);
    expect(interactionStartSchema.safeParse({ mode: "language_helper" }).success).toBe(true);
    expect(
      interactionStartSchema.safeParse({ mode: "speaking_interview", exam: "ielts", taskType: "ielts_writing_task2" }).success,
    ).toBe(false);
  });
});
