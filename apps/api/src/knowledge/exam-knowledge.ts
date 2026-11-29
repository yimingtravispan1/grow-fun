import type { KnowledgeMatch } from "@growfun/domain";

/**
 * Curated exam-prep knowledge. Everything here is GrowFun's own paraphrase of
 * public information; no official test items or descriptor text is copied.
 * Every document is `pending_expert_review` until a qualified IELTS/TOEFL
 * teacher signs it off. TOEFL entries describe the 2026 format and must be
 * re-checked against ETS before pilot use.
 */
type KnowledgeDocument = Omit<KnowledgeMatch, "score">;

const ieltsWritingDescriptors = {
  sourceTitle: "IELTS — Writing band descriptors (public version)",
  sourceUrl: "https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-writing-band-descriptors.pdf",
};
const ieltsOrg = { sourceTitle: "IELTS — official test information", sourceUrl: "https://ielts.org" };
const etsToefl = { sourceTitle: "ETS — TOEFL iBT test information", sourceUrl: "https://www.ets.org/toefl" };
const cefr = {
  sourceTitle: "Council of Europe — Common European Framework of Reference for Languages",
  sourceUrl: "https://www.coe.int/en/web/common-european-framework-reference-languages",
};
const internalNote = { sourceTitle: "GrowFun internal teaching note", sourceUrl: null };

function doc(
  knowledgeId: string,
  exam: KnowledgeDocument["exam"],
  taskTypes: KnowledgeDocument["taskTypes"],
  title: string,
  summary: string,
  content: string,
  keywords: string[],
  source: { sourceTitle: string; sourceUrl: string | null },
): KnowledgeDocument {
  return { knowledgeId, exam, taskTypes, title, summary, content, keywords, reviewStatus: "pending_expert_review", ...source };
}

export const examKnowledge: KnowledgeDocument[] = [
  doc(
    "ielts-writing-criteria",
    "ielts",
    ["ielts_writing_task1", "ielts_writing_task2"],
    "IELTS Writing 的四项评分标准",
    "雅思写作按任务完成/回应、连贯与衔接、词汇资源、语法多样性与准确性四项评分，各占同等权重。",
    "Task 1 看任务完成（是否概述主要趋势、选取并比较关键数据），Task 2 看任务回应（是否完整回应题目所有部分、立场是否清晰并得到充分展开）。连贯与衔接关注段落组织与衔接手段是否自然；词汇资源关注词汇范围、准确性与搭配；语法关注句式多样性与错误频率。练习反馈应引用学习者原文作为证据，并指出限制分数的具体问题。",
    ["writing", "写作", "作文", "band", "评分", "task response", "coherence", "lexical", "grammar", "大作文", "小作文"],
    ieltsWritingDescriptors,
  ),
  doc(
    "ielts-writing-task1-academic",
    "ielts",
    ["ielts_writing_task1"],
    "学术类小作文：概述 + 关键特征 + 比较",
    "学术类 Task 1 要求在至少 150 词内客观描述图表，必须有总体概述并比较关键数据。",
    "图表类型包括线图、柱状图、饼图、表格、流程图和地图。高分回答先用一句概述最显著的趋势或差异，再分段选取关键数据进行比较，不加入个人观点或原因推测。常见失分：没有 overview、逐个罗列数据而不比较、数据引用错误。",
    ["task 1", "小作文", "图表", "chart", "graph", "table", "map", "process", "趋势", "overview", "数据"],
    ieltsOrg,
  ),
  doc(
    "ielts-writing-task2-argument",
    "ielts",
    ["ielts_writing_task2"],
    "大作文：清晰立场与充分展开",
    "Task 2 要求在至少 250 词内回应观点、讨论或问题解决类题目，立场需贯穿全文。",
    "题目类型包括同意/反对、双边讨论、优缺点、原因与解决方案、双问题。建议结构：引言改写题目并表明立场；2–3 个主体段各有一个中心论点，配合解释和具体例子；结论重申立场。常见失分：跑题、只回应题目的一部分、例子笼统、立场前后不一致。",
    ["task 2", "大作文", "议论文", "essay", "opinion", "discuss", "agree", "advantages", "立场", "论证", "教育", "科技", "环境"],
    ieltsOrg,
  ),
  doc(
    "ielts-speaking-format",
    "ielts",
    ["ielts_speaking_part1", "ielts_speaking_part2", "ielts_speaking_part3"],
    "IELTS 口语三部分与评分标准",
    "口语为一对一考官面试，分 Part 1 日常问答、Part 2 话题卡独白、Part 3 深入讨论，按流利与连贯、词汇、语法、发音四项评分。",
    "Part 1 围绕熟悉话题，回答应直接并稍作展开（2–3 句）。Part 2 有 1 分钟准备，需连续讲 1–2 分钟，按话题卡要点组织。Part 3 讨论更抽象的相关问题，需要给出观点、理由、比较和例子。回答不必追求复杂词汇，而应自然、连贯、准确。",
    ["speaking", "口语", "part 1", "part 2", "part 3", "cue card", "话题卡", "fluency", "流利", "面试", "考官"],
    ieltsOrg,
  ),
  doc(
    "ielts-reading-question-types",
    "ielts",
    ["ielts_reading_passage"],
    "IELTS 阅读题型与定位策略",
    "雅思阅读常见题型包括判断题（True/False/Not Given）、匹配题、选择题和填空题，答案需在原文中定位。",
    "判断题区分 False（与原文矛盾）与 Not Given（原文未提及）。填空题有字数限制，答案通常是原文原词。先读题抓关键词，再扫读定位，精读定位句确认同义替换。练习反馈应指出原文中的依据句。",
    ["reading", "阅读", "true false not given", "判断题", "填空", "匹配", "同义替换", "定位"],
    ieltsOrg,
  ),
  doc(
    "ielts-listening-sections",
    "ielts",
    ["ielts_listening_section"],
    "IELTS 听力四个部分",
    "雅思听力有四个部分，从日常对话、日常独白到学术讨论和学术讲座，难度递增，只播放一遍。",
    "Section 1 常考表格填空（姓名、日期、数字、地址），需注意拼写。Section 2 为日常场景独白，Section 3 为学术讨论，Section 4 为学术讲座。听前预测空格词性和内容；注意说话人改口和干扰信息。听力音频可能使用多种英语口音。",
    ["listening", "听力", "section", "填空", "拼写", "数字", "口音", "讲座"],
    ieltsOrg,
  ),
  doc(
    "toefl-2026-format",
    "toefl",
    [],
    "2026 新版托福的结构与 1–6 分制",
    "自 2026 年 1 月 21 日起，托福 iBT 改为阅读、听力、写作、口语四部分各报 1–6 分及总分，并引入多种新题型。",
    "阅读：补全单词、日常阅读、学术阅读。听力：听后选择回应、对话、通知、学术讲座。写作：连词成句、写邮件、学术讨论。口语：听后复述、模拟访谈。题目数量和时间以 ETS 官方最新说明为准（本条待核实）。",
    ["toefl", "托福", "2026", "1-6", "新题型", "score"],
    etsToefl,
  ),
  doc(
    "toefl-reading-tasks",
    "toefl",
    ["toefl_reading_complete_words", "toefl_reading_daily_life", "toefl_reading_academic_passage"],
    "托福阅读三种任务",
    "补全单词考查在语境中补全缺失字母；日常阅读使用通知、邮件、广告等短文；学术阅读为较长的学术短文配多道选择题。",
    "补全单词需要同时利用词形、语法和上下文。日常阅读关注目的、细节和推断。学术阅读关注主旨、细节、词汇含义、推断和修辞目的。解析应指出原文依据。",
    ["reading", "阅读", "complete the words", "补全单词", "daily life", "日常", "academic", "学术"],
    etsToefl,
  ),
  doc(
    "toefl-listening-tasks",
    "toefl",
    ["toefl_listening_choose_response", "toefl_listening_conversation", "toefl_listening_announcement", "toefl_listening_academic_talk"],
    "托福听力四种任务",
    "听后选择回应考查对一句话的恰当回应；对话、通知和学术讲座考查主旨、细节、说话人意图与推断。",
    "选择回应题关注语用：识别请求、建议、抱怨等功能并选择自然的回应。对话多为校园场景；通知考查时间、地点、变化等关键信息；学术讲座考查结构与例子的作用。",
    ["listening", "听力", "choose a response", "conversation", "对话", "announcement", "通知", "lecture", "讲座", "campus"],
    etsToefl,
  ),
  doc(
    "toefl-writing-tasks",
    "toefl",
    ["toefl_writing_build_sentence", "toefl_writing_email", "toefl_writing_academic_discussion"],
    "托福写作三种任务",
    "连词成句考查语法与语序；写邮件考查在情境中完成交际目的；学术讨论要求就教授问题发表观点并回应同学。",
    "连词成句注意疑问句和间接疑问句语序、时态与介词搭配。写邮件需覆盖题目要求的所有要点，语气与对象相符（如对教授正式、对朋友随意）。学术讨论需明确立场、给出理由和例子，并与已有发言形成区分或回应。GrowFun 使用任务完成度、组织与展开、语言运用三个练习维度估分（非官方标准）。",
    ["writing", "写作", "build a sentence", "连词成句", "email", "邮件", "academic discussion", "学术讨论", "语序"],
    etsToefl,
  ),
  doc(
    "toefl-speaking-tasks",
    "toefl",
    ["toefl_speaking_listen_repeat", "toefl_speaking_interview"],
    "托福口语两种任务",
    "听后复述要求准确重复听到的句子；模拟访谈要求就一个熟悉话题回答一系列问题。",
    "听后复述依赖语块记忆：按意群听，抓住主干和功能词。模拟访谈应直接回答问题，给出理由和个人例子，保持连贯。发音与语音表达需要语音评测，GrowFun 当前不对其打分。",
    ["speaking", "口语", "listen and repeat", "复述", "interview", "访谈", "跟读"],
    etsToefl,
  ),
  doc(
    "l1-chinese-transfer",
    "general",
    [],
    "中文母语者常见的英语迁移问题",
    "中文母语学习者常见的问题包括冠词、单复数、时态、主谓一致、从句语序，以及 th、词尾辅音和 /v/–/w/ 等发音。",
    "反馈时优先指出影响理解或影响分数的系统性错误，而不是零散笔误；用中文解释规则，并给出一个改写后的英文例句。避免把口音本身当作错误。",
    ["中文", "chinese", "冠词", "article", "时态", "tense", "单复数", "plural", "主谓一致", "语序", "发音"],
    internalNote,
  ),
  doc(
    "cefr-level-mapping",
    "general",
    [],
    "用 CEFR 描述学习者水平",
    "CEFR 以 A1–C2 描述语言使用能力，可用于设定练习难度和目标，但与雅思/托福分数的对应关系需以考试机构公布的数据为准。",
    "练习难度应略高于学习者当前水平；B1 学习者需要更多句型支架和词汇注释，C1 学习者应侧重论证深度和表达精确度。",
    ["cefr", "level", "水平", "难度", "b1", "b2", "c1", "目标分"],
    cefr,
  ),
];
