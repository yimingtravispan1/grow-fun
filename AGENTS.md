# GrowFun：给 AI 协作者的项目说明

更新日期：2026-12-07
任何模型（Claude、Codex 等）在本仓库动手之前，先读完这一页。

## 一句话

GrowFun 是一个**雅思 / 托福备考 Agent**：用 RAG 和学习记忆建立学生的背景与进度，按老师上传的课件设定目标、作业和学习计划，由 LLM 决定该从题库**找题**还是按要求**出题**，并在整个练习过程中就英语相关内容和学生互动。

## 核心闭环（产品的主线）

```text
老师上传课件 ──► 课件解析 ──► 目标 / 作业 / 计划（老师确认）
                                     │
学生背景与进度 ◄── RAG（备考资料、官方指南）+ 学习记忆（作答事件）
        │                            │
        └──────────► 选题决策（LLM）◄─┘
                       │  输入：老师要求 + 学生上下文 + 学生本轮请求（prompt）
                       ├─ 找题：从题库按题型 / 难度 / 知识点筛选
                       └─ 出题：按要求生成原创题 → 程序校验 → 按需审核
                                     │
                    练习界面（考试形式）+ 浮动助教对话
                       │  过程中可随时问英语问题、问本题讲解
                       ▼
                  程序判分 / 评估 ──► 写入学习记忆 ──► 更新进度，影响下一次决策
```

四个部分缺一不可：

1. **学生背景与进度**：由 RAG（备考资料、ETS 官方指南）和学习记忆（程序写入的作答 / 评估事件）构建，形成每轮注入的“学习者简报”。
2. **老师课件 → 目标 / 作业 / 计划**：老师是约束的来源，优先级高于模型自己的判断。
3. **LLM 选题决策**：根据 prompt + context 决定找题还是出题，产出符合老师要求的题；正确性、答案键、发布由程序把关。
4. **过程中的英语互动**：查词、语法、题目讲解、口语考官等，都围绕当前备考任务。

## 支线任务（不要当主线做）

**基础英语对话练习**（早期的少儿听说 / 日常对话，以及现在的 `language_helper` 对话模式）已降为支线。可以保留和维护，但：

- 新功能优先服务上面的核心闭环；
- 不要为了支线改动核心契约（题型目录、判分、学习记忆、选题决策）；
- 不要把旧的少儿发音产品重新引回代码库（已于 2026-11-19 退役）。

## 现在做到哪了（2026-12-07）

| 核心能力 | 状态 | 代码位置 |
|---|---|---|
| 学生背景与进度 | 部分完成：学习事件写入 JSONL，合并老师种子数据生成学习者简报 | `apps/api/src/learner/`、`apps/api/src/context/` |
| RAG | 部分完成：内置备考资料 + 本机 OG 索引 + 组合检索 | `apps/api/src/knowledge/` |
| 老师课件上传与解析 | **未实现**：目前只有手写的 `teacherMaterials` 种子 JSON（含目标、词表、版本、发布状态） | `apps/api/src/data/learning-context.json` |
| 目标 / 作业 / 计划 | 计划部分完成（规划 Agent，仅托福阅读，由学生发起）；作业和老师设定目标**未实现** | `apps/api/src/planning/` |
| 选题决策（找题 vs 出题） | 部分完成：出题工作流覆盖 19 种题型；题库只有一组官方填词；“找还是出”目前由学生在确认计划时选，**还不是 LLM 决策** | `apps/api/src/practice/`、`planning/plan-practice.ts` |
| 英语互动 | 已完成第一版：对话轮次路由、知识问答、练习中题目讲解、口语考官 | `apps/api/src/assistant/`、`apps/api/src/interaction/` |
| 支线：基础英语对话 | 保留 `language_helper` 模式 | `packages/domain/src/interaction.ts` |

## 必读顺序

1. 本文件
2. [README.md](README.md)：运行方法与仓库结构
3. [docs/PROJECT_BLUEPRINT.md](docs/PROJECT_BLUEPRINT.md)：产品范围、数据模型、决策记录
4. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：目标架构、Agent 编排、路线图
5. [docs/ROADMAP.md](docs/ROADMAP.md)：从 Demo 到可盈利平台的实现顺序
6. [docs/TODO.md](docs/TODO.md)：当前优先级
7. 按需：[PRACTICE_WORKFLOW](docs/PRACTICE_WORKFLOW.md)、[PLANNING_AGENT](docs/PLANNING_AGENT.md)、[OG_RAG](docs/OG_RAG.md)、[ACCEPTANCE](docs/ACCEPTANCE.md)、[FOUNDER_VALIDATION](docs/FOUNDER_VALIDATION.md)
8. 工作规则：[CONTRIBUTING_FOR_AI.md](CONTRIBUTING_FOR_AI.md)

## 不能破坏的硬约束

- **代码主控，模型提议。** 路由、重试、校验、发布、判分、会话上限都由 TypeScript 代码决定；不要引入一个“LLM 总管”自由调度其他 Agent。
- **答案键只在服务端。** 客观题由程序判分；答案、解析、范文在提交前不下发。
- **记忆只记真实发生的事。** 学习事件由程序写入，模型不能直接写“学生某项能力弱”之类的结论；模拟数据必须标为 `simulated`。
- **老师优先。** 老师设定的目标、作业和计划是约束，模型的选题和规划不能覆盖它们。
- **版权材料不进 Git。** OG、真题、PDF、学习历史都放在 git 忽略的 `local-data/`。
- **不假装精确。** 没有校准过的评分维度标为 `not_assessed`；估分都带免责声明和置信度。
- **供应商在接口后面。** `packages/domain` 不依赖任何 SDK；具体实现只在 `apps/api/src/wiring.ts` 选择。
- **memory 模式必须能跑。** 每个能力都有确定性实现，测试不调用付费服务。
