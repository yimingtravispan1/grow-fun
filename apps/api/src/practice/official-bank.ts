import { readFile } from "node:fs/promises";
import type { PracticeSet, SupportLanguage } from "@growfun/domain";
import { practiceSetSchema } from "@growfun/domain";
import { z } from "zod";
import { localDataUrl } from "../local-data.js";

const bankEntry = z.object({
  id: z.string().min(1), exam: z.literal("toefl_2026"), taskType: z.literal("complete_words"),
  title: z.string().min(1), sourceFile: z.string().min(1),
  questionPdfPage: z.number().int().positive(), answerPdfPage: z.number().int().positive(),
  passage: z.string().min(40),
  items: z.array(z.object({ number: z.number().int(), prefix: z.string().regex(/^[a-z]+$/i), missing: z.string().regex(/^[a-z]+$/i) }).strict()).length(10),
}).strict();

export function parseOfficialCloze(input: unknown) {
  const entry = bankEntry.parse(input);
  const blanks = [...entry.passage.matchAll(/\{\{(\d+)\}\}/g)].map(m => m[1]);
  if (blanks.length !== 10 || entry.items.some((item, i) => item.number !== i + 1 || blanks[i] !== String(i + 1)) ||
    !entry.passage.includes(".") || entry.passage.indexOf("{{1}}") < entry.passage.indexOf(".")) {
    throw new Error("Invalid official cloze numbering or first sentence");
  }
  return entry;
}

const localEntry = localDataUrl("question-bank/ets-practice-1-reading-module-1.json");
export async function loadOfficialCloze(path = localEntry) {
  try { return parseOfficialCloze(JSON.parse(await readFile(path, "utf8"))); }
  catch { throw new Error("official_bank_unavailable"); }
}

type OfficialCloze = ReturnType<typeof parseOfficialCloze>;

/**
 * Wrap an official cloze set as a normal PracticeSet so the existing grader,
 * learner view (answer keys hidden) and practice UI work unchanged. The text is
 * served as-is; nothing is generated or rewritten by a model.
 */
export function officialClozeToPracticeSet(entry: OfficialCloze, request: { learnerId: string; supportLanguage: SupportLanguage }): PracticeSet {
  const zh = request.supportLanguage === "zh-CN";
  const word = (item: OfficialCloze["items"][number]) => `${item.prefix}${item.missing}`;
  const stimulus = entry.passage.replace(/\{\{(\d+)\}\}/g, (_, n: string) => `${entry.items[Number(n) - 1]!.prefix}___ (${n})`);
  const now = () => new Date().toISOString();
  return practiceSetSchema.parse({
    id: `official-${crypto.randomUUID()}`,
    version: "1.0.0",
    origin: "official",
    officialSource: { title: entry.title, file: entry.sourceFile, questionPdfPage: entry.questionPdfPage, answerPdfPage: entry.answerPdfPage },
    title: entry.title,
    summary: zh ? "ETS 官方练习题，原文未经改写。仅限本机使用。" : "ETS official practice set, unchanged. Local use only.",
    studyObjectives: [zh ? "结合语境、语法与词形线索补全单词" : "Complete words using context, grammar and word-form cues"],
    items: [{
      id: "official-cloze",
      taskType: "toefl_reading_complete_words",
      title: entry.title,
      instructions: zh ? "根据上下文补全每个缺失字母的单词，填写完整单词。" : "Use context to complete each word. Type the full word.",
      stimulus,
      questions: entry.items.map((item) => ({
        kind: "short_answer",
        id: `q${item.number}`,
        prompt: `(${item.number}) ${item.prefix}___`,
        acceptedAnswers: [word(item)],
        explanation: zh ? `官方答案：${word(item)}（答案页 PDF p.${entry.answerPdfPage}）` : `Official answer: ${word(item)} (answer key, PDF p.${entry.answerPdfPage})`,
      })),
      openTask: null,
      glossary: [],
      targetSkills: ["Complete the Words"],
      evidenceIds: [entry.id],
      durationMinutes: 3,
    }],
    studyTip: zh ? "先通读首句把握主题，再看空格前后的词性与搭配。" : "Read the complete first sentence for the topic, then check word class and collocation around each blank.",
    request: {
      learnerId: request.learnerId, exam: "toefl", taskTypes: ["toefl_reading_complete_words"], focus: entry.title,
      targetScore: null, supportLanguage: request.supportLanguage, accent: "en-US", minutesAvailable: 5,
    },
    evidence: [{
      knowledgeId: entry.id, title: entry.title, summary: `PDF p.${entry.questionPdfPage} (answers p.${entry.answerPdfPage})`,
      sourceTitle: "ETS TOEFL iBT Practice Test", sourceUrl: null, reviewStatus: "reviewed", score: 1,
    }],
    orchestration: {
      workflowId: `official-${entry.id}`,
      status: "published",
      events: [
        { state: "received", detail: "official set requested", at: now() },
        { state: "retrieved", detail: `loaded ${entry.id} from the local question bank`, at: now() },
        { state: "validated", detail: "blank numbering and first sentence checked", at: now() },
        { state: "reviewed", detail: "official content: no model generation or review", at: now() },
        { state: "published", detail: "served unchanged", at: now() },
      ],
      generation: { source: "memory", modelVersion: null, attempts: 1 },
      review: { status: "not_required", source: null, modelVersion: null, reasons: ["official content"] },
      novelty: { comparedSets: 0, exactDuplicates: 0, nearDuplicates: 0 },
      validationChecks: ["official numbering", "answer keys kept server-side"],
    },
  });
}
