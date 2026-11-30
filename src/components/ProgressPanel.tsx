import { Progress } from "../crack/types";

interface Props {
  progress: Progress | null;
  onCancel: () => void;
}

const fmt = (n: number) => Math.round(n).toLocaleString("cs-CZ");

export default function ProgressPanel({ progress, onCancel }: Props) {
  const pct =
    progress && progress.total > 0
      ? Math.min(100, (progress.tried / progress.total) * 100)
      : 0;
  const elapsedS = progress ? progress.elapsedMs / 1000 : 0;

  return (
    <div className="card progress">
      <div className="progress__head">
        <div>
          <span className="progress__spinner" aria-hidden="true" />
          <strong>Hádám heslo…</strong>
        </div>
        <button className="btn btn--ghost" onClick={onCancel}>
          Zrušit
        </button>
      </div>

      <div className="progress__tier">
        Fáze {progress?.tier ?? 1}: {progress?.tierLabel ?? "Datum narození"}
      </div>

      <div className="progress__bar">
        <div className="progress__fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="progress__stats">
        <span>{pct.toFixed(1)} %</span>
        <span>
          {fmt(progress?.tried ?? 0)} / {fmt(progress?.total ?? 0)} hesel
        </span>
        <span>{fmt(progress?.ratePerSec ?? 0)} hesel/s</span>
        <span>{elapsedS.toFixed(0)} s</span>
      </div>

      <p className="progress__note">
        Vše běží ve vašem prohlížeči, na všech jádrech procesoru. Nic se nikam neodesílá.
      </p>
    </div>
  );
}
