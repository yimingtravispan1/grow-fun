import type { LearnerPracticeSet, PracticeSetRequestInput, SupportLanguage } from "@growfun/domain";
import { supportLanguageCatalog, supportLanguageIds } from "@growfun/domain";
import { useState } from "react";
import { ApiError, api } from "./api";
import { uiText } from "./i18n";
import { AssistantChat } from "./AssistantChat";
import { InteractionPanel } from "./InteractionPanel";
import { PracticeSetup } from "./PracticeSetup";
import { PracticeSetView } from "./PracticeSetView";

type Tab = "assistant" | "practice" | "interact";

function initialLanguage(): SupportLanguage {
  try {
    const stored = localStorage.getItem("growfun.supportLanguage");
    if (stored && (supportLanguageIds as readonly string[]).includes(stored)) return stored as SupportLanguage;
  } catch {
    // Storage may be unavailable; fall back to the default.
  }
  return "zh-CN";
}

export default function App() {
  const [supportLanguage, setSupportLanguage] = useState<SupportLanguage>(initialLanguage);
  const [tab, setTab] = useState<Tab>("assistant");
  const [set, setSetState] = useState<LearnerPracticeSet | null>(null);
  // The item the learner is working on; the floating assistant discusses this one.
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = uiText(supportLanguage);

  function setSet(next: LearnerPracticeSet | null) {
    setSetState(next);
    setActiveItemId(next?.items[0]?.id ?? null);
  }

  function focusItem(itemId: string) {
    setActiveItemId(itemId);
    document.getElementById(`item-${itemId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function advance() {
    if (!set) return;
    const index = set.items.findIndex(({ id }) => id === activeItemId);
    const next = set.items[index + 1];
    if (next) focusItem(next.id);
  }

  async function generate(request: PracticeSetRequestInput) {
    setBusy(true);
    setError(null);
    try {
      setSet(await api.generateSet(request));
    } catch (reason) {
      if (reason instanceof ApiError) setError(`${text.generationFailed}: ${reason.message}`);
      else setError(text.apiError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true" />
          <strong>GrowFun</strong>
          <small>{text.brandTagline}</small>
        </div>
        <nav className="tabs">
          {(["assistant", "practice", "interact"] as const).map((id) => (
            <button key={id} className={tab === id && !set ? "active" : ""} onClick={() => { setTab(id); setSet(null); }}>
              {id === "assistant" ? text.tabAssistant : id === "practice" ? text.tabPractice : text.tabInteract}
            </button>
          ))}
        </nav>
        <label className="language">
          <span>{text.supportLanguage}</span>
          <select
            value={supportLanguage}
            onChange={(event) => {
              const next = event.target.value as SupportLanguage;
              setSupportLanguage(next);
              try {
                localStorage.setItem("growfun.supportLanguage", next);
              } catch {
                // Ignore storage failures.
              }
            }}
          >
            {supportLanguageIds.map((id) => (
              <option key={id} value={id}>
                {supportLanguageCatalog[id].nativeName}
              </option>
            ))}
          </select>
        </label>
      </header>

      <main>
        {set ? (
          <PracticeSetView set={set} text={uiText(set.request.supportLanguage)} activeItemId={activeItemId} onActivateItem={setActiveItemId} onReset={() => setSet(null)} />
        ) : null}
        {!set && tab === "practice" ? (
          <PracticeSetup key={supportLanguage} text={text} supportLanguage={supportLanguage} busy={busy} error={error} onGenerate={generate} />
        ) : null}
        {!set && tab === "interact" ? <InteractionPanel key={supportLanguage} text={text} supportLanguage={supportLanguage} /> : null}
      </main>

      {/*
        One assistant instance, outside <main> so position: fixed is not trapped by main's
        animation transform: the main view on its tab, a floating panel during practice,
        hidden but alive elsewhere so the conversation survives.
      */}
      <div className={set ? undefined : "assistant-home"} hidden={!set && tab !== "assistant"}>
        <AssistantChat
          key={supportLanguage}
          text={text}
          supportLanguage={supportLanguage}
          practice={set && activeItemId ? { set, itemId: activeItemId } : null}
          onPracticeSet={setSet}
          onAdvance={advance}
          onExitPractice={() => { setSet(null); setTab("assistant"); }}
        />
      </div>
    </div>
  );
}
