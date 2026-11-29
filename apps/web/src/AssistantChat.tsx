import type { LearnerPracticeSet, LearningPlan, SupportLanguage } from "@growfun/domain";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, LEARNER_ID } from "./api";
import type { UiText } from "./i18n";

type PlanReply = LearningPlan & { offersOfficialSet: boolean };
type Turn = { role: "learner" | "assistant"; content: string; plan?: PlanReply };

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
  floating: boolean;
  onPracticeSet: (set: LearnerPracticeSet) => void;
}) {
  const { text, supportLanguage, floating } = props;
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

  async function send() {
    const prompt = input.trim();
    if (busy || prompt.length < 2) return;
    const minutes = Number(prompt.match(/(\d+)\s*(?:分钟|min)/i)?.[1] ?? 10);
    const history = turns.slice(-8).map((turn) => ({
      role: turn.role === "learner" ? ("user" as const) : ("assistant" as const),
      content: (turn.plan?.draft ? `${turn.content}\n${JSON.stringify(turn.plan.draft)}` : turn.content).slice(0, 2000),
    }));
    setTurns((current) => [...current, { role: "learner", content: prompt }]);
    setInput("");
    setError(null);
    setBusy(text.planning);
    try {
      const plan = await api.plan({
        learnerId: LEARNER_ID, prompt, minutesAvailable: Math.min(30, Math.max(5, minutes)), messages: history,
      });
      setTurns((current) => [...current, { role: "assistant", content: plan.message, plan }]);
    } catch (reason) {
      setError(reason instanceof ApiError ? `${text.planFailed} (${reason.message})` : text.apiError);
      setInput(prompt);
    } finally {
      setBusy(null);
    }
  }

  async function practice(planId: string, source: "generated" | "official") {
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
          {floating ? null : <small>{text.assistantLead}</small>}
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
                      <button className="primary" type="button" disabled={Boolean(busy)} onClick={() => void practice(turn.plan!.id, "generated")}>{text.generateFromPlan}</button>
                      {turn.plan.offersOfficialSet ? (
                        <button className="secondary" type="button" disabled={Boolean(busy)} onClick={() => void practice(turn.plan!.id, "official")}>{text.officialSet}</button>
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
              placeholder={text.assistantPlaceholder}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <button className="primary" type="submit" disabled={Boolean(busy) || input.trim().length < 2}>{text.send}</button>
          </form>
        </>
      )}
    </section>
  );
}
