# 规划 Agent：对话式练习规划

范围：托福 2026 阅读（补全单词、日常阅读、学术阅读，及 8 类细分技能）。雅思以及托福的听力、口语、写作请求会返回 `unsupported`；这些题型可以在「专项练习」里直接选择，或在后续里程碑中扩展（见 ARCHITECTURE.md §6 的 M4）。

在核心闭环中的位置：规划 Agent 把学生的请求和学生上下文变成练习计划，是“选题决策”之前的一步。目标形态里，老师由课件设定的目标、作业和计划是规划的硬约束，计划确认后由 LLM 决定找题还是出题（ARCHITECTURE.md §6 的 M3、M8）；现在老师侧只有种子 JSON，找题 / 出题由学生在确认时选择。

## 流程

```text
学生在助教对话中提出目标
  -> POST /v1/plans
  -> 系统准备：get_capability_map、read_student_context（老师种子数据 + 真实学习记录）
  -> 规划模型：search_og（OG 元数据检索）→ submit_plan（严格契约）
  -> 服务端校验并绑定 OG 引用，生成可读的计划
  -> 学生确认：POST /v1/plans/:planId/practice-set
       source=generated  → 计划转为标准 PracticeSetRequest → 出题工作流（见 PRACTICE_WORKFLOW.md）
       source=official   → 本机 ETS 官方填词，包装成 PracticeSet（仅本机连接可用）
  -> 作答 / 批改结果写入学习历史，下次规划可以引用
```

## 配置

- `PLANNING_PROVIDER=memory`（默认）：规则演示，不调用模型，只用 OG 元数据，页面会标明。
- `PLANNING_PROVIDER=openai`：需要 `OPENAI_API_KEY`，模型取 `OPENAI_PLANNING_MODEL`，未设置时用 `OPENAI_MODEL`。
- `PLANNING_PROVIDER=qwen`：通过阿里云百炼的 OpenAI 兼容接口调用，需要 `QWEN_API_KEY`、`QWEN_BASE_URL`（必须是 https，且与 Key 同地区）、`QWEN_MODEL`（建议 qwen-plus）。调用参数为 `tool_choice=auto`、`enable_thinking=false`。目前只有模拟传输测试，尚未用真实密钥验收。
- OG 索引放在 `local-data/rag/og-text/`，建立方法见 OG_RAG.md。

## 受限执行

- 固定的准备步骤由系统执行，每个请求只读取一次，不占用模型的决策轮次。
- 模型最多做 5 轮决策、2 次检索；每次调用 60 秒超时，不自动重试。
- 工具按阶段收窄：还没检索时只提供 `search_og`；所需指南都已拿到时只提供 `submit_plan`。
- `submit_plan` 只接收题型、技能、题量、时长和学习记录 ID，**不接收**标题、说明或引用 ID。服务端会拒绝以下情况：未知的记录 ID、未检索过的指南、在没有真实记录时要求个性化规划、超出时长、替换掉学生明确指定的目标。
- `personalized` 只表示“参考了已保存的真实记录来安排练习”，不代表能力诊断。模拟记录始终会标明是模拟数据。

## 学生上下文

`read_student_context` 读取的是 `learner/learner-context.ts` 合并后的结果：

- 老师种子数据（`apps/api/src/data/learning-context.json`）：教师材料和模拟记录，均标为 `simulated`；
- 学习历史中派生出的真实记录：客观题正确率、写作 / 口语估分。每个知识点只保留最新结果，最多 20 条。

学习历史保存在 `local-data/learners/<learnerId>.jsonl`，可以用 `LEARNER_HISTORY=memory` 改为只存内存。前端目前写死为 `demo-toefl`；正式上线前必须改为由服务端根据登录身份确定学生。

## 官方题库

`local-data/question-bank/ets-practice-1-reading-module-1.json` 存放 Practice Test 1 阅读 Module 1 第 1–10 题（补全单词），对应 PDF 第 4 页（题目）和第 13 页（答案）。

- 题目原文不改写，也不经过模型；答案键只留在服务端，学生提交后才返回正确答案。
- 只有包含“10 空补全单词”的计划才会提供这个选项；只接受本机连接（非本机请求返回 403）。
- 题库和 PDF 都不提交到 Git，也不用于公开分发。

## 验收

- 工程检查：`npm run typecheck`、`npm test`、`npm run build:web`。
- 真实模型验收（会消耗额度）：先重启 API，再运行 `node --import tsx scripts/accept-planning-api.ts`，结果写入 `local-data/rag/planning-acceptance/<时间戳>/`。
- Qwen 对照测试：`PLANNING_TEST_PROVIDER=qwen node --env-file=.env --import tsx scripts/test-planning-live.ts`。
- 工程契约验收通过，不等于教学效果通过教师评审；本模块不预测官方成绩。

参考文档：
- https://docs.modelstudio.console.alibabacloud.com/en/model-studio/qwen-function-calling
- https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url
