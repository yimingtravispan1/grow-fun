import type {
  Evidence,
  KnowledgeMatch,
  PracticeDraft,
  PracticeItem,
  PracticeSetRequest,
  RecentPracticeSummary,
} from "@growfun/domain";
import { messages } from "../i18n/messages.js";

export function toEvidence(match: KnowledgeMatch): Evidence {
  return {
    knowledgeId: match.knowledgeId,
    title: match.title,
    summary: match.summary,
    sourceTitle: match.sourceTitle,
    sourceUrl: match.sourceUrl,
    reviewStatus: match.reviewStatus,
    score: match.score,
  };
}

/**
 * Deterministic business rules on top of the Zod schema (which already checks
 * answer membership, ordering fragments, question kinds and open-task shape).
 */
export function validateDraft(draft: PracticeDraft, request: PracticeSetRequest, evidence: KnowledgeMatch[]) {
  const text = messages(request.supportLanguage);
  const issues: string[] = [];
  const warnings: string[] = [];
  const evidenceIds = new Set(evidence.map(({ knowledgeId }) => knowledgeId));
  const covered = new Set(draft.items.map(({ taskType }) => taskType));

  for (const taskType of request.taskTypes) {
    if (!covered.has(taskType)) issues.push(text.issueMissingTask(taskType));
  }
  for (const [index, item] of draft.items.entries()) {
    if (!request.taskTypes.includes(item.taskType)) issues.push(text.issueUnrequestedTask(index, item.taskType));
    const unknown = item.evidenceIds.filter((id) => !evidenceIds.has(id));
    if (unknown.length > 0) issues.push(text.issueUnknownEvidence(index, unknown));
    if (item.glossary.length === 0 && item.questions.length + (item.openTask ? 1 : 0) > 0) {
      warnings.push(text.warningNoGlossary(index));
    }
  }
  const totalMinutes = draft.items.reduce((sum, item) => sum + item.durationMinutes, 0);
  if (totalMinutes > request.minutesAvailable) issues.push(text.issueTooLong(totalMinutes, request.minutesAvailable));

  return { issues, warnings, checks: text.checks };
}

function normalized(value: string) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function itemFingerprint(item: PracticeItem) {
  const questions = item.questions.map((question) => question.prompt).join("|");
  return normalized(`${item.taskType}|${item.stimulus}|${questions}|${item.openTask?.prompt ?? ""}`);
}

function trigrams(value: string) {
  if (value.length <= 3) return new Set([value]);
  return new Set(Array.from({ length: value.length - 2 }, (_, index) => value.slice(index, index + 3)));
}

function jaccard(left: Set<string>, right: Set<string>) {
  const intersection = [...left].filter((item) => right.has(item)).length;
  const union = new Set([...left, ...right]).size;
  return union === 0 ? 1 : intersection / union;
}

export function inspectNovelty(draft: PracticeDraft, recentSets: RecentPracticeSummary[], request: PracticeSetRequest) {
  const text = messages(request.supportLanguage);
  const current = draft.items.map(itemFingerprint);
  const previous = recentSets.flatMap((set) => set.items.map(itemFingerprint));
  let exactDuplicates = 0;
  let nearDuplicates = 0;

  for (const [index, fingerprint] of current.entries()) {
    const others = [...current.slice(0, index), ...previous];
    if (others.includes(fingerprint)) {
      exactDuplicates += 1;
      continue;
    }
    const grams = trigrams(fingerprint);
    if (others.some((candidate) => jaccard(grams, trigrams(candidate)) >= 0.88)) nearDuplicates += 1;
  }

  const issues: string[] = [];
  if (exactDuplicates > 0) issues.push(text.issueExactDuplicates(exactDuplicates));
  if (nearDuplicates > 0) issues.push(text.issueNearDuplicates(nearDuplicates));
  return { comparedSets: recentSets.length, exactDuplicates, nearDuplicates, issues };
}
