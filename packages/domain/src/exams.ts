import { z } from "zod";

/**
 * Exam catalog. This is the single place that knows which exams, task types and
 * scoring criteria exist. Adding a new exam or task type means adding catalog
 * entries here; the orchestrator, validators and clients read from the catalog.
 *
 * TOEFL entries describe the TOEFL iBT format introduced on 2026-01-21
 * (1–6 score scale). Task names come from ETS announcements; item counts and
 * timings are intentionally not encoded here until verified against ETS.
 */

export const examIds = ["ielts", "toefl"] as const;
export const examIdSchema = z.enum(examIds);
export type ExamId = z.infer<typeof examIdSchema>;

export const skillSchema = z.enum(["reading", "listening", "writing", "speaking"]);
export type Skill = z.infer<typeof skillSchema>;

export const accentSchema = z.enum(["en-US", "en-GB", "en-AU", "en-CA"]);
export type Accent = z.infer<typeof accentSchema>;

export type ScoreScale = { min: number; max: number; step: number; label: string };

export const examDefinitions: Record<ExamId, { name: string; nameZh: string; scale: ScoreScale }> = {
  ielts: { name: "IELTS", nameZh: "雅思", scale: { min: 0, max: 9, step: 0.5, label: "Band 0–9" } },
  toefl: { name: "TOEFL iBT", nameZh: "托福", scale: { min: 1, max: 6, step: 0.5, label: "Score 1–6" } },
};

export const criterionIds = [
  "ielts_task_achievement",
  "ielts_task_response",
  "ielts_coherence_cohesion",
  "ielts_lexical_resource",
  "ielts_grammatical_range_accuracy",
  "ielts_fluency_coherence",
  "ielts_pronunciation",
  "toefl_task_fulfillment",
  "toefl_organization_development",
  "toefl_language_use",
  "toefl_delivery",
  "toefl_repeat_accuracy",
] as const;
export const criterionIdSchema = z.enum(criterionIds);
export type CriterionId = z.infer<typeof criterionIdSchema>;

export type CriterionDefinition = {
  id: CriterionId;
  exam: ExamId;
  name: string;
  nameZh: string;
  /** Criteria that need acoustic analysis are reported as not_assessed until a calibrated provider exists. */
  requiresAudio: boolean;
  /** Criteria computed by program code rather than a model. */
  deterministic: boolean;
  /** Official criteria come from the exam owner's public descriptors; others are GrowFun estimation dimensions. */
  official: boolean;
};

export const criterionCatalog: Record<CriterionId, CriterionDefinition> = {
  ielts_task_achievement: { id: "ielts_task_achievement", exam: "ielts", name: "Task Achievement", nameZh: "任务完成", requiresAudio: false, deterministic: false, official: true },
  ielts_task_response: { id: "ielts_task_response", exam: "ielts", name: "Task Response", nameZh: "任务回应", requiresAudio: false, deterministic: false, official: true },
  ielts_coherence_cohesion: { id: "ielts_coherence_cohesion", exam: "ielts", name: "Coherence and Cohesion", nameZh: "连贯与衔接", requiresAudio: false, deterministic: false, official: true },
  ielts_lexical_resource: { id: "ielts_lexical_resource", exam: "ielts", name: "Lexical Resource", nameZh: "词汇资源", requiresAudio: false, deterministic: false, official: true },
  ielts_grammatical_range_accuracy: { id: "ielts_grammatical_range_accuracy", exam: "ielts", name: "Grammatical Range and Accuracy", nameZh: "语法多样性与准确性", requiresAudio: false, deterministic: false, official: true },
  ielts_fluency_coherence: { id: "ielts_fluency_coherence", exam: "ielts", name: "Fluency and Coherence", nameZh: "流利度与连贯性", requiresAudio: false, deterministic: false, official: true },
  ielts_pronunciation: { id: "ielts_pronunciation", exam: "ielts", name: "Pronunciation", nameZh: "发音", requiresAudio: true, deterministic: false, official: true },
  toefl_task_fulfillment: { id: "toefl_task_fulfillment", exam: "toefl", name: "Task fulfillment", nameZh: "任务完成度", requiresAudio: false, deterministic: false, official: false },
  toefl_organization_development: { id: "toefl_organization_development", exam: "toefl", name: "Organization and development", nameZh: "组织与展开", requiresAudio: false, deterministic: false, official: false },
  toefl_language_use: { id: "toefl_language_use", exam: "toefl", name: "Language use", nameZh: "语言运用", requiresAudio: false, deterministic: false, official: false },
  toefl_delivery: { id: "toefl_delivery", exam: "toefl", name: "Delivery", nameZh: "表达（语音语调）", requiresAudio: true, deterministic: false, official: false },
  toefl_repeat_accuracy: { id: "toefl_repeat_accuracy", exam: "toefl", name: "Repetition accuracy", nameZh: "复述准确度", requiresAudio: false, deterministic: true, official: false },
};

export const questionKindSchema = z.enum(["choice", "short_answer", "ordering"]);
export type QuestionKind = z.infer<typeof questionKindSchema>;

export const taskTypeIds = [
  "ielts_reading_passage",
  "ielts_listening_section",
  "ielts_writing_task1",
  "ielts_writing_task2",
  "ielts_speaking_part1",
  "ielts_speaking_part2",
  "ielts_speaking_part3",
  "toefl_reading_complete_words",
  "toefl_reading_daily_life",
  "toefl_reading_academic_passage",
  "toefl_listening_choose_response",
  "toefl_listening_conversation",
  "toefl_listening_announcement",
  "toefl_listening_academic_talk",
  "toefl_writing_build_sentence",
  "toefl_writing_email",
  "toefl_writing_academic_discussion",
  "toefl_speaking_listen_repeat",
  "toefl_speaking_interview",
] as const;
export const taskTypeSchema = z.enum(taskTypeIds);
export type TaskType = z.infer<typeof taskTypeSchema>;

export type TaskDefinition = {
  id: TaskType;
  exam: ExamId;
  skill: Skill;
  name: string;
  nameZh: string;
  /** objective = graded by program code; written/spoken = assessed against criteria. */
  responseMode: "objective" | "written" | "spoken";
  stimulusMode: "read" | "listen" | "none";
  questionKinds: QuestionKind[];
  criteria: CriterionId[];
  wordRange: { min: number; max: number } | null;
  responseSeconds: number | null;
  defaultMinutes: number;
};

function task(definition: TaskDefinition): TaskDefinition {
  return definition;
}

const ieltsWriting2: CriterionId[] = [
  "ielts_task_response",
  "ielts_coherence_cohesion",
  "ielts_lexical_resource",
  "ielts_grammatical_range_accuracy",
];
const ieltsSpeaking: CriterionId[] = [
  "ielts_fluency_coherence",
  "ielts_lexical_resource",
  "ielts_grammatical_range_accuracy",
  "ielts_pronunciation",
];
const toeflWriting: CriterionId[] = ["toefl_task_fulfillment", "toefl_organization_development", "toefl_language_use"];

export const taskCatalog: Record<TaskType, TaskDefinition> = {
  ielts_reading_passage: task({ id: "ielts_reading_passage", exam: "ielts", skill: "reading", name: "Reading passage", nameZh: "阅读文章", responseMode: "objective", stimulusMode: "read", questionKinds: ["choice", "short_answer"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 15 }),
  ielts_listening_section: task({ id: "ielts_listening_section", exam: "ielts", skill: "listening", name: "Listening section", nameZh: "听力 Section", responseMode: "objective", stimulusMode: "listen", questionKinds: ["choice", "short_answer"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 10 }),
  ielts_writing_task1: task({ id: "ielts_writing_task1", exam: "ielts", skill: "writing", name: "Writing Task 1 (Academic)", nameZh: "小作文（学术类）", responseMode: "written", stimulusMode: "read", questionKinds: [], criteria: ["ielts_task_achievement", "ielts_coherence_cohesion", "ielts_lexical_resource", "ielts_grammatical_range_accuracy"], wordRange: { min: 150, max: 220 }, responseSeconds: null, defaultMinutes: 20 }),
  ielts_writing_task2: task({ id: "ielts_writing_task2", exam: "ielts", skill: "writing", name: "Writing Task 2", nameZh: "大作文", responseMode: "written", stimulusMode: "none", questionKinds: [], criteria: ieltsWriting2, wordRange: { min: 250, max: 350 }, responseSeconds: null, defaultMinutes: 40 }),
  ielts_speaking_part1: task({ id: "ielts_speaking_part1", exam: "ielts", skill: "speaking", name: "Speaking Part 1", nameZh: "口语 Part 1", responseMode: "spoken", stimulusMode: "listen", questionKinds: [], criteria: ieltsSpeaking, wordRange: null, responseSeconds: 30, defaultMinutes: 5 }),
  ielts_speaking_part2: task({ id: "ielts_speaking_part2", exam: "ielts", skill: "speaking", name: "Speaking Part 2 (cue card)", nameZh: "口语 Part 2（话题卡）", responseMode: "spoken", stimulusMode: "read", questionKinds: [], criteria: ieltsSpeaking, wordRange: null, responseSeconds: 120, defaultMinutes: 4 }),
  ielts_speaking_part3: task({ id: "ielts_speaking_part3", exam: "ielts", skill: "speaking", name: "Speaking Part 3", nameZh: "口语 Part 3", responseMode: "spoken", stimulusMode: "listen", questionKinds: [], criteria: ieltsSpeaking, wordRange: null, responseSeconds: 60, defaultMinutes: 5 }),
  toefl_reading_complete_words: task({ id: "toefl_reading_complete_words", exam: "toefl", skill: "reading", name: "Complete the Words", nameZh: "补全单词", responseMode: "objective", stimulusMode: "read", questionKinds: ["short_answer"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 3 }),
  toefl_reading_daily_life: task({ id: "toefl_reading_daily_life", exam: "toefl", skill: "reading", name: "Read in Daily Life", nameZh: "日常阅读", responseMode: "objective", stimulusMode: "read", questionKinds: ["choice"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 3 }),
  toefl_reading_academic_passage: task({ id: "toefl_reading_academic_passage", exam: "toefl", skill: "reading", name: "Read an Academic Passage", nameZh: "学术阅读", responseMode: "objective", stimulusMode: "read", questionKinds: ["choice"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 6 }),
  toefl_listening_choose_response: task({ id: "toefl_listening_choose_response", exam: "toefl", skill: "listening", name: "Listen and Choose a Response", nameZh: "听后选择回应", responseMode: "objective", stimulusMode: "listen", questionKinds: ["choice"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 2 }),
  toefl_listening_conversation: task({ id: "toefl_listening_conversation", exam: "toefl", skill: "listening", name: "Listen to a Conversation", nameZh: "对话听力", responseMode: "objective", stimulusMode: "listen", questionKinds: ["choice"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 4 }),
  toefl_listening_announcement: task({ id: "toefl_listening_announcement", exam: "toefl", skill: "listening", name: "Listen to an Announcement", nameZh: "通知听力", responseMode: "objective", stimulusMode: "listen", questionKinds: ["choice"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 3 }),
  toefl_listening_academic_talk: task({ id: "toefl_listening_academic_talk", exam: "toefl", skill: "listening", name: "Listen to an Academic Talk", nameZh: "学术讲座听力", responseMode: "objective", stimulusMode: "listen", questionKinds: ["choice"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 5 }),
  toefl_writing_build_sentence: task({ id: "toefl_writing_build_sentence", exam: "toefl", skill: "writing", name: "Build a Sentence", nameZh: "连词成句", responseMode: "objective", stimulusMode: "none", questionKinds: ["ordering"], criteria: [], wordRange: null, responseSeconds: null, defaultMinutes: 4 }),
  toefl_writing_email: task({ id: "toefl_writing_email", exam: "toefl", skill: "writing", name: "Write an Email", nameZh: "写邮件", responseMode: "written", stimulusMode: "read", questionKinds: [], criteria: toeflWriting, wordRange: { min: 80, max: 160 }, responseSeconds: null, defaultMinutes: 7 }),
  toefl_writing_academic_discussion: task({ id: "toefl_writing_academic_discussion", exam: "toefl", skill: "writing", name: "Write for an Academic Discussion", nameZh: "学术讨论写作", responseMode: "written", stimulusMode: "read", questionKinds: [], criteria: toeflWriting, wordRange: { min: 100, max: 180 }, responseSeconds: null, defaultMinutes: 10 }),
  toefl_speaking_listen_repeat: task({ id: "toefl_speaking_listen_repeat", exam: "toefl", skill: "speaking", name: "Listen and Repeat", nameZh: "听后复述", responseMode: "spoken", stimulusMode: "listen", questionKinds: [], criteria: ["toefl_repeat_accuracy", "toefl_delivery"], wordRange: null, responseSeconds: 15, defaultMinutes: 2 }),
  toefl_speaking_interview: task({ id: "toefl_speaking_interview", exam: "toefl", skill: "speaking", name: "Take an Interview", nameZh: "模拟访谈", responseMode: "spoken", stimulusMode: "listen", questionKinds: [], criteria: ["toefl_task_fulfillment", "toefl_language_use", "toefl_delivery"], wordRange: null, responseSeconds: 45, defaultMinutes: 4 }),
};

export function tasksForExam(exam: ExamId): TaskDefinition[] {
  return Object.values(taskCatalog).filter((definition) => definition.exam === exam);
}

/** Snap a raw band to the exam's scale and step. */
export function snapToScale(value: number, scale: ScoreScale): number {
  const clamped = Math.min(scale.max, Math.max(scale.min, value));
  return Math.round(clamped / scale.step) * scale.step;
}
