import type { PracticeItem, SupportLanguage, TaskType } from "@growfun/domain";

/**
 * Deterministic seed content for the memory provider (offline demo and tests).
 * Original GrowFun material written in the style of each task type; not copied
 * from official tests. Each task type has at least two variants so the
 * novelty gate can be exercised.
 */
type Text = { zh: string; en: string };
const t = (zh: string, en: string): Text => ({ zh, en });

type QuestionSeed =
  | { kind: "choice"; prompt: string; choices: string[]; answer: string; explanation: Text }
  | { kind: "short_answer"; prompt: string; acceptedAnswers: string[]; explanation: Text }
  | { kind: "ordering"; prompt: string; fragments: string[]; answer: string; explanation: Text };

export type ItemSeed = {
  title: string;
  instructions: Text;
  stimulus: string;
  questions: QuestionSeed[];
  openTask: { prompt: string; preparationSeconds: number | null; sampleResponse: string; usefulLanguage: string[] } | null;
  glossary: Array<{ term: string; explanation: Text }>;
  targetSkills: string[];
};

const tfng = ["TRUE", "FALSE", "NOT GIVEN"];

export const memorySeeds: Record<TaskType, ItemSeed[]> = {
  ielts_reading_passage: [
    {
      title: "Rooftop farms in dense cities",
      instructions: t("阅读短文，完成判断题和填空题。填空题每空不超过两个词，答案来自原文。", "Read the passage. Answer the TRUE/FALSE/NOT GIVEN and completion questions (no more than two words from the passage)."),
      stimulus:
        "Over the past decade, several crowded cities have begun converting unused rooftops into small farms. Supporters argue that these farms shorten supply chains, because vegetables can be sold within a few hundred metres of where they are grown. Critics point out that rooftop structures often need reinforcement before they can carry the weight of wet soil, which raises the initial cost considerably. In one well-documented project, the builders chose lightweight growing mats instead of soil, cutting the load by roughly half. The project's managers now run weekend workshops for local schools.",
      questions: [
        { kind: "choice", prompt: "Rooftop farms always reduce the cost of food for city residents.", choices: tfng, answer: "NOT GIVEN", explanation: t("原文说缩短供应链，但没有提到食物价格是否降低。", "The passage mentions shorter supply chains but says nothing about food prices.") },
        { kind: "choice", prompt: "Some rooftops must be strengthened before farming can begin.", choices: tfng, answer: "TRUE", explanation: t("原文 often need reinforcement 与题目 must be strengthened 同义。", "'often need reinforcement' paraphrases 'must be strengthened'.") },
        { kind: "short_answer", prompt: "One project reduced the load by using lightweight growing ______.", acceptedAnswers: ["mats", "growing mats"], explanation: t("定位 lightweight growing mats instead of soil。", "Locate 'lightweight growing mats instead of soil'.") },
      ],
      openTask: null,
      glossary: [
        { term: "supply chain", explanation: t("供应链", "the steps that move a product from producer to buyer") },
        { term: "reinforcement", explanation: t("加固", "strengthening a structure") },
      ],
      targetSkills: ["TRUE/FALSE/NOT GIVEN", "同义替换识别", "定位填空"],
    },
    {
      title: "Why the bicycle took decades to succeed",
      instructions: t("阅读短文，完成判断题和填空题。填空题每空不超过两个词，答案来自原文。", "Read the passage. Answer the TRUE/FALSE/NOT GIVEN and completion questions (no more than two words from the passage)."),
      stimulus:
        "Early two-wheeled machines of the nineteenth century had no pedals; riders pushed themselves along with their feet. Later designs placed pedals directly on a very large front wheel, which made riding fast but dangerous. The so-called safety bicycle, with two wheels of similar size and a chain driving the rear wheel, finally made cycling practical for ordinary people. Air-filled tyres, introduced shortly afterwards, made journeys on rough roads far more comfortable.",
      questions: [
        { kind: "choice", prompt: "The earliest two-wheeled machines were powered by the rider's feet on the ground.", choices: tfng, answer: "TRUE", explanation: t("原文 pushed themselves along with their feet。", "'pushed themselves along with their feet'.") },
        { kind: "choice", prompt: "Large-front-wheel bicycles were mainly bought by wealthy people.", choices: tfng, answer: "NOT GIVEN", explanation: t("原文没有提到购买者的财富状况。", "The passage does not mention who bought them.") },
        { kind: "short_answer", prompt: "On the safety bicycle, a ______ drove the rear wheel.", acceptedAnswers: ["chain"], explanation: t("定位 a chain driving the rear wheel。", "Locate 'a chain driving the rear wheel'.") },
      ],
      openTask: null,
      glossary: [
        { term: "pedal", explanation: t("脚踏板", "the part you push with your foot") },
        { term: "tyre", explanation: t("轮胎（英式拼写）", "British spelling of tire") },
      ],
      targetSkills: ["TRUE/FALSE/NOT GIVEN", "细节定位"],
    },
  ],
  ielts_listening_section: [
    {
      title: "Enrolling in a swimming course",
      instructions: t("播放录音一次，完成表格填空。注意拼写和数字。", "Play the recording once and complete the form. Check spelling and numbers."),
      stimulus:
        "Receptionist: Good morning, Riverside Sports Centre. Caller: Hi, I'd like to join the adult swimming course. Receptionist: Of course. Can I take your surname? Caller: It's Hartley, H-A-R-T-L-E-Y. Receptionist: Thanks. The course starts on the fourteenth of March and runs on Thursday evenings. Caller: How much is it? Receptionist: It's forty-five pounds for eight sessions, but members pay thirty-eight. Caller: I'm not a member yet. Receptionist: Then it's forty-five. Please bring a towel and goggles.",
      questions: [
        { kind: "short_answer", prompt: "Surname: ______", acceptedAnswers: ["Hartley"], explanation: t("对方逐字母拼写 H-A-R-T-L-E-Y。", "The caller spells it H-A-R-T-L-E-Y.") },
        { kind: "short_answer", prompt: "Day of the week: ______", acceptedAnswers: ["Thursday", "Thursdays"], explanation: t("runs on Thursday evenings。", "'runs on Thursday evenings'.") },
        { kind: "choice", prompt: "How much will the caller pay?", choices: ["£38", "£45", "£8"], answer: "£45", explanation: t("38 镑是会员价，来电者不是会员，所以付 45 镑。", "£38 is the member price; the caller is not a member.") },
      ],
      openTask: null,
      glossary: [{ term: "goggles", explanation: t("泳镜", "eye protection for swimming") }],
      targetSkills: ["拼写", "数字辨识", "干扰信息"],
    },
    {
      title: "A guided museum tour",
      instructions: t("播放录音一次，回答问题。注意说话人改口的信息。", "Play the recording once and answer. Watch for corrections."),
      stimulus:
        "Welcome to the city museum. Our tour today will last about ninety minutes. We'll begin in the maritime gallery on the ground floor. Originally we planned to visit the textiles room next, but it is closed for repairs, so instead we'll go up to the photography exhibition on the second floor. The café on the first floor offers visitors a ten percent discount if you show your tour sticker.",
      questions: [
        { kind: "short_answer", prompt: "The tour begins in the ______ gallery.", acceptedAnswers: ["maritime"], explanation: t("We'll begin in the maritime gallery。", "'We'll begin in the maritime gallery'.") },
        { kind: "choice", prompt: "Which room will the group visit second?", choices: ["Textiles room", "Photography exhibition", "Café"], answer: "Photography exhibition", explanation: t("纺织品展厅关闭，改为摄影展。", "The textiles room is closed, so they go to photography instead.") },
      ],
      openTask: null,
      glossary: [{ term: "maritime", explanation: t("航海的、海事的", "related to the sea and ships") }],
      targetSkills: ["改口信息", "细节理解"],
    },
  ],
  ielts_writing_task1: [
    {
      title: "Household recycling rates, 2010–2020",
      instructions: t("用至少 150 词描述下表数据：先写总体概述，再选取并比较关键数据，不加入个人观点。", "Write at least 150 words: give an overview, then select and compare key figures. No opinions."),
      stimulus: "Percentage of household waste recycled\nCountry A: 2010 22% | 2015 31% | 2020 45%\nCountry B: 2010 40% | 2015 42% | 2020 41%\nCountry C: 2010 15% | 2015 14% | 2020 28%",
      questions: [],
      openTask: {
        prompt: "The table shows the percentage of household waste recycled in three countries in 2010, 2015 and 2020. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
        preparationSeconds: null,
        sampleResponse:
          "The table compares the proportion of household waste that was recycled in three countries between 2010 and 2020. Overall, Countries A and C saw substantial increases, whereas the figure for Country B remained almost unchanged. Country A recorded the most dramatic growth, its rate doubling from 22% in 2010 to 45% in 2020 and overtaking Country B by the end of the period. ...",
        usefulLanguage: ["Overall, ...", "rose sharply from ... to ...", "remained relatively stable at around ...", "whereas", "overtook"],
      },
      glossary: [{ term: "overtake", explanation: t("超过", "to go past another") }],
      targetSkills: ["写概述", "数据比较", "趋势词汇"],
    },
    {
      title: "How people commute to work",
      instructions: t("用至少 150 词描述下表数据：先写总体概述，再选取并比较关键数据，不加入个人观点。", "Write at least 150 words: give an overview, then select and compare key figures. No opinions."),
      stimulus: "Main commuting method in one city (% of workers)\n1995: Car 58 | Bus 25 | Bicycle 7 | Walk 10\n2025: Car 41 | Bus 22 | Bicycle 21 | Walk 16",
      questions: [],
      openTask: {
        prompt: "The table shows the main ways workers in one city travelled to work in 1995 and 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
        preparationSeconds: null,
        sampleResponse:
          "The table illustrates how workers in a city commuted in 1995 and 2025. Overall, although the car remained the most common method, its share fell considerably, while cycling and walking became more popular. ...",
        usefulLanguage: ["the most common method", "a threefold increase", "fell by 17 percentage points", "in contrast"],
      },
      glossary: [{ term: "percentage point", explanation: t("百分点", "the unit for the difference between percentages") }],
      targetSkills: ["写概述", "百分比表达"],
    },
  ],
  ielts_writing_task2: [
    {
      title: "Should university education be free?",
      instructions: t("用至少 250 词回答。明确立场，每个主体段一个中心论点并配具体例子。", "Write at least 250 words. Take a clear position; one main idea per body paragraph with specific examples."),
      stimulus: "",
      questions: [],
      openTask: {
        prompt: "Some people believe that university education should be free for all students, while others think students should pay for their own studies. Discuss both views and give your own opinion.",
        preparationSeconds: null,
        sampleResponse:
          "Whether higher education should be funded by the state or by students themselves is a long-standing debate. While there are reasonable arguments for asking students to contribute, I believe that tuition should be free, because ...",
        usefulLanguage: ["It is often argued that ...", "Proponents of this view claim ...", "On the other hand, ...", "In my view, ...", "For instance, ..."],
      },
      glossary: [{ term: "tuition", explanation: t("学费", "fees for teaching") }],
      targetSkills: ["双边讨论", "立场一致", "论点展开"],
    },
    {
      title: "Remote work and city life",
      instructions: t("用至少 250 词回答。明确立场，每个主体段一个中心论点并配具体例子。", "Write at least 250 words. Take a clear position; one main idea per body paragraph with specific examples."),
      stimulus: "",
      questions: [],
      openTask: {
        prompt: "More and more people are working from home rather than in offices. Do the advantages of this development outweigh the disadvantages?",
        preparationSeconds: null,
        sampleResponse:
          "The shift towards home-based work has accelerated in recent years. In my opinion, the benefits of this trend, particularly for individual well-being and city congestion, outweigh its drawbacks ...",
        usefulLanguage: ["outweigh", "a major drawback is ...", "this is particularly true for ...", "To sum up, ..."],
      },
      glossary: [{ term: "outweigh", explanation: t("比……更重要／更多", "to be greater than") }],
      targetSkills: ["优缺点论证", "立场一致"],
    },
  ],
  ielts_speaking_part1: [
    {
      title: "Part 1: Hometown and daily routine",
      instructions: t("考官会依次提问。每题用 2–3 句回答：直接回答 + 原因或例子。", "The examiner asks one question at a time. Answer in 2–3 sentences: answer + reason or example."),
      stimulus: "Where is your hometown? What do you like most about it? Do you usually get up early? What do you do in the evenings?",
      questions: [],
      openTask: {
        prompt: "Answer the examiner's questions about your hometown and daily routine.",
        preparationSeconds: null,
        sampleResponse: "I'm from Hangzhou, a city in eastern China. What I like most is the West Lake, because I can walk there after work and it's always peaceful.",
        usefulLanguage: ["What I like most is ...", "I'd say ...", "It depends, but usually ..."],
      },
      glossary: [{ term: "routine", explanation: t("日常安排", "your usual daily activities") }],
      targetSkills: ["直接回答", "适度展开"],
    },
    {
      title: "Part 1: Music and weekends",
      instructions: t("考官会依次提问。每题用 2–3 句回答：直接回答 + 原因或例子。", "The examiner asks one question at a time. Answer in 2–3 sentences: answer + reason or example."),
      stimulus: "What kind of music do you enjoy? Did you learn a musical instrument as a child? How do you usually spend your weekends?",
      questions: [],
      openTask: {
        prompt: "Answer the examiner's questions about music and weekends.",
        preparationSeconds: null,
        sampleResponse: "I mostly listen to film soundtracks, because they help me concentrate when I'm studying.",
        usefulLanguage: ["I'm really into ...", "To be honest, ...", "Mostly, I ..."],
      },
      glossary: [{ term: "soundtrack", explanation: t("电影原声", "music from a film") }],
      targetSkills: ["直接回答", "原因展开"],
    },
  ],
  ielts_speaking_part2: [
    {
      title: "Part 2: A skill you learned",
      instructions: t("准备 1 分钟，然后连续讲 1–2 分钟，覆盖话题卡上的所有要点。", "Prepare for 1 minute, then speak for 1–2 minutes covering every point on the card."),
      stimulus: "Describe a skill you learned that took a long time.\nYou should say:\n- what the skill was\n- when and how you learned it\n- what difficulties you faced\nand explain how you feel about it now.",
      questions: [],
      openTask: {
        prompt: "Describe a skill you learned that took a long time.",
        preparationSeconds: 60,
        sampleResponse: "I'd like to talk about learning to swim, which took me almost two years ...",
        usefulLanguage: ["I'd like to talk about ...", "At first, ...", "The hardest part was ...", "Looking back, ..."],
      },
      glossary: [],
      targetSkills: ["话题卡结构", "持续表达", "叙事时态"],
    },
    {
      title: "Part 2: A helpful neighbour",
      instructions: t("准备 1 分钟，然后连续讲 1–2 分钟，覆盖话题卡上的所有要点。", "Prepare for 1 minute, then speak for 1–2 minutes covering every point on the card."),
      stimulus: "Describe a time when someone helped you.\nYou should say:\n- who helped you\n- what the situation was\n- how they helped\nand explain how you felt.",
      questions: [],
      openTask: {
        prompt: "Describe a time when someone helped you.",
        preparationSeconds: 60,
        sampleResponse: "I'm going to describe the time my neighbour helped me when my laptop broke the night before a deadline ...",
        usefulLanguage: ["I'm going to describe ...", "What happened was ...", "I was really grateful because ..."],
      },
      glossary: [{ term: "grateful", explanation: t("感激的", "thankful") }],
      targetSkills: ["话题卡结构", "叙事"],
    },
  ],
  ielts_speaking_part3: [
    {
      title: "Part 3: Learning and technology",
      instructions: t("就抽象问题给出观点、理由和例子，可以比较不同人群或时代。", "Give an opinion, reasons and examples; compare groups or time periods where useful."),
      stimulus: "Do you think online courses will replace classroom teaching? Why do some people find it hard to learn new skills as adults?",
      questions: [],
      openTask: {
        prompt: "Discuss learning and technology with the examiner.",
        preparationSeconds: null,
        sampleResponse: "I don't think online courses will fully replace classrooms, mainly because face-to-face interaction keeps learners accountable ...",
        usefulLanguage: ["I don't think ... mainly because ...", "Compared with the past, ...", "A good example of this is ..."],
      },
      glossary: [{ term: "accountable", explanation: t("有责任感的、需负责的", "responsible for your actions") }],
      targetSkills: ["观点论证", "比较"],
    },
    {
      title: "Part 3: Cities and transport",
      instructions: t("就抽象问题给出观点、理由和例子，可以比较不同人群或时代。", "Give an opinion, reasons and examples; compare groups or time periods where useful."),
      stimulus: "Should governments make public transport free? How might cities change in the next twenty years?",
      questions: [],
      openTask: {
        prompt: "Discuss cities and transport with the examiner.",
        preparationSeconds: null,
        sampleResponse: "Making public transport free sounds attractive, but I think the money might be better spent on reliability ...",
        usefulLanguage: ["sounds attractive, but ...", "In the long run, ...", "It's likely that ..."],
      },
      glossary: [],
      targetSkills: ["观点论证", "推测未来"],
    },
  ],
  toefl_reading_complete_words: [
    {
      title: "Complete the words: Honeybees",
      instructions: t("根据上下文补全每个缺失字母的单词，填写完整单词。", "Use context to complete each word. Type the full word."),
      stimulus: "Honeybees comm___ (1) with each other through a series of movements known as the waggle dance. By chan___ (2) the angle of the dance, a bee can show others the dire___ (3) of a food source.",
      questions: [
        { kind: "short_answer", prompt: "(1) comm___", acceptedAnswers: ["communicate"], explanation: t("主语 Honeybees 后接动词原形 communicate，与 with each other 搭配。", "Plural subject + base verb 'communicate', which collocates with 'with each other'.") },
        { kind: "short_answer", prompt: "(2) chan___", acceptedAnswers: ["changing"], explanation: t("介词 By 后接动名词 changing。", "After the preposition 'By', use the -ing form.") },
        { kind: "short_answer", prompt: "(3) dire___", acceptedAnswers: ["direction"], explanation: t("the ... of a food source 需要名词 direction。", "'the ___ of' requires a noun: direction.") },
      ],
      openTask: null,
      glossary: [{ term: "waggle dance", explanation: t("摇摆舞（蜜蜂传递信息的动作）", "a bee movement that shares location information") }],
      targetSkills: ["词形判断", "语境推断"],
    },
    {
      title: "Complete the words: Glaciers",
      instructions: t("根据上下文补全每个缺失字母的单词，填写完整单词。", "Use context to complete each word. Type the full word."),
      stimulus: "Glaciers form when snow accum___ (1) over many years and is pressed into ice. As they move, glaciers can car___ (2) deep valleys and transport huge rocks over long dist___ (3).",
      questions: [
        { kind: "short_answer", prompt: "(1) accum___", acceptedAnswers: ["accumulates"], explanation: t("主语 snow 为第三人称单数，用 accumulates。", "Singular subject 'snow' takes 'accumulates'.") },
        { kind: "short_answer", prompt: "(2) car___", acceptedAnswers: ["carve"], explanation: t("情态动词 can 后接原形 carve（雕刻、开凿）。", "After 'can', use the base form 'carve'.") },
        { kind: "short_answer", prompt: "(3) dist___", acceptedAnswers: ["distances"], explanation: t("long 修饰复数名词 distances。", "'long' modifies the plural noun 'distances'.") },
      ],
      openTask: null,
      glossary: [{ term: "glacier", explanation: t("冰川", "a large, slow-moving mass of ice") }],
      targetSkills: ["词形判断", "主谓一致"],
    },
  ],
  toefl_reading_daily_life: [
    {
      title: "Library notice",
      instructions: t("阅读通知并回答问题。", "Read the notice and answer the questions."),
      stimulus: "NOTICE: Starting Monday, the north entrance of Hayes Library will be closed for renovation until the end of the month. Please use the south entrance on Elm Street. Study rooms on the third floor can still be booked online, but the printing station has moved to the ground floor near the café.",
      questions: [
        { kind: "choice", prompt: "What is the main purpose of the notice?", choices: ["To announce new opening hours", "To inform users about temporary changes", "To advertise the café", "To explain how to book study rooms"], answer: "To inform users about temporary changes", explanation: t("通知说明入口关闭和打印站搬迁，都是临时变化。", "It lists a closed entrance and a moved printer — temporary changes.") },
        { kind: "choice", prompt: "Where can students print documents now?", choices: ["Third floor", "North entrance", "Ground floor", "Elm Street office"], answer: "Ground floor", explanation: t("printing station has moved to the ground floor。", "'printing station has moved to the ground floor'.") },
      ],
      openTask: null,
      glossary: [{ term: "renovation", explanation: t("翻修", "repair and improvement work") }],
      targetSkills: ["主旨", "细节"],
    },
    {
      title: "Email from a club organiser",
      instructions: t("阅读邮件并回答问题。", "Read the email and answer the questions."),
      stimulus: "Hi everyone, thanks to all who came to last week's hiking trip! Next month we're planning a cycling day instead, since several members asked for something shorter. If you don't own a bike, the campus rental shop offers a 20% discount for club members — just show your membership card. Reply by Friday so I can reserve enough spots. — Dana",
      questions: [
        { kind: "choice", prompt: "Why did the club choose a cycling day?", choices: ["The hiking trail was closed", "Members wanted a shorter activity", "The rental shop offered free bikes", "Dana prefers cycling"], answer: "Members wanted a shorter activity", explanation: t("several members asked for something shorter。", "'several members asked for something shorter'.") },
        { kind: "choice", prompt: "What can be inferred about members without a bike?", choices: ["They cannot join", "They can rent one at a lower price", "They must reply by Monday", "They will hike instead"], answer: "They can rent one at a lower price", explanation: t("会员凭卡享受 8 折租车。", "Members get a 20% rental discount.") },
      ],
      openTask: null,
      glossary: [{ term: "reserve", explanation: t("预订", "to book in advance") }],
      targetSkills: ["原因", "推断"],
    },
  ],
  toefl_reading_academic_passage: [
    {
      title: "Urban heat islands",
      instructions: t("阅读学术短文并回答问题。", "Read the academic passage and answer the questions."),
      stimulus: "Cities are often several degrees warmer than the surrounding countryside, a phenomenon known as the urban heat island effect. Dark surfaces such as asphalt absorb sunlight during the day and release the stored heat slowly at night. In addition, the scarcity of vegetation reduces cooling through evaporation. Some cities have responded by painting roofs white or planting street trees; studies suggest that such measures can lower local temperatures, although the size of the effect depends heavily on climate and building density.",
      questions: [
        { kind: "choice", prompt: "According to the passage, why do dark surfaces contribute to the effect?", choices: ["They reflect most sunlight", "They store heat and release it at night", "They prevent rainfall", "They increase evaporation"], answer: "They store heat and release it at night", explanation: t("absorb sunlight ... release the stored heat slowly at night。", "'absorb sunlight ... release the stored heat slowly at night'.") },
        { kind: "choice", prompt: "The word \"scarcity\" in the passage is closest in meaning to", choices: ["shortage", "growth", "variety", "colour"], answer: "shortage", explanation: t("scarcity 意为“缺乏”，即 shortage。", "'scarcity' means a lack, i.e. shortage.") },
      ],
      openTask: null,
      glossary: [{ term: "evaporation", explanation: t("蒸发", "liquid turning into vapour") }],
      targetSkills: ["细节", "词汇题"],
    },
    {
      title: "Sleep and memory",
      instructions: t("阅读学术短文并回答问题。", "Read the academic passage and answer the questions."),
      stimulus: "Researchers have long suspected that sleep plays a role in memory. In a typical experiment, participants learn a list of word pairs and are tested either after a night's sleep or after an equal period awake. Those who sleep usually recall more pairs. One explanation is that during deep sleep the brain replays recent experiences, strengthening the connections that represent them. However, critics note that sleep also protects new memories from interference simply because the sleeper encounters no new information.",
      questions: [
        { kind: "choice", prompt: "What is the purpose of the final sentence?", choices: ["To support the replay explanation", "To present an alternative explanation", "To describe the experiment's method", "To reject the role of sleep entirely"], answer: "To present an alternative explanation", explanation: t("However 引出另一种解释：睡眠只是避免了干扰。", "'However' introduces an alternative: sleep just prevents interference.") },
        { kind: "choice", prompt: "What do participants do in a typical experiment?", choices: ["Sleep in a laboratory for a week", "Learn word pairs and are tested later", "Read a story aloud", "Record their dreams"], answer: "Learn word pairs and are tested later", explanation: t("participants learn a list of word pairs and are tested。", "'participants learn a list of word pairs and are tested'.") },
      ],
      openTask: null,
      glossary: [{ term: "interference", explanation: t("干扰", "something that disrupts") }],
      targetSkills: ["修辞目的", "细节"],
    },
  ],
  toefl_listening_choose_response: [
    {
      title: "Choose a response: Study group",
      instructions: t("播放一句话，选择最恰当的回应。", "Play the sentence and choose the best response."),
      stimulus: "Would you mind if I joined your study group this week?",
      questions: [
        { kind: "choice", prompt: "Choose the best response.", choices: ["Not at all — we meet on Wednesday.", "Yes, I studied last week.", "The library closes at nine.", "I minded the group."], answer: "Not at all — we meet on Wednesday.", explanation: t("Would you mind 的同意回答是 Not at all。", "'Not at all' is the polite 'yes' to 'Would you mind ...?'.") },
      ],
      openTask: null,
      glossary: [],
      targetSkills: ["语用功能", "请求回应"],
    },
    {
      title: "Choose a response: Missed lecture",
      instructions: t("播放一句话，选择最恰当的回应。", "Play the sentence and choose the best response."),
      stimulus: "I can't believe I slept through the biology lecture again.",
      questions: [
        { kind: "choice", prompt: "Choose the best response.", choices: ["You can borrow my notes if you like.", "Biology is a science.", "I believe the lecture.", "It was at the gym."], answer: "You can borrow my notes if you like.", explanation: t("对方在抱怨错过课程，提供笔记是自然回应。", "The speaker is complaining; offering notes is a natural reply.") },
      ],
      openTask: null,
      glossary: [{ term: "sleep through", explanation: t("睡过头而错过", "to miss something because you are asleep") }],
      targetSkills: ["语用功能", "抱怨回应"],
    },
  ],
  toefl_listening_conversation: [
    {
      title: "Conversation: Changing a course",
      instructions: t("播放校园对话并回答问题。", "Play the campus conversation and answer the questions."),
      stimulus: "Student: Hi, I'd like to switch from Statistics 201 to the evening section. Advisor: The evening section is full, I'm afraid. But there's a waiting list, and people usually drop out in the first week. Student: Okay, could you add me? Advisor: Sure. Meanwhile, keep attending the day class so you don't fall behind.",
      questions: [
        { kind: "choice", prompt: "Why does the student visit the advisor?", choices: ["To drop statistics entirely", "To move to a different section", "To complain about a grade", "To ask about a job"], answer: "To move to a different section", explanation: t("switch ... to the evening section。", "'switch ... to the evening section'.") },
        { kind: "choice", prompt: "What does the advisor recommend?", choices: ["Continue attending the day class", "Take the course next year", "Talk to the professor", "Join a study group"], answer: "Continue attending the day class", explanation: t("keep attending the day class。", "'keep attending the day class'.") },
      ],
      openTask: null,
      glossary: [{ term: "waiting list", explanation: t("候补名单", "a list of people waiting for a place") }],
      targetSkills: ["目的", "建议"],
    },
    {
      title: "Conversation: Lab equipment",
      instructions: t("播放校园对话并回答问题。", "Play the campus conversation and answer the questions."),
      stimulus: "Student: The microscope at station four keeps losing focus. Lab assistant: That one's been unreliable all week. Use station six — I'll put a sign on four. Student: Thanks. Should I report it somewhere? Lab assistant: I'll email the technician, don't worry.",
      questions: [
        { kind: "choice", prompt: "What problem does the student mention?", choices: ["A broken window", "A microscope that loses focus", "A missing textbook", "A cancelled lab"], answer: "A microscope that loses focus", explanation: t("keeps losing focus。", "'keeps losing focus'.") },
        { kind: "choice", prompt: "Who will contact the technician?", choices: ["The student", "The lab assistant", "The professor", "Nobody"], answer: "The lab assistant", explanation: t("I'll email the technician。", "'I'll email the technician'.") },
      ],
      openTask: null,
      glossary: [{ term: "technician", explanation: t("技术员", "a person who maintains equipment") }],
      targetSkills: ["问题识别", "细节"],
    },
  ],
  toefl_listening_announcement: [
    {
      title: "Announcement: Shuttle bus change",
      instructions: t("播放校园通知并回答问题。", "Play the announcement and answer the questions."),
      stimulus: "Attention students: because of road work on Maple Avenue, the campus shuttle will not stop at the science building this week. Instead, please board at the stadium stop, a five-minute walk away. Normal service resumes next Monday.",
      questions: [
        { kind: "choice", prompt: "What change is announced?", choices: ["The shuttle is cancelled permanently", "A shuttle stop is temporarily moved", "Fares will increase", "The stadium is closing"], answer: "A shuttle stop is temporarily moved", explanation: t("本周改到体育场站上车，下周一恢复。", "Boarding moves to the stadium this week; service resumes Monday.") },
      ],
      openTask: null,
      glossary: [{ term: "resume", explanation: t("恢复", "to start again") }],
      targetSkills: ["主旨", "时间信息"],
    },
    {
      title: "Announcement: Career fair",
      instructions: t("播放校园通知并回答问题。", "Play the announcement and answer the questions."),
      stimulus: "The spring career fair has been moved from the student centre to the main gym to accommodate more employers. It will run from ten to four on Thursday. Bring several printed copies of your résumé; there will be no printing available on site.",
      questions: [
        { kind: "choice", prompt: "Why was the fair moved?", choices: ["The student centre is closed", "To make room for more employers", "Because of bad weather", "To save money"], answer: "To make room for more employers", explanation: t("to accommodate more employers。", "'to accommodate more employers'.") },
        { kind: "choice", prompt: "What should students bring?", choices: ["A laptop", "Printed résumés", "A student ID only", "A cover letter"], answer: "Printed résumés", explanation: t("Bring several printed copies of your résumé。", "'Bring several printed copies of your résumé'.") },
      ],
      openTask: null,
      glossary: [{ term: "accommodate", explanation: t("容纳", "to provide space for") }],
      targetSkills: ["原因", "细节"],
    },
  ],
  toefl_listening_academic_talk: [
    {
      title: "Talk: Why some birds migrate at night",
      instructions: t("播放学术讲座并回答问题。", "Play the academic talk and answer the questions."),
      stimulus: "Today let's consider why many songbirds migrate at night. One reason is temperature: night air is cooler, so birds lose less water while flying. Another is safety — fewer predators hunt at night. And finally, flying at night frees the daytime for feeding, which they need to refuel. Some species also appear to use the stars for orientation, though researchers still debate how much.",
      questions: [
        { kind: "choice", prompt: "What is the talk mainly about?", choices: ["How birds find food", "Reasons songbirds migrate at night", "How predators hunt", "Star patterns"], answer: "Reasons songbirds migrate at night", explanation: t("讲座列出了夜间迁徙的多个原因。", "The talk lists reasons for night migration.") },
        { kind: "choice", prompt: "Why does the professor mention feeding?", choices: ["To show birds eat at night", "To explain a benefit of flying at night", "To describe predators", "To introduce star navigation"], answer: "To explain a benefit of flying at night", explanation: t("夜间飞行让白天可以觅食补充能量。", "Night flight frees daytime for feeding.") },
      ],
      openTask: null,
      glossary: [{ term: "orientation", explanation: t("定向", "finding direction") }],
      targetSkills: ["主旨", "例子作用"],
    },
    {
      title: "Talk: Early writing systems",
      instructions: t("播放学术讲座并回答问题。", "Play the academic talk and answer the questions."),
      stimulus: "The earliest writing in Mesopotamia wasn't used for literature at all. It was accounting — clay tokens and later marks on tablets recording grain and livestock. Over centuries, scribes added signs that represented sounds, which allowed writing to record names and eventually stories. So the move from counting to storytelling took a very long time.",
      questions: [
        { kind: "choice", prompt: "According to the professor, what was the earliest writing used for?", choices: ["Poetry", "Keeping records of goods", "Religious ceremonies", "Teaching children"], answer: "Keeping records of goods", explanation: t("accounting ... recording grain and livestock。", "'accounting ... recording grain and livestock'.") },
      ],
      openTask: null,
      glossary: [{ term: "scribe", explanation: t("书吏、抄写员", "a person who wrote documents") }],
      targetSkills: ["细节", "发展过程"],
    },
  ],
  toefl_writing_build_sentence: [
    {
      title: "Build a sentence: Campus life",
      instructions: t("把词块排成语法正确、意思通顺的句子。", "Arrange the fragments into a correct sentence."),
      stimulus: "",
      questions: [
        { kind: "ordering", prompt: "A: Did you finish the report? B: ______", fragments: ["I", "still", "need to", "add", "the conclusion"], answer: "I still need to add the conclusion.", explanation: t("still 放在主语后、动词前。", "'still' goes after the subject, before the verb.") },
        { kind: "ordering", prompt: "A: Where is the meeting? B: ______", fragments: ["do you know", "where", "the meeting", "is"], answer: "Do you know where the meeting is?", explanation: t("间接疑问句用陈述语序：where the meeting is。", "Embedded questions use statement order: 'where the meeting is'.") },
      ],
      openTask: null,
      glossary: [{ term: "embedded question", explanation: t("间接疑问句", "a question inside another sentence") }],
      targetSkills: ["语序", "间接疑问句"],
    },
    {
      title: "Build a sentence: Making plans",
      instructions: t("把词块排成语法正确、意思通顺的句子。", "Arrange the fragments into a correct sentence."),
      stimulus: "",
      questions: [
        { kind: "ordering", prompt: "A: Are you coming tonight? B: ______", fragments: ["I", "might", "be", "a little", "late"], answer: "I might be a little late.", explanation: t("情态动词 might 后接原形 be。", "Modal 'might' + base form 'be'.") },
        { kind: "ordering", prompt: "A: Why was the event cancelled? B: ______", fragments: ["the speaker", "had", "to leave", "early"], answer: "The speaker had to leave early.", explanation: t("had to 表示“不得不”，后接动词原形。", "'had to' + base verb expresses obligation.") },
      ],
      openTask: null,
      glossary: [],
      targetSkills: ["情态动词", "语序"],
    },
  ],
  toefl_writing_email: [
    {
      title: "Email: Requesting an extension",
      instructions: t("写一封邮件，覆盖题目中的全部三个要点，语气适合写给教授。", "Write an email that covers all three points, in a tone suitable for a professor."),
      stimulus: "You were sick last week and could not finish your research paper for Professor Lee's class.",
      questions: [],
      openTask: {
        prompt: "Write an email to Professor Lee. In your email: explain what happened, ask for an extension, and suggest a new deadline.",
        preparationSeconds: null,
        sampleResponse:
          "Dear Professor Lee,\n\nI am writing to let you know that I was ill with a fever for most of last week, so I was unable to complete my research paper on time. I would be very grateful if you could allow me a short extension. Would it be possible to submit the paper by next Wednesday? ...\n\nBest regards,\nWei",
        usefulLanguage: ["I am writing to ...", "I would be very grateful if ...", "Would it be possible to ...?", "Thank you for your understanding."],
      },
      glossary: [{ term: "extension", explanation: t("延期", "extra time") }],
      targetSkills: ["覆盖要点", "正式语气"],
    },
    {
      title: "Email: Feedback to a café manager",
      instructions: t("写一封邮件，覆盖题目中的全部三个要点，语气礼貌。", "Write an email covering all three points, politely."),
      stimulus: "The campus café recently changed its opening hours, and it now closes before your evening classes end.",
      questions: [],
      openTask: {
        prompt: "Write an email to the café manager. In your email: describe the problem, explain how it affects students, and propose a solution.",
        preparationSeconds: null,
        sampleResponse: "Dear Manager,\n\nI am a student who often studies on campus in the evening. Since the café began closing at 6 p.m., ...",
        usefulLanguage: ["I have noticed that ...", "This means that many students ...", "One possible solution would be ..."],
      },
      glossary: [],
      targetSkills: ["覆盖要点", "提出建议"],
    },
  ],
  toefl_writing_academic_discussion: [
    {
      title: "Discussion: Should universities require internships?",
      instructions: t("阅读教授问题和两位同学的发言，写出你的观点并给出理由和例子，同时与已有发言形成区分。", "Read the professor's question and two posts; give your view with reasons and an example, adding something new."),
      stimulus:
        "Professor: Some universities now require every student to complete an internship before graduating. Is this a good policy? Why or why not?\nMaya: Yes. Internships show students what a job is really like, which helps them choose a career.\nTom: I disagree. Many internships are unpaid, so students who need to work for money are at a disadvantage.",
      questions: [],
      openTask: {
        prompt: "Write a response that contributes to the discussion.",
        preparationSeconds: null,
        sampleResponse: "I understand Tom's concern, but I think the solution is to fund internships rather than abandon the requirement. ...",
        usefulLanguage: ["I understand ...'s point, but ...", "Building on what ... said, ...", "A concrete example is ..."],
      },
      glossary: [{ term: "requirement", explanation: t("要求、必修条件", "something you must do") }],
      targetSkills: ["表明立场", "回应他人", "举例"],
    },
    {
      title: "Discussion: Is social media good for learning?",
      instructions: t("阅读教授问题和两位同学的发言，写出你的观点并给出理由和例子，同时与已有发言形成区分。", "Read the professor's question and two posts; give your view with reasons and an example, adding something new."),
      stimulus:
        "Professor: Many students use social media to share study tips and resources. Overall, does social media help or harm learning?\nLi: It helps, because you can find explanations from other students quickly.\nSam: It harms learning because it's full of distractions.",
      questions: [],
      openTask: {
        prompt: "Write a response that contributes to the discussion.",
        preparationSeconds: null,
        sampleResponse: "In my view, whether social media helps depends on how deliberately students use it. ...",
        usefulLanguage: ["It depends on ...", "While ... has a point, ...", "For instance, ..."],
      },
      glossary: [{ term: "deliberately", explanation: t("有意识地", "on purpose") }],
      targetSkills: ["表明立场", "回应他人"],
    },
  ],
  toefl_speaking_listen_repeat: [
    {
      title: "Listen and repeat: Campus tour",
      instructions: t("播放句子，听完后尽量准确地复述。", "Play the sentence, then repeat it as accurately as you can."),
      stimulus: "The library on the left is open until midnight during exam week.",
      questions: [],
      openTask: {
        prompt: "Repeat the sentence exactly.",
        preparationSeconds: null,
        sampleResponse: "The library on the left is open until midnight during exam week.",
        usefulLanguage: [],
      },
      glossary: [],
      targetSkills: ["语块记忆", "复述准确"],
    },
    {
      title: "Listen and repeat: Lab safety",
      instructions: t("播放句子，听完后尽量准确地复述。", "Play the sentence, then repeat it as accurately as you can."),
      stimulus: "Please wear safety glasses whenever you are working with chemicals.",
      questions: [],
      openTask: {
        prompt: "Repeat the sentence exactly.",
        preparationSeconds: null,
        sampleResponse: "Please wear safety glasses whenever you are working with chemicals.",
        usefulLanguage: [],
      },
      glossary: [],
      targetSkills: ["语块记忆", "复述准确"],
    },
  ],
  toefl_speaking_interview: [
    {
      title: "Interview: Study habits",
      instructions: t("回答访谈问题：直接回答，给出理由和一个个人例子。", "Answer the interview question directly, with a reason and a personal example."),
      stimulus: "Interviewer: Some students prefer to study alone, while others prefer to study in groups. Which do you prefer, and why?",
      questions: [],
      openTask: {
        prompt: "Answer the interviewer's question.",
        preparationSeconds: null,
        sampleResponse: "I prefer studying alone, mainly because I can control my own pace. For example, when I prepared for my chemistry exam ...",
        usefulLanguage: ["I prefer ..., mainly because ...", "For example, when I ...", "That's why ..."],
      },
      glossary: [],
      targetSkills: ["直接回答", "理由+例子"],
    },
    {
      title: "Interview: Technology at school",
      instructions: t("回答访谈问题：直接回答，给出理由和一个个人例子。", "Answer the interview question directly, with a reason and a personal example."),
      stimulus: "Interviewer: Should students be allowed to use phones in class? Explain your opinion.",
      questions: [],
      openTask: {
        prompt: "Answer the interviewer's question.",
        preparationSeconds: null,
        sampleResponse: "I think phones should be allowed, but only for specific tasks set by the teacher ...",
        usefulLanguage: ["I think ..., but only if ...", "In my experience, ...", "Overall, ..."],
      },
      glossary: [],
      targetSkills: ["表明观点", "条件限定"],
    },
  ],
};

export function localize(text: Text, language: SupportLanguage) {
  return language === "zh-CN" ? text.zh : text.en;
}

export function seedToItem(
  seed: ItemSeed,
  options: { id: string; taskType: TaskType; language: SupportLanguage; evidenceIds: string[]; durationMinutes: number },
): PracticeItem {
  return {
    id: options.id,
    taskType: options.taskType,
    title: seed.title,
    instructions: localize(seed.instructions, options.language),
    stimulus: seed.stimulus,
    questions: seed.questions.map((question, index) => {
      const id = `q${index + 1}`;
      const explanation = localize(question.explanation, options.language);
      if (question.kind === "choice") return { kind: "choice", id, prompt: question.prompt, choices: question.choices, answer: question.answer, explanation };
      if (question.kind === "short_answer") return { kind: "short_answer", id, prompt: question.prompt, acceptedAnswers: question.acceptedAnswers, explanation };
      return { kind: "ordering", id, prompt: question.prompt, fragments: question.fragments, answer: question.answer, explanation };
    }),
    openTask: seed.openTask,
    glossary: seed.glossary.map(({ term, explanation }) => ({ term, explanation: localize(explanation, options.language) })),
    targetSkills: seed.targetSkills,
    evidenceIds: options.evidenceIds,
    durationMinutes: options.durationMinutes,
  };
}
