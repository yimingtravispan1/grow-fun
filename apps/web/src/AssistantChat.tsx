import type { AssistantTurnResponse, LearnerPracticeSet, SupportLanguage } from "@growfun/domain";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { UiText } from "./i18n";

type PlanReply = Extract<AssistantTurnResponse, { kind: "plan" }>["plan"];
type Answer = Extract<AssistantTurnResponse, { kind: "answer" }>;
type Tutor = Extract<AssistantTurnResponse, { kind: "item_tutor" }>;
type Option = Extract<AssistantTurnResponse, { kind: "clarify" }>["options"][number];
type Turn = {
  role: "learner" | "assistant";
  content: string;
  plan?: PlanReply;
  answer?: Pick<Answer, "citations" | "grounded" | "provenance">;
  tutor?: Pick<Tutor, "nextStep" | "isLastItem">;
  options?: Option[];
};

/** The practice item the learner is on, by reference; the server re-reads its content. */
export type OpenPractice = { set: LearnerPracticeSet; itemId: string };

const skillZh: Record<string, string> = {
  factual: "事实理解", vocabulary: "语境词汇", inference: "推断", reference: "指代", purpose: "修辞目的",
  "insert-text": "句子插入", "select-sentence": "选择句子", simplification: "句子简化",
};
const taskZh = { complete_words: "补全单词", daily_life: "日常阅读", academic_passage: "学术阅读" } as const;
const taskEn = { complete_words: "Complete the Words", daily_life: "Read in Daily Life", academic_passage: "Read an Academic Passage" } as const;

/**
 * The teaching-assistant conversation. It is the main view by default and turns
 * into a floating panel while an exam-format practice set is open, keeping its
 * state so the learner can keep talking during practice.
 */
export function AssistantChat(props: {
  text: UiText;
  supportLanguage: SupportLanguage;
  practice: OpenPractice | null;
  onPracticeSet: (set: LearnerPracticeSet) => void;
  /** The tutor decided to move on: focus the next item. */
  onAdvance: () => void;
  onExitPractice: () => void;
}) {
  const { text, supportLanguage, practice } = props;
  const floating = practice !== null;
  const itemIndex = practice ? practice.set.items.findIndex(({ id }) => id === practice.itemId) : -1;
  const zh = supportLanguage === "zh-CN";
  const [turns, setTurns] = useState<Turn[]>([{ role: "assistant", content: text.assistantGreeting }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [turns, busy, error, collapsed]);

  // Entering practice on a narrow screen: start minimised so the questions stay visible.
  useEffect(() => {
    if (floating) setCollapsed(window.matchMedia("(max-width: 640px)").matches);
  }, [floating]);

  async function send(override?: { message: string; intent: Option["intent"] }) {
    const prompt = (override?.message ?? input).trim();
    if (busy || prompt.length < 1) return;
    const messages = turns.slice(-8).map((turn) => ({
      role: turn.role === "learner" ? ("user" as const) : ("assistant" as const),
      content: (turn.plan?.draft ? `${turn.content}\n${JSON.stringify(turn.plan.draft)}` : turn.content).slice(0, 2000),
    }));
    setTurns((current) => [...current, { role: "learner", content: prompt }]);
    if (!override) setInput("");
    setError(null);
    setBusy(text.thinking);
    try {
      const response = await api.assistantTurn({
        message: prompt,
        supportLanguage,
        messages,
        practice: practice ? { setId: practice.set.id, itemId: practice.itemId } : null,
        intentHint: override?.intent ?? null,
      });
      setTurns((current) => [...current, toTurn(response)]);
      if (response.kind === "item_tutor" && response.nextStep === "advance") props.onAdvance();
    } catch (reason) {
      setError(reason instanceof ApiError ? `${text.turnFailed} (${reason.message})` : text.apiError);
      if (!override) setInput(prompt);
    } finally {
      setBusy(null);
    }
  }

  async function startPractice(planId: string, source: "generated" | "official") {
    setError(null);
    setBusy(source === "official" ? text.loadingOfficial : text.generating);
    try {
      props.onPracticeSet(await api.planPracticeSet(planId, source, supportLanguage));
    } catch (reason) {
      setError(reason instanceof ApiError ? `${text.generationFailed} (${reason.message})` : text.apiError);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className={`assistant ${floating ? "floating" : "docked"} ${floating && collapsed ? "collapsed" : ""}`} aria-label={text.assistantTitle}>
      <header className="assistant-head">
        <span className="mark" aria-hidden="true" />
        <div>
          <strong>{text.assistantTitle}</strong>
          {practice && itemIndex >= 0 ? (
            <small>{text.discussing(itemIndex + 1, practice.set.items[itemIndex]!.title)}</small>
          ) : floating ? null : <small>{text.assistantLead}</small>}
        </div>
        {floating ? (
          <button className="ghost" type="button" aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? text.expand : text.collapse}
          </button>
        ) : null}
      </header>

      {floating && collapsed ? null : (
        <>
          <div className="assistant-log" ref={logRef} role="log" aria-live="polite" tabIndex={0}>
            {turns.map((turn, index) => (
              <article className={`turn ${turn.role}`} key={index}>
                <p>{turn.content}</p>
                {turn.answer ? (
                  <div className="answer-meta">
                    <span className="eyebrow">{turn.answer.provenance.modelVersion ? text.answerByModel(turn.answer.provenance.modelVersion) : text.answerByRules}</span>
                    {turn.answer.grounded ? null : <p className="note">{text.notGrounded}</p>}
                    {turn.answer.citations.length > 0 ? (
                      <ul className="citations" aria-label={text.sources}>
                        {turn.answer.citations.map((citation) => (
                          <li key={citation.knowledgeId}>
                            {citation.sourceUrl ? <a href={citation.sourceUrl} target="_blank" rel="noreferrer">{citation.title}</a> : citation.title}
                            <small>{citation.sourceTitle}</small>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
                {turn.options && turn.options.length > 0 ? (
                  <div className="turn-actions">
                    {turn.options.map((option) => (
                      <button key={option.label} className="secondary" type="button" disabled={Boolean(busy)} onClick={() => void send(option)}>{option.label}</button>
                    ))}
                  </div>
                ) : null}
                {turn.tutor && index === turns.length - 1 && practice ? (
                  turn.tutor.nextStep === "offer_continue_or_exit" ? (
                    <div className="turn-actions">
                      {turn.tutor.isLastItem ? null : <button className="secondary" type="button" disabled={Boolean(busy)} onClick={props.onAdvance}>{text.nextItem}</button>}
                      <button className="ghost" type="button" disabled={Boolean(busy)} onClick={props.onExitPractice}>{text.finishPractice}</button>
                    </div>
                  ) : turn.tutor.nextStep === "end_practice" ? (
                    <div className="turn-actions">
                      <button className="secondary" type="button" onClick={props.onExitPractice}>{text.backToAssistant}</button>
                    </div>
                  ) : null
                ) : null}
                {turn.plan?.draft ? (
                  <div className="plan">
                    <span className="eyebrow">{turn.plan.provider === "memory" ? text.planByRules : text.planByAgent(turn.plan.provider)}</span>
                    <h3>{turn.plan.draft.title}</h3>
                    {turn.plan.memoryBasis === "simulated" ? <p className="note">{text.simulatedNotice}</p> : null}
                    <ul>
                      {turn.plan.draft.tasks.map((task, taskIndex) => (
                        <li key={taskIndex}>
                          <strong>
                            {(zh ? taskZh : taskEn)[task.taskType]}
                            {task.skill ? ` · ${zh ? skillZh[task.skill] : task.skill}` : ""}
                          </strong>
                          <span className="mono">{task.questionCount} · {task.minutes} {text.minutesShort}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="plan-actions">
                      <button className="primary" type="button" disabled={Boolean(busy)} onClick={() => void startPractice(turn.plan!.id, "generated")}>{text.generateFromPlan}</button>
                      {turn.plan.offersOfficialSet ? (
                        <button className="secondary" type="button" disabled={Boolean(busy)} onClick={() => void startPractice(turn.plan!.id, "official")}>{text.officialSet}</button>
                      ) : null}
                      <button className="ghost" type="button" disabled={Boolean(busy)} onClick={() => { setInput(text.adjustPrefix); inputRef.current?.focus(); }}>{text.adjustPlan}</button>
                    </div>
                    <details>
                      <summary>{text.planTrace}</summary>
                      {turn.plan.evidence.map((item) => <p key={item.id}>{item.title} · PDF p.{item.pages.join(", ")}</p>)}
                      <p>{turn.plan.execution.model ?? text.noModel} · {turn.plan.execution.modelCalls} calls · {turn.plan.execution.inputTokens}/{turn.plan.execution.outputTokens} tokens</p>
                      {turn.plan.trace.map((step, stepIndex) => <p key={stepIndex}><code>{step.tool}</code> {step.detail}</p>)}
                    </details>
                  </div>
                ) : null}
              </article>
            ))}
            {busy ? <p className="status" role="status">{busy}</p> : null}
            {error ? <p className="error" role="alert">{error}</p> : null}
          </div>
          <form className="assistant-input" onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <textarea
              ref={inputRef}
              aria-label={text.assistantTitle}
              rows={floating ? 1 : 2}
              maxLength={1000}
              value={input}
              disabled={Boolean(busy)}
              placeholder={practice ? text.discussPlaceholder : text.assistantPlaceholder}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <button className="primary" type="submit" disabled={Boolean(busy) || input.trim().length < 1}>{text.send}</button>
          </form>
        </>
      )}
    </section>
  );
}

function toTurn(response: AssistantTurnResponse): Turn {
  switch (response.kind) {
    case "plan":
      return { role: "assistant", content: response.plan.message, plan: response.plan };
    case "answer":
      return { role: "assistant", content: response.reply, answer: { citations: response.citations, grounded: response.grounded, provenance: response.provenance } };
    case "item_tutor":
      return { role: "assistant", content: response.reply, tutor: { nextStep: response.nextStep, isLastItem: response.isLastItem } };
    case "clarify":
      return { role: "assistant", content: response.reply, options: response.options };
    case "redirect":
      return { role: "assistant", content: response.reply };
  }
}
