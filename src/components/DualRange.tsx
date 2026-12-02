import { useId } from "react";

interface Props {
  min: number;
  max: number;
  low: number;
  high: number;
  disabled?: boolean;
  onChange: (low: number, high: number) => void;
}

// A two-thumb range slider built from two overlaid native range inputs. The
// track and the selected band are drawn behind them; only the thumbs receive
// pointer events, so each thumb stays independently draggable.
export default function DualRange({ min, max, low, high, disabled, onChange }: Props) {
  const id = useId();
  const span = max - min || 1;
  const leftPct = ((low - min) / span) * 100;
  const rightPct = ((high - min) / span) * 100;

  // Keep the low thumb on top when the two values are close so it can't get
  // trapped under the high thumb.
  const lowOnTop = low > max - span * 0.1;

  return (
    <div className={`range${disabled ? " range--disabled" : ""}`}>
      <div className="range__track" />
      <div
        className="range__fill"
        style={{ left: `${leftPct}%`, width: `${Math.max(0, rightPct - leftPct)}%` }}
      />
      <input
        type="range"
        aria-label="Nejnižší věk"
        min={min}
        max={max}
        value={low}
        disabled={disabled}
        style={{ zIndex: lowOnTop ? 5 : 3 }}
        onChange={(e) => {
          const v = Math.min(Number(e.target.value), high);
          onChange(v, high);
        }}
        id={`${id}-low`}
      />
      <input
        type="range"
        aria-label="Nejvyšší věk"
        min={min}
        max={max}
        value={high}
        disabled={disabled}
        style={{ zIndex: 4 }}
        onChange={(e) => {
          const v = Math.max(Number(e.target.value), low);
          onChange(low, v);
        }}
        id={`${id}-high`}
      />
    </div>
  );
}
