# GrowFun

GrowFun 是面向**雅思 / 托福**考生的**备考 Agent**。

- **了解学生**：用 RAG（备考资料、ETS 官方指南）和学习记忆（每次作答、评估的记录）建立学生的背景与进度。
- **听老师的**：老师传入课件，设定目标、作业和学习计划；这些是 Agent 必须遵守的约束。
- **决定练什么**：LLM 根据学生的请求（prompt）和上下文（老师要求 + 学生进度 + 检索资料），决定从题库找题还是生成原创题，产出符合要求的题目；答案、校验和发布由程序把关。
- **过程中互动**：练习时可以随时就英语内容提问（查词、语法、本题讲解、口语对练），助教对话在考试形式的作答页上浮动。

早期的基础英语对话练习（少儿听说、日常对话）已降为**支线任务**，目前以 `language_helper` 对练模式保留，不是产品主线。

给 AI 协作者的项目说明见 [AGENTS.md](AGENTS.md)；需求、目标架构与 Agent 编排见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 现在能做什么

- **学生背景与进度**：客观题结果、写作 / 口语评估、完成的对练都会写入该学生的历史，和老师种子材料合并成“学习者简报”，供规划、讲解、对练使用。
- **助教对话 → 练习计划**：托福阅读的规划 Agent 通过工具调用检索 ETS 官方指南，读取学生上下文，给出可调整的计划；确认后可以生成原创练习，或做一组本地 ETS 官方填词。
- **出题与找题**：雅思 7 种、托福 2026 12 种题型，按真实格式出题；本机题库目前只有一组官方填词。客观题由服务端程序判分，答案不会下发到浏览器。写作和口语按各评分维度估分，并引用学生原文作为证据。
- **过程中互动**：对话轮次路由把查词 / 知识问答、练习规划、本题讲解、离题分开处理；口语模拟考官会参考学习者简报。
- **支线**：`language_helper` 基础英语对话。

还没有的：老师上传课件与解析、老师设定目标和作业、由 LLM 自动决定“找题还是出题”、登录与多学生隔离。优先级见 [docs/TODO.md](docs/TODO.md)。

## 仓库结构

- `apps/web`：React/Vite 客户端（助教对话、练习界面、对练）
- `apps/api`：Fastify API
  - `assistant/`：对话轮次路由、知识问答、练习中题目讲解
  - `planning/`：规划 Agent，以及计划转练习
  - `practice/`：出题编排、官方题库
  - `assessment/`：判分与评估
  - `interaction/`：对练会话
  - `learner/`：学习历史与学习者上下文
  - `context/`：老师材料与学习记录的读取（目前是种子 JSON，将来接课件上传）
  - `knowledge/`：备考资料、OG、组合检索
  - `wiring.ts`：唯一的组装点
- `packages/domain`：与模型供应商无关的题型目录、Zod 契约与接口
- `scripts/`：OG 文本抽取、向量化、检索评测、规划真实模型验收
- `docs/`：架构、蓝图、流程、OG 评测、验证假设、待办
- `AGENTS.md` / `CLAUDE.md`：给 AI 协作者的项目说明（核心思路、现状、硬约束）
- `local-data/`（git 忽略）：版权材料与私有数据，见下文

## 本地运行（不需要 API key）

```bash
npm install
npm run start:api:memory
```

在另一个终端运行：

```bash
npm run dev:web
```

然后打开 `http://127.0.0.1:5173`。memory 模式使用确定性的种子题和规则；规划显示为“规则演示”。

## 接入真实模型

按能力分别选择提供方，变量含义见 `.env.example`：

| 能力 | 提供方变量 | 可选值 |
|---|---|---|
| 规划 Agent | `PLANNING_PROVIDER` | memory / openai / qwen |
| 出题、审核 | `GENERATION_PROVIDER`、`REVIEW_PROVIDER` | memory / openai / open_source |
| 写作、口语评估 | `ASSESSMENT_PROVIDER` | memory / openai / open_source |
| 对练（考官、支线的基础英语对话） | `INTERACTION_PROVIDER` | memory / openai / open_source |
| 助教对话轮次路由（小模型） | `ROUTER_PROVIDER` | memory / openai / open_source |
| 知识问答、练习中题目讲解 | `TUTOR_PROVIDER`（默认同 `INTERACTION_PROVIDER`） | memory / openai / open_source |

## local-data/

```text
local-data/
  sources/        原始 PDF（OG、Practice Test）
  rag/og-text/    抽取的 OG 单元、片段和向量（npm run rag:embed）
  question-bank/  官方题组（答案键只留在服务端）
  learners/       学习历史（每个学生一个 JSONL 文件）
```

可以用 `LOCAL_DATA_DIR` 改到其他位置。目录里的内容都不进入 Git。官方材料只在本机使用，接口只接受本机连接。

## 检查

```bash
npm run typecheck
npm test
npm run build:web
```

贡献规则见 [CONTRIBUTING_FOR_AI.md](CONTRIBUTING_FOR_AI.md)。
