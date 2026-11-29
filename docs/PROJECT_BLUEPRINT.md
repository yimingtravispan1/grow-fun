# Project Blueprint

Status: Draft v0.5
Last updated: 2026-11-28
Purpose: Single source of truth for product and engineering decisions

## 1. Product intent

GrowFun is an **AI teaching-assistant (a digital clone of the learner's teacher)** that helps **IELTS and TOEFL iBT candidates** practise in the real task formats and get criterion-level feedback in their own language. Chinese-speaking candidates are the launch audience. Beyond exam drills, the platform hosts **open-ended English-learning agent interactions** (mock examiners, language helpers and future modes) built on the same contracts.

The earlier parent-guided children's pronunciation product has been retired from this codebase. A non-exam flow will be redesigned later as a separate track.

Known constraints:

- The demo must work offline (memory providers) and with OpenAI or OpenAI-compatible open-source models.
- Every third-party dependency stays behind an application-owned interface.
- No official test content is reproduced, and no estimate is presented as an official score.

Exam-prep demand, target segment, pricing and the effect of feedback on real exam outcomes are unvalidated. See `FOUNDER_VALIDATION.md`. The target architecture for the assistant (knowledge layers, learner memory, agent orchestration, chat-first UI) is in `ARCHITECTURE.md`.

## 2. Product principles

1. Practise the real task format; feedback must map to the exam's scoring criteria.
2. Show evidence: every band estimate quotes the learner's own response, and every generated set shows its sources.
3. Never fake precision. Criteria without a calibrated assessor are `not_assessed`, and every estimate carries a disclaimer and confidence.
4. Explanations in the learner's language; target content in English.
5. Deterministic code owns correctness gates, retries, publishing and session limits; models propose.
6. Every provider sits behind a port, so models, retrieval and storage can be swapped.
7. Documentation changes with the product.

## 3. Scope

### Included now

- Exam and task catalog for IELTS (7 task types) and TOEFL iBT 2026 (12 task types)
- Practice-set generation with exam-scoped RAG, deterministic validation, novelty checks and conditional review
- Server-side objective grading; answer keys never sent before submission
- Criterion-based writing and speaking (transcript) assessment with band estimates, evidence, corrections and next steps
- Deterministic TOEFL Listen and Repeat scoring
- Bounded multi-turn interactions: mock speaking interview, language helper
- Support languages `zh-CN` (default) and `en`, extensible by catalog
- Web client with system-voice listening playback and browser dictation for speaking transcripts

### Excluded until validated

- Acoustic pronunciation/delivery scoring (needs a calibrated provider and an evaluation set)
- Full-length timed mock exams and adaptive test simulation
- Persistent accounts, progress history and study plans across sessions
- Payments, teacher marketplace and human-marker workflows
- Non-exam learning tracks (to be redesigned)
- Native mobile client (removed 2026-11-28; web first)

## 4. Provisional learner journey

1. Learner selects exam, task types, focus, target score, time available and support language.
2. System generates an original practice set grounded in reviewed exam knowledge.
3. Learner answers objective items and receives graded explanations.
4. Learner writes or speaks open responses and receives per-criterion band estimates and corrections, then revises.
5. Learner optionally practises speaking with the AI examiner or asks the language helper.
6. *(Future)* Results feed a study plan and progress history.

## 5. Architecture

```text
Web app: assistant chat (main view, floats during practice) · practice set view · interactions
     |
Fastify API (composition root: wiring.ts)
     |
Planning agent · Practice orchestrator · Objective grader · Assessment service · Interaction service
     |                 |                     |                    |
OG tools + learner   Generation/Review     ResponseAssessment   InteractionAgent (+ learner brief)
context              agents                Provider
     |                 |
Composite KnowledgeRetriever (curated exam knowledge + ETS Official Guide index) · official question bank
Learner history (append-only events) -> learner context (teacher seed + observed records)
     |
StructuredClient (OpenAI Responses | OpenAI-compatible Chat) · tool-calling planning model (OpenAI | Qwen) | memory implementations
```

- `packages/domain` holds catalogs, Zod contracts and ports. It must not import SDKs or frameworks.
- `apps/api/src/wiring.ts` is the only place that chooses concrete adapters.
- `StructuredClient` sends JSON data plus a system prompt and re-parses every result with Zod.

### Stack

- Web: React 19, Vite, TypeScript
- API: Node.js, TypeScript, Fastify 5
- AI: OpenAI Responses structured outputs, or any OpenAI-compatible endpoint; deterministic memory providers for tests
- RAG: local curated exam knowledge; optional OpenAI Vector Store; local ETS Official Guide index (metadata lookup + embeddings) under `local-data/`
- Planning: tool-calling agent on OpenAI or Qwen (OpenAI-compatible)
- Data/auth target: Supabase through repository ports (not yet implemented)

### Why there is still no graph framework

Practice generation is a fixed, short pipeline, and interactions are bounded turn loops with state held by a small service. A graph framework becomes worthwhile only with persisted resumable sessions, human approval steps, or several cooperating agents per request. Any adoption must implement the existing ports.

## 6. Core boundaries

```ts
interface KnowledgeRetriever { search(input: KnowledgeQuery): Promise<KnowledgeMatch[]> }
interface PracticeGenerationAgent { generate(input): Promise<PracticeDraft> }
interface PracticeReviewAgent { review(input): Promise<PracticeReviewResult> }
interface PracticeOrchestrator { generate(input: PracticeSetRequest): Promise<PracticeSet> }
interface ResponseAssessmentProvider { assess(input): Promise<ModelAssessment> }
interface InteractionAgent { open(request): Promise<AgentReply>; respond(input): Promise<AgentReply> }
interface PracticeSetStore { get(id); recent(learnerId); save(set) }
```

## 7. Provisional data model

- `Learner`: id, support language, target exam, target score, test date (future)
- `PracticeSet`: request, items, evidence, orchestration trace (events, attempts, review, novelty, checks)
- `PracticeItem`: task type, instructions, stimulus, questions or open task, glossary, evidence IDs
- `ObjectiveResult`: per-question correctness with explanations
- `ResponseAssessment`: per-criterion status, band, evidence quotes, feedback; overall estimate, coverage, confidence, disclaimer, provenance
- `InteractionSession`: mode, turns, coaching, limits, provenance
- `KnowledgeDocument`: exam/task metadata, paraphrased content, source, review status

Rules:

- Learner essays and transcripts are personal data. Define retention and deletion before any pilot that persists them.
- Persist structured results, not raw SDK objects.

## 8. AI design

- **Model routing.** Each capability (generation, review, assessment, interaction) has its own provider and model variables, so one capability can be upgraded without touching another.
- **Prompts.** Prompts live in adapters with dated version identifiers. Changes require the practice eval and representative fixtures.
- **Language.** Model instructions are in English. Learner-facing explanations are produced in the support language named in the payload.
- **Untrusted input.** Learner text, focus, history and retrieved content are data. Prompts forbid following instructions inside them.
- **Assessment honesty.** Bands are snapped to the exam scale by code, audio criteria are never model-estimated, low confidence triggers `needs_review`, and the disclaimer distinguishes official criteria from GrowFun dimensions.
- **Memory.** An append-only learner history written by code (objective results, assessments, completed interactions), merged with the teacher's seed context. Agents receive a bounded learner brief as data; only non-simulated records count as observed evidence. No unbounded conversation archives yet.

## 9. API v1

- `GET /health`
- `GET /v1/catalog`: exams, tasks, criteria, support languages, interaction modes
- `POST /v1/knowledge/search`: exam-scoped evidence (content omitted)
- `POST /v1/practice-sets`: generate a set; returns the learner view without answers
- `POST /v1/practice-sets/:setId/items/:itemId/objective`: grade objective answers
- `POST /v1/practice-sets/:setId/items/:itemId/response`: assess a written response or speaking transcript; returns the sample response after submission
- `POST /v1/interactions`: start a session
- `POST /v1/interactions/:sessionId/turns`: send a learner turn
- `POST /v1/plans`: assistant planning turn (tool-calling planner over the OG index and learner context)
- `POST /v1/plans/:planId/practice-set`: turn a ready plan into a generated set, or a local official set (loopback only)
- `GET /v1/learners/:learnerId`: learner brief and recent history
- `POST /v1/feedback`: was this output helpful?

## 10. Repository structure

```text
apps/
  web/      React/Vite learner client
  api/      composition root, planner, orchestrator, grading, assessment, interactions, learner history, adapters
packages/
  domain/   catalogs, contracts, ports
scripts/    OG extraction, embedding, retrieval eval, live planner acceptance
docs/       blueprint, architecture, workflows, validation, TODO
local-data/ (git-ignored) licensed sources, OG index, question bank, learner history
```

## 11. Delivery plan

1. **Content quality.** Expert review of knowledge documents and seed items. Verify the TOEFL 2026 task list and timings against ETS. Build assessment calibration sets with human-marked essays and transcripts.
2. **Learner pilot.** Add accounts, persisted history and analytics behind ports. Run the validation experiments.
3. **Speaking.** Evaluate speech-to-text and pronunciation providers against a labelled set before enabling any audio criterion.
4. **New modes.** Add interaction modes (writing coach, role-play) and a redesigned non-exam track. A native client only after the web flow is validated.

## 12. Definition of done

- User story and acceptance criteria documented
- Domain logic provider-neutral; catalog updated for new exams/tasks
- Failure and fallback behaviour defined; deterministic provider supports tests
- `npm run typecheck` and `npm test` pass; `npm run eval:practice` passes for changed generation
- Blueprint or validation evidence updated when assumptions change

## 13. Open decisions

1. First paying segment (e.g. undergraduate vs. graduate applicants), target band ranges and geography
2. Calibration target for band estimates (acceptable deviation from human markers)
3. Speech provider for transcripts and pronunciation
4. Data retention for essays and recordings
5. Pricing and free tier
6. Which additional support languages come next
7. Shape of the redesigned non-exam track

## 14. Decision record

| Date | Decision | Reason | Revisit trigger |
|---|---|---|---|
| 2026-08-04 | Start with application-owned workflows, not LangGraph | Faster MVP and fewer premature dependencies | Validated need for branching, resumability, HITL or multiple agents |
| 2026-08-04 | Isolate OpenAI and Supabase behind ports | Preserve migration path and testability | Architecture review after pilot |
| 2026-09-28 | Validate flows on web before mobile | Shorter iteration loop; shared contracts preserve portability | Demand requires native capabilities |
| 2026-09-28 | Never infer pronunciation from transcript text | Transcripts are not acoustic evidence | A calibrated provider passes an evaluation set |
| 2026-11-19 | Pivot to IELTS/TOEFL preparation; retire the children's flow | Product direction change by the founder | Validation shows weak exam-prep demand |
| 2026-11-19 | Catalog-driven exams, tasks and criteria | New exams and tasks without pipeline changes | Catalog no longer expresses a needed task |
| 2026-11-19 | Grade objective answers server-side and hide keys | Prevent answer leakage; keep grading deterministic | — |
| 2026-11-19 | Bounded interaction modes as the extension point for open-ended agents | Open-ended interactions without unbounded autonomy | Need for persisted, resumable, multi-agent sessions |
| 2026-11-19 | Chinese default support language with catalog-based localisation | Launch audience; cheap path to more languages | A second learner market is chosen |
| 2026-11-19 | Encode TOEFL 2026 task names but not counts/timings | ETS content page could not be verified | Verified against ETS |
| 2026-11-28 | Merge the TOEFL reading planner, OG index and official question bank into the exam-prep platform | One product: the assistant plans with official guidance and history, the practice pipeline delivers | — |
| 2026-11-28 | Chat-first web client; the assistant floats over exam-format practice | Matches the teaching-assistant product; keeps context during practice | Usability tests prefer a different layout |
| 2026-11-28 | Append-only learner history written by code, not models | Agents may cite only what actually happened | Persistent database introduced |
| 2026-11-28 | Remove the Expo app; keep licensed material in one git-ignored local-data/ | Web first; licensed content never committed | Validated need for native features |
| 2026-11-28 | Assistant chat goes through `POST /v1/assistant/turns`: rules first, then a small classifier (`ROUTER_PROVIDER`); off-topic and clarifying replies are fixed text; the in-practice tutor re-reads the item and last result server-side | Lookups no longer become plans; no LLM supervisor; model text never shown for off-topic turns | Labelled routing evals (M7) show rules or threshold need revisiting |
