import { useId } from "react";

export const RATINGS = [3.5, 4, 4.5];

interface Props {
  minRating: number;
  onMinRating: (value: number) => void;
  openNow: boolean;
  onOpenNow: (value: boolean) => void;
}

/** Minimum rating chips and the Open now switch, shared by both search modes. */
export function Filters({ minRating, onMinRating, openNow, onOpenNow }: Props) {
  const labelId = useId();
  return (
    <div className="filters">
      <div className="rating" role="radiogroup" aria-labelledby={labelId}>
        <span id={labelId} className="field-label">
          Minimum rating
        </span>
        <div className="chips">
          {RATINGS.map((r) => (
            <label key={r} className="chip">
              <input
                type="radio"
                name="min-rating"
                value={r}
                checked={minRating === r}
                onChange={() => onMinRating(r)}
                aria-label={`${r.toFixed(1)} and up`}
              />
              <span aria-hidden="true">{r.toFixed(1)}+</span>
            </label>
          ))}
        </div>
      </div>
      <label className="toggle">
        <input type="checkbox" checked={openNow} onChange={(e) => onOpenNow(e.target.checked)} />
        <span>Open now</span>
      </label>
    </div>
  );
}
