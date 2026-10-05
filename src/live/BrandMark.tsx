type BrandMarkProps = {
  className?: string;
  decorative?: boolean;
};

export function BrandMark({ className = "", decorative = true }: BrandMarkProps) {
  return (
    <svg
      className={`ks-brand-mark ${className}`.trim()}
      viewBox="0 0 48 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Karibu Stay doorway"}
    >
      <path
        className="ks-brand-arch"
        d="M7.5 49.5V24C7.5 12.4 14.9 4.5 24 4.5S40.5 12.4 40.5 24v25.5"
      />
      <path className="ks-brand-threshold" d="M4.5 50.5h39" />
      <path className="ks-brand-light" d="M14 26c0-7.8 4.5-13.5 10-13.5S34 18.2 34 26v23H14V26Z" />
      <path className="ks-brand-door ks-brand-door-left" d="m14 25 8-3.7V49h-8V25Z" />
      <path className="ks-brand-door ks-brand-door-right" d="m34 25-8-3.7V49h8V25Z" />
      <circle className="ks-brand-handle" cx="19.2" cy="35.2" r="1" />
      <circle className="ks-brand-handle" cx="28.8" cy="35.2" r="1" />
    </svg>
  );
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`ks-brand-lockup${compact ? " ks-brand-lockup-compact" : ""}`}>
      <BrandMark />
      <span className="ks-wordmark">
        Karibu Stay<span>.</span>
      </span>
    </span>
  );
}

export function BrandLoader({ label }: { label: string }) {
  return (
    <div className="ks-brand-loader" role="status" aria-live="polite">
      <div className="ks-loader-mark" aria-hidden="true">
        <BrandMark />
        <span className="ks-loader-glow" />
      </div>
      <div className="ks-loader-wordmark">
        Karibu Stay<span>.</span>
      </div>
      <span className="ks-loader-label">{label}</span>
    </div>
  );
}
