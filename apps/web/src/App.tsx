import type { LearnerPracticeSet, PracticeSetRequestInput, SupportLanguage } from "@growfun/domain";
import { supportLanguageCatalog, supportLanguageIds } from "@growfun/domain";
import { useState } from "react";
import { ApiError, api } from "./api";
import { uiText } from "./i18n";
import { InteractionPanel } from "./InteractionPanel";
import { PracticeSetup } from "./PracticeSetup";
import { PracticeSetView } from "./PracticeSetView";

type Tab = "practice" | "interact";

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
  const [tab, setTab] = useState<Tab>("practice");
  const [set, setSet] = useState<LearnerPracticeSet | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = uiText(supportLanguage);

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
          <span className="mark">G</span>
          <div>
            <strong>GrowFun</strong>
            <small>{text.brandTagline}</small>
          </div>
        </div>
        <nav className="tabs">
          {(["practice", "interact"] as const).map((id) => (
            <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
              {id === "practice" ? text.tabPractice : text.tabInteract}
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
        {tab === "practice" &&
          (set ? (
            <PracticeSetView set={set} text={uiText(set.request.supportLanguage)} onReset={() => setSet(null)} />
          ) : (
            <PracticeSetup key={supportLanguage} text={text} supportLanguage={supportLanguage} busy={busy} error={error} onGenerate={generate} />
          ))}
        {tab === "interact" && <InteractionPanel key={supportLanguage} text={text} supportLanguage={supportLanguage} />}
      </main>
    </div>
  );
}
