interface Props {
  onClick: () => void;
  busy: boolean;
  className?: string;
}

/** Crosshair button that fills a field with the device location. */
export function LocateButton({ onClick, busy, className = "swap locate" }: Props) {
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={busy}
      aria-label="Use my location"
      title="Use my location"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="6.5" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
        </g>
      </svg>
    </button>
  );
}
