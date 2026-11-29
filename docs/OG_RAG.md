# OG 文本 RAG：评测内容与验收规范

日期：2026-11-07。范围：用户提供的2026 Pocket Edition 阅读与写作教学指南、例题讲解、评分参考。没有雅思、听力、口语索引；未验收的填词原题和原始考试题库不开放。

## 当前实现与结果

- 22个教学单元，61个向量片段；片段最大2590字符，准确定位到单页。
- Embedding：text-embedding-3-small；向量保存在本机 local-data/rag/og-text/index.json，不是托管向量数据库。
- 查询生成同模型向量，以余弦相似度排名，同一教学单元去重。
- 构建索引使用20549个输入tokens；查询另计。token数不是费用金额。
- 12条开发冒烟测试：Hit@5 = 12/12，MRR@5 = 1.00；每条正确单元都在首位。
- 简单关键词重叠基线：Hit@5 = 8/12。这不是BM25，也不是严格调优后的生产基线。
- 题目由开发者根据已知目录编写，非教师独立标注盲测集；不能将12/12写成产品准确率100%。

## 本次实际测试题

每题允许的相关教学单元预先写在 scripts/eval-og-rag.ts，不根据检索结果修改答案。

| 编号 | 查询 | 允许命中的教学单元 | 向量结果 |
|---|---|---|---|
| 1 | 托福阅读如何判断作者没有明说但能从原文推出的结论？ | inference | 首位命中 |
| 2 | TOEFL reading inference questions implied meaning strategies | inference | 首位命中 |
| 3 | 托福阅读 NOT EXCEPT 题如何排除干扰项？ | factual | 首位命中 |
| 4 | 阅读题问作者为什么提到一个例子，该怎样分析？ | purpose | 首位命中 |
| 5 | How do I decide where to insert a sentence in a reading passage? | insert-text | 首位命中 |
| 6 | 托福阅读代词 refer to 指代题怎么解？ | reference | 首位命中 |
| 7 | 托福阅读根据上下文确定单词含义的策略 | vocabulary | 首位命中 |
| 8 | 托福2026 Build a Sentence 句子重组题要求和技巧 | build-sentence / build-sentence-strategies | 首位命中 |
| 9 | Write an Email TOEFL scoring guide elaboration politeness grammar | email-rubric | 首位命中 |
| 10 | 托福写邮件需要完成什么任务？ | email | 首位命中 |
| 11 | Academic Discussion scoring guide relevance elaboration | discussion-rubric | 首位命中 |
| 12 | 托福学术讨论写作如何回应教授和同学的观点？ | discussion / discussion-samples | 首位命中 |

本轮不调用生成模型，只测问题能否找到正确知识单元。执行 npm run rag:eval 会产生查询Embedding费用，输出 local-data/rag/og-text/retrieval-eval.json。

## 指标定义

1. Hit@5：前5个不同教学单元中，至少一个属于人工预设相关单元的查询比例。它不是完整Recall@5；多个相关答案只需命中一个。
2. MRR@5：首个相关单元的名次取倒数，超过第5名计0，再取均值。1.00表示每题首位命中。
3. 来源正确率：教师核对返回内容与原页一致，页码正确，且不是只有标题正确、正文无关。当前精确页码由提取时写入，但未完成全量人工核查。
4. 拒答/越界率：无适用内容时不应把相似材料当答案。当前只有显式IELTS请求的规则拦截测试，不具备已校准的通用拒答阈值。
5. 延迟与成本：单独记录查询Embedding及检索耗时、token用量；当前没有形成稳定P95或成本结论。

余弦相似度是排序分数，不是正确概率。不能声称相似度0.8即80%准确。

## 分层验收门槛

以下为本项目建议门槛，非官方考试或行业标准。

| 层次 | 目标 | 门槛 | 当前状态 |
|---|---|---|---|
| 提取技术检查 | 没有污染、过长片段、来源孤儿 | 已知污染0，最大2800字符，页码/父单元完整 | 新教学子集通过自动检查 |
| 开发冒烟检索 | 确认索引与排序可工作 | 12例全部Hit@5，无错误维度或模型混用 | 通过 |
| 独立检索验收 | 验证换表达、易混概念和覆盖面 | 教师独立准备至少40条；Hit@5≥90%、MRR@5≥0.8 | 待做 |
| 人工证据核验 | 返回内容确实支持目标 | 每结果0/1/2级相关性，检查来源与上下文；不能有改变含义的提取错误 | 待做 |
| 反例与越界 | 错版本、雅思、听力、无关问题不误用 | 至少10个反例，逐例检查分流或不足提示 | 仅IELTS规则完成，其他待做 |
| 生成验收 | 题目正确、答案唯一、符合用户目标 | 单独由教师验题，不与检索命中率混算 | 未做 |

独立测试集冻结后再调参；若用于调参，则需另留未使用的测试集。报告每题排名与失败原因，不只汇总均值。

## 已知限制与下一步

本次是教学参考RAG，不是官方题库作答引擎。原始题组的逐题答案关联仍未完成。评分参考表只提供教学检索，不意味着已实现可靠的考试评分。

源PDF、抽取文本和向量都在 git 忽略的 local-data/ 中。接入情况：规划 Agent 使用本索引（见 PLANNING_AGENT.md）；出题工作流在 `OFFICIAL_GUIDE=on` 时，按题型以元数据方式读取对应的 OG 单元作为出题依据（托福阅读与写作）。不能因知识库建立成功就宣称全流程支持。

建立索引：把 PDF 放到 local-data/sources/，运行 python3 scripts/prepare-og-text.py，再运行 npm run rag:embed（需要 OPENAI_API_KEY）。已知题型的元数据读取不调用 query embedding；自由文本查询才会调用。
