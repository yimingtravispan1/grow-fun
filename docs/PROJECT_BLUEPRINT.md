# Project Blueprint

Status: Draft v0.6
Last updated: 2026-12-07
Purpose: Single source of truth for product and engineering decisions

## 1. Product intent

GrowFun is an **exam-prep agent for IELTS and TOEFL iBT candidates**. Chinese-speaking candidates are the launch audience. The product works as a loop:

1. **Know the learner.** RAG over exam-prep knowledge and the ETS Official Guide, plus learner memory (code-written practice and assessment events), builds each learner's background and progress.
2. **Follow the teacher.** A teacher uploads courseware that sets goals, homework and the study plan. Teacher input is a constraint: the agent may not override it.
3. **Decide what to practise.** Given the learner's prompt and that context, an LLM decides whether to retrieve items from the question bank or generate new ones, and produces items that meet the teacher's requirements. Code validates items, keeps answer keys server-side, grades and publishes.
4. **Interact in English throughout.** During practice the learner can ask about vocabulary, grammar or the current item, or practise speaking with an examiner, in a chat that floats over the exam-format practice view.
5. **Close the loop.** Grading and assessment results are written back to learner memory and shape the next decision.

**Side task.** Basic English conversation practice (the original children's listening/speaking idea, now the `language_helper` interaction mode) is kept as a side task. It shares contracts with the core product but does not drive priorities or architecture.

The earlier parent-guided children's pronunciation product has been retired from this codebase.

Known constraints:

- The demo must work offline (memory providers) and with OpenAI or OpenAI-compatible open-source models.
- Every third-party dependency stays behind an application-owned interface.
- No official test content is reproduced, and no estimate is presented as an official score.

Exam-prep demand, the teacher-driven workflow, target segment, pricing and the effect of feedback on real exam outcomes are unvalidated. See `FOUNDER_VALIDATION.md`. The target architecture for the assistant (knowledge layers, learner memory, agent orchestration, chat-first UI) is in `ARCHITECTURE.md`.

## 2. Product principles

1. Practise the real task format; feedback must map to the exam's scoring criteria.
2. Show evidence: every band estimate quotes the learner's own response, and every generated set shows its sources.
3. Never fake precision. Criteria without a calibrated assessor are `not_assessed`, and every estimate carries a disclaimer and confidence.
4. Explanations in the learner's language; target content in English.
5. Deterministic code owns correctness gates, retries, publishing and session limits; models propose.
6. Every provider sits behind a port, so models, retrieval and storage can be swapped.
7. Teacher intent outranks model judgement. Goals, homework and plans set by the teacher constrain planning and item selection.
8. Learner memory records only what happened. Code writes events; models may read them but never write conclusions about ability.
9. Documentation changes with the product.

## 3. Scope

### Included now

- Exam and task catalog for IELTS (7 task types) and TOEFL iBT 2026 (12 task types)
- Practice-set generation with exam-scoped RAG, deterministic validation, novelty checks and conditional review
- Server-side objective grading; answer keys never sent before submission
- Criterion-based writing and speaking (transcript) assessment with band estimates, evidence, corrections and next steps
- Deterministic TOEFL Listen and Repeat scoring
- Bounded multi-turn interactions: mock speaking interview; language helper (side task)
- Learner memory: append-only history (objective results, assessments, completed interactions) merged with a teacher seed file into a learner brief
- Assistant chat with a turn router, knowledge Q&A and an in-practice item tutor
- TOEFL Reading planning agent and one local ETS official item set
- Support languages `zh-CN` (default) and `en`, extensible by catalog
- Web client with system-voice listening playback and browser dictation for speaking transcripts

### Core loop, not yet built (next)

- Teacher courseware upload and parsing into goals, homework and plan proposals, with teacher confirmation and versioning
- Homework assignments with due dates and completion tracking
- LLM retrieve-or-generate decision (today the learner picks the source when confirming a plan)
- A structured question bank large enough for retrieval to be a real option
- Planning beyond TOEFL Reading

### Excluded until validated

- Acoustic pronunciation/delivery scoring (needs a calibrated provider and an evaluation set)
- Full-length timed mock exams and adaptive test simulation
- Persistent accounts and multi-learner isolation (required before any multi-user pilot)
- Payments, teacher marketplace and human-marker workflows
- Expanding the basic English conversation side task into its own track
- Native mobile client (removed 2026-11-28; web first)

## 4. Provisional journeys

### Teacher

1. *(Future)* Teacher uploads courseware (handouts, vocabulary lists, slides) for a course or a learner.
2. System extracts objectives, vocabulary and task types, and proposes goals, homework and a study plan.
3. Teacher edits and publishes. Published versions become constraints for the agent; drafts are ignored.
4. *(Future)* Teacher reviews learner progress and adjusts.

Today step 1–3 are simulated by `apps/api/src/data/learning-context.json` (`teacherMaterials` with objectives, vocabulary, version and `published`/`draft` status).

### Learner

1. Learner tells the assistant what they want to practise, or opens assigned homework *(future)*.
2. Assistant builds context: teacher constraints, learner brief, retrieved guidance.
3. Assistant proposes a plan; the learner confirms or adjusts.
4. System retrieves items from the bank or generates original items (today the learner picks; target: the LLM decides, code validates).
5. Learner practises in the exam-format view, asking the floating assistant about English or the current item at any time.
6. Code grades objective items; the assessor estimates writing/speaking criteria; results are written to learner memory.
7. Next session's plan and item choice use the updated progress.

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
- `TeacherMaterial` (today, seed file) / `Courseware` (future upload): course, learner scope, title, content, vocabulary, objectives, version, `published`/`draft`
- `StudyGoal` *(future)*: target exam/score/date and skill objectives set or approved by the teacher
- `Assignment` *(future)*: homework derived from courseware: task types, item source constraints, due date, status
- `LearningEvent`: append-only, code-written: objective result, assessment, completed interaction, plan confirmation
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
- **Retrieve or generate.** Target: one structured decision call that receives the learner prompt, teacher constraints, learner brief and bank availability, and returns `retrieve` (with filters) or `generate` (with a `PracticeSetRequest`). Code checks the decision against teacher constraints and falls back to generation when the bank has no match.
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
- `POST /v1/assistant/turns`: one assistant chat turn (router → knowledge answer, planning, item tutor, or fixed reply)
- `POST /v1/feedback`: was this output helpful?

Future: courseware upload, teacher goals/assignments, and learner homework endpoints, added with the teacher workspace milestone.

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

1. **Teacher input.** Courseware upload and parsing; teacher-confirmed goals, homework and plan; versioning. Replace the seed file behind the existing context port.
2. **Retrieve-or-generate decision.** Structured question bank with filters; LLM decision step in front of the practice orchestrator; teacher-constraint checks.
3. **Persistence and identity.** Accounts, persisted sets/plans/sessions, per-learner isolation, deletion. Required before a multi-user pilot.
4. **Coverage and quality.** Planning beyond TOEFL Reading; expert review of knowledge and items; assessment calibration sets; labelled evals for routing, planning, generation and assessment.
5. **Speaking.** Evaluate speech-to-text and pronunciation providers against a labelled set before enabling any audio criterion.
6. **Side task.** Maintain basic English conversation; expand only if validation shows demand.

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
7. Courseware formats to accept first (PDF, slides, plain text) and how much the teacher must confirm before the agent acts
8. Whether the LLM or the learner has the final say when the retrieve-or-generate decision and the learner's stated wish disagree (teacher constraints always win)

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
| 2026-12-07 | Reframe the core as an exam-prep agent: learner background/progress from RAG + memory, teacher courseware sets goals/homework/plan, an LLM decides retrieve-or-generate from prompt + context, English interaction throughout; basic English conversation becomes a side task | Founder direction; makes the teacher the source of constraints and item selection an explicit agent decision | Teacher interviews show teachers will not upload courseware, or learners ignore teacher-set plans |
