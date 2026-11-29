import type { UiText } from "./i18n";

export type ReportRow = { id: string; name: string; band: number | null };

type Props = {
  text: UiText;
  caption: string;
  scale: { min: number; max: number; label: string };
  overall: number | null;
  rows: ReportRow[];
  target: number | null;
  status?: string | null;
};

const share = (value: number, scale: Props["scale"]) => `${(((value - scale.min) / (scale.max - scale.min)) * 100).toFixed(1)}%`;

/** The score report: one overall figure and one band bar per criterion, with the learner's target marked. */
export function ScoreReport({ text, caption, scale, overall, rows, target, status }: Props) {
  return (
    <figure className="report">
      <header className="report-head">
        <span>{caption}</span>
        <span className="mono">{scale.label}</span>
      </header>
      <div className="report-body">
        <div className="report-overall">
          <span className="report-label">{text.estimatedBand}</span>
          <strong className="figure">{overall ?? "—"}</strong>
          {status && <span className="report-status">{status}</span>}
        </div>
        <ul className="report-rows">
          {rows.map((row) => (
            <li key={row.id} className={row.band === null ? "na" : undefined}>
              <span className="report-name">{row.name}</span>
              <span className="track">
                {row.band !== null && <span className="fill" style={{ width: share(row.band, scale) }} />}
                {target !== null && <span className="target" style={{ left: share(target, scale) }} />}
              </span>
              <span className="report-value mono">{row.band ?? text.notAssessed}</span>
            </li>
          ))}
        </ul>
      </div>
      {target !== null && (
        <figcaption className="report-legend">
          <span className="target-key" aria-hidden="true" />
          {text.targetMark(target)}
        </figcaption>
      )}
    </figure>
  );
}
