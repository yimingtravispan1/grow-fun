import type { CriterionId, ModelAssessment, ResponseAssessmentProvider } from "@growfun/domain";
import { criterionCatalog, modelAssessmentSchema, sentenceTokens, taskCatalog } from "@growfun/domain";

const linkers = ["however", "therefore", "moreover", "although", "whereas", "for example", "for instance", "in addition", "overall", "firstly", "secondly", "finally", "because", "while", "as a result", "on the other hand"];

type ErrorRule = { pattern: RegExp; fix: (match: string) => string; zh: string; en: string; skip?: (match: string) => boolean };

// Words starting with a vowel letter but a consonant sound, and h-words with a silent h.
const consonantSoundVowelWords = /^(uni|use|usu|uti|eu|one|once|ur[aeiou])/i;
const silentH = /^(hour|honest|honou?r|heir)/i;

/** A small, transparent list of frequent learner errors. Demo only: not a grammar checker. */
const commonErrors: ErrorRule[] = [
  { pattern: /\bmore (better|easier|worse|bigger|cheaper)\b/gi, fix: (m) => m.split(" ")[1]!, zh: "已经是比较级，不再加 more。", en: "Already comparative; drop 'more'." },
  { pattern: /(?<![A-Za-z'])i(?![A-Za-z'])/g, fix: () => "I", zh: "第一人称 I 必须大写。", en: "The pronoun I is always capitalised." },
  { pattern: /\b(peoples|informations|advices|knowledges|equipments|homeworks)\b/gi, fix: (m) => m.slice(0, -1), zh: "这是不可数名词或本身已是复数，不加 s。", en: "Uncountable or already plural; no -s." },
  { pattern: /\bdiscuss about\b/gi, fix: () => "discuss", zh: "discuss 是及物动词，不加 about。", en: "'discuss' takes a direct object; no 'about'." },
  { pattern: /\bin the other hand\b/gi, fix: () => "on the other hand", zh: "固定搭配是 on the other hand。", en: "The phrase is 'on the other hand'." },
  { pattern: /\b(they|we|you|I|people|students|countries) has\b/gi, fix: (m) => m.replace(/has$/i, "have"), zh: "复数主语或 I/you 后用 have。", en: "Plural subjects and I/you take 'have'." },
  { pattern: /\b(he|she|it|this|that) (have|do|go|make)\b/gi, fix: (m) => { const [s, v] = m.split(" "); return `${s} ${v === "have" ? "has" : v === "do" ? "does" : v === "go" ? "goes" : "makes"}`; }, zh: "第三人称单数主语后动词要变形。", en: "Third-person singular subjects need -s/-es." },
  { pattern: /\bcan not\b/gi, fix: () => "cannot", zh: "can not 通常写作 cannot。", en: "Write 'cannot' as one word." },
  { pattern: /\b(didn't|did not|doesn't|does not|don't) (went|goes|did|had|saw|made)\b/gi, fix: (m) => m.replace(/(went|goes|did|had|saw|made)$/i, (v) => ({ went: "go", goes: "go", did: "do", had: "have", saw: "see", made: "make" })[v.toLowerCase()]!), zh: "助动词 do/does/did 后用动词原形。", en: "Use the base verb after do/does/did." },
  { pattern: /\ba ([aeiou]\w*)\b/gi, fix: (m) => `an ${m.slice(2)}`, zh: "元音音素开头的词前用 an。", en: "Use 'an' before a vowel sound.", skip: (m) => consonantSoundVowelWords.test(m.slice(2)) },
  { pattern: /\ban ([b-df-hj-np-tv-z]\w*)\b/gi, fix: (m) => `a ${m.slice(3)}`, zh: "辅音音素开头的词前用 a。", en: "Use 'a' before a consonant sound.", skip: (m) => silentH.test(m.slice(3)) },
];

/** Every rule match in the response, in text order, with surrounding context. */
export function findCommonErrors(response: string) {
  const hits: Array<{ index: number; original: string; suggestion: string; zh: string; en: string }> = [];
  for (const rule of commonErrors) {
    for (const match of response.matchAll(rule.pattern)) {
      if (rule.skip?.(match[0])) continue;
      hits.push({ index: match.index ?? 0, original: match[0], suggestion: rule.fix(match[0]), zh: rule.zh, en: rule.en });
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

/**
 * Transparent heuristic assessor for offline demos and tests. It measures
 * length, lexical variety, cohesion markers and sentence variety. It is NOT a
 * substitute for a calibrated rater; confidence is capped accordingly.
 */
function countLinkers(sentence: string) {
  const lower = sentence.toLocaleLowerCase();
  return linkers.filter((linker) => lower.includes(linker)).length;
}

function averageWordLength(sentence: string) {
  const tokens = sentenceTokens(sentence);
  return tokens.length === 0 ? 0 : tokens.join("").length / tokens.length;
}

export const memoryAssessmentProvider: ResponseAssessmentProvider = {
  mode: "memory",
  modelVersion: null,
  async assess(input): Promise<ModelAssessment> {
    const zh = input.supportLanguage === "zh-CN";
    const tokens = sentenceTokens(input.response);
    const words = tokens.length;
    const lower = input.response.toLocaleLowerCase();
    const sentences = input.response.split(/[.!?]+/).map((value) => value.trim()).filter(Boolean);
    const task = taskCatalog[input.taskType];
    const targetWords = task.wordRange?.min ?? (task.responseSeconds ? Math.round(task.responseSeconds * 1.6) : 60);

    const lengthScore = Math.min(1, words / targetWords);
    const variety = words === 0 ? 0 : new Set(tokens).size / words;
    const varietyScore = Math.min(1, Math.max(0, (variety - 0.35) / 0.3));
    const linkersUsed = linkers.filter((linker) => lower.includes(linker));
    const cohesionScore = Math.min(1, linkersUsed.length / 4);
    const averageSentence = sentences.length === 0 ? 0 : words / sentences.length;
    const sentenceScore = Math.min(1, Math.max(0, (averageSentence - 6) / 12));
    const found = findCommonErrors(input.response);
    const accuracyScore = Math.max(0, 1 - found.length * 0.15);

    const range = input.scale.max - input.scale.min;
    const toBand = (fraction: number) => input.scale.min + range * (0.25 + 0.6 * fraction);

    const fractions: Partial<Record<CriterionId, number>> = {
      ielts_task_achievement: 0.6 * lengthScore + 0.4 * cohesionScore,
      ielts_task_response: 0.6 * lengthScore + 0.4 * cohesionScore,
      ielts_coherence_cohesion: 0.7 * cohesionScore + 0.3 * sentenceScore,
      ielts_lexical_resource: varietyScore,
      ielts_grammatical_range_accuracy: 0.5 * sentenceScore + 0.5 * accuracyScore,
      ielts_fluency_coherence: 0.6 * lengthScore + 0.4 * cohesionScore,
      toefl_task_fulfillment: lengthScore,
      toefl_organization_development: 0.6 * cohesionScore + 0.4 * sentenceScore,
      toefl_language_use: 0.4 * varietyScore + 0.3 * sentenceScore + 0.3 * accuracyScore,
    };

    // Each criterion quotes the sentence most relevant to it, so evidence is not repeated.
    const quote = (sentence: string | undefined) => (sentence ? [sentence.slice(0, 300)] : []);
    const byLinkers = [...sentences].sort((a, b) => countLinkers(b) - countLinkers(a))[0];
    const byVocabulary = [...sentences].sort((a, b) => averageWordLength(b) - averageWordLength(a))[0];
    const withError = found.length > 0 ? sentences.find((sentence) => sentence.includes(found[0]!.original)) : undefined;
    const longest = [...sentences].sort((a, b) => b.length - a.length)[0];
    const evidenceFor = (criterionId: CriterionId) => {
      if (/coherence|organization/.test(criterionId)) return quote(byLinkers);
      if (/lexical/.test(criterionId)) return quote(byVocabulary);
      if (/grammatical|language_use/.test(criterionId)) return quote(withError ?? longest);
      return quote(sentences[0]);
    };

    const criteria = input.criteria.map((criterionId) => {
      const fraction = fractions[criterionId] ?? 0.5;
      const name = zh ? criterionCatalog[criterionId].nameZh : criterionCatalog[criterionId].name;
      const weak = fraction < 0.5;
      return {
        criterionId,
        band: toBand(fraction),
        evidence: evidenceFor(criterionId),
        feedback: zh
          ? `${name}：启发式估计（演示模式）。${weak ? "这一维度有明显提升空间。" : "这一维度表现尚可。"}`
          : `${name}: heuristic estimate (demo mode). ${weak ? "Clear room to improve here." : "Reasonable on this dimension."}`,
        improvements: [
          ...(weak
            ? [zh ? `参考题目给出的有用表达，扩充到至少 ${targetWords} 词并使用 3–4 个衔接词。` : `Use the suggested language, reach at least ${targetWords} words and add 3–4 linking words.`]
            : []),
          ...(/grammatical|language_use/.test(criterionId) && found.length > 0
            ? [zh ? `发现 ${found.length} 处常见语法错误，见下方修改建议。` : `${found.length} common grammar error(s) found; see the corrections below.`]
            : []),
        ],
      };
    });

    return modelAssessmentSchema.parse({
      criteria,
      corrections: found.slice(0, 8).map(({ original, suggestion, zh: zhText, en }) => ({
        original,
        suggestion,
        explanation: zh ? zhText : en,
      })),
      summary: zh
        ? `约 ${words} 词，使用了 ${linkersUsed.length} 个衔接词。演示模式仅基于长度、词汇多样性、衔接和句长进行估计。`
        : `About ${words} words with ${linkersUsed.length} linking word(s). Demo mode only uses length, lexical variety, cohesion and sentence length.`,
      nextStep: zh ? "对照每个维度的建议修改一稿后重新提交。" : "Revise once against each criterion's advice and resubmit.",
      confidence: 0.6,
    });
  },
};
