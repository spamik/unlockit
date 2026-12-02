import { useMemo } from "react";
import { Gender, SearchScope, SearchSettings, SlashMode } from "../crack/types";
import { buildDateList, countTier1, countTier2 } from "../crack/candidates";
import { AGE_FLOOR, AGE_CEIL, DEFAULT_SETTINGS } from "../config";
import DualRange from "./DualRange";

interface Props {
  settings: SearchSettings;
  cipherLabel: string | null;
  disabled?: boolean;
  onChange: (next: SearchSettings) => void;
}

interface Seg<T> {
  value: T;
  label: string;
}

function Segmented<T extends string>({
  value,
  options,
  disabled,
  onSelect,
}: {
  value: T;
  options: Seg<T>[];
  disabled?: boolean;
  onSelect: (v: T) => void;
}) {
  return (
    <div className="seg" role="group">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={disabled}
          className={`seg__btn${o.value === value ? " seg__btn--on" : ""}`}
          onClick={() => onSelect(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const SCOPES: Seg<SearchScope>[] = [
  { value: "date", label: "Datum narození" },
  { value: "rodne", label: "Rodné číslo" },
  { value: "both", label: "Obojí" },
];
const GENDERS: Seg<Gender>[] = [
  { value: "male", label: "Muž" },
  { value: "female", label: "Žena" },
  { value: "both", label: "Nevím / obojí" },
];
const SLASHES: Seg<SlashMode>[] = [
  { value: "without", label: "Bez (9004301234)" },
  { value: "with", label: "S lomítkem (900430/1234)" },
  { value: "both", label: "Obojí" },
];

const nf = (n: number) => Math.round(n).toLocaleString("cs-CZ");

export default function SearchOptions({ settings, cipherLabel, disabled, onChange }: Props) {
  const showSlash = settings.scope !== "date";

  const estimate = useMemo(() => {
    const dates = buildDateList(settings.minAge, settings.maxAge, Date.now());
    const filter = { gender: settings.gender, slash: settings.slash };
    let total = 0;
    if (settings.scope === "date" || settings.scope === "both") total += countTier1(dates, settings.gender);
    if (settings.scope === "rodne" || settings.scope === "both") total += countTier2(dates, filter);
    return total;
  }, [settings]);

  // Rough wall-clock estimate: per-core throughput × logical cores.
  const timeHint = useMemo(() => {
    const perCore = cipherLabel === "AES-256" ? 180 : 12800;
    const cores = Math.max(1, Math.min(16, navigator.hardwareConcurrency || 4));
    const secs = estimate / (perCore * cores);
    if (secs < 1) return "zlomek sekundy";
    if (secs < 90) return `~${Math.ceil(secs)} s`;
    if (secs < 5400) return `~${Math.ceil(secs / 60)} min`;
    if (secs < 172800) return `~${Math.ceil(secs / 3600)} h`;
    return `~${Math.ceil(secs / 86400)} dnů`;
  }, [estimate, cipherLabel]);

  const set = (patch: Partial<SearchSettings>) => onChange({ ...settings, ...patch });

  return (
    <section className="card options">
      <div className="options__head">
        <h2 className="options__title">Nastavení hledání</h2>
        <p className="options__lead">
          Nechte vše na „obojí" pro úplné uhodnutí, nebo zúžením rozsahu výrazně
          zrychlete hledání.
        </p>
      </div>

      <div className="options__row">
        <span className="options__label">Co zkoušet</span>
        <Segmented value={settings.scope} options={SCOPES} disabled={disabled} onSelect={(v) => set({ scope: v })} />
      </div>

      <div className="options__row">
        <span className="options__label">Pohlaví</span>
        <Segmented value={settings.gender} options={GENDERS} disabled={disabled} onSelect={(v) => set({ gender: v })} />
        <span className="options__hint">
          {settings.scope === "date"
            ? "u rodného čísla posouvá měsíc o +50 pro ženy"
            : "ženy mají v rodném čísle měsíc +50"}
        </span>
      </div>

      {showSlash && (
        <div className="options__row">
          <span className="options__label">Lomítko</span>
          <Segmented value={settings.slash} options={SLASHES} disabled={disabled} onSelect={(v) => set({ slash: v })} />
        </div>
      )}

      <div className="options__row">
        <span className="options__label">
          Věk osoby: <strong>{settings.minAge}–{settings.maxAge} let</strong>
        </span>
        <DualRange
          min={AGE_FLOOR}
          max={AGE_CEIL}
          low={settings.minAge}
          high={settings.maxAge}
          disabled={disabled}
          onChange={(lo, hi) => set({ minAge: lo, maxAge: hi })}
        />
      </div>

      <div className="options__footer">
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          disabled={disabled}
          onClick={() => onChange({ ...DEFAULT_SETTINGS })}
        >
          Zkusit úplně vše
        </button>
        <span className="options__estimate">
          Odhad: <strong>{nf(estimate)}</strong> hesel · {timeHint}
        </span>
      </div>
    </section>
  );
}
