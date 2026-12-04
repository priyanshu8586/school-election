/** Small hand-drawn style line icons (stroke only, inherit the text colour). Decorative: always aria-hidden. */
const P: Record<string, string> = {
  home: "M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6",
  person: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  users: "M16 11a3 3 0 100-6 3 3 0 000 6zM8 12a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 3-5 6-5s6 2 6 5M14 15c3 0 8 1 8 5",
  doc: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7",
  ballot: "M3 13h18v8H3zM7 13V9h10v4M9 6l2 2 4-4",
  chart: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 7.5v.01",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 115 0c0 1.5-2.5 2-2.5 4M12 17v.01",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  list: "M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01",
  flag: "M5 21V4M5 4h12l-2 4 2 4H5",
  trophy: "M8 4h8v6a4 4 0 01-8 0zM8 6H4v2a3 3 0 003 3M16 6h4v2a3 3 0 01-3 3M12 14v4M8 20h8",
  megaphone: "M3 11v3h4l8 4V7L7 11zM18 9a4 4 0 010 6",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.7 1.8 1.8.7-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  sliders: "M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={P[name] ?? P.info} />
    </svg>
  );
}

/** The product mark: a ballot box with a tick, drawn from scratch. */
export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg className="brand-svg" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect x="4" y="4" width="40" height="40" rx="14" fill="var(--primary)" />
      <path d="M13 26h22v10a2 2 0 01-2 2H15a2 2 0 01-2-2z" fill="none" stroke="var(--on-primary)" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M17 26l1.5-8h11L31 26" fill="none" stroke="var(--on-primary)" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M20.5 20.5l2.5 2.5 5-6" fill="none" stroke="var(--marker)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Hand-drawn wavy underline used under the sidebar note. */
export function Squiggle() {
  return (
    <svg className="squiggle" viewBox="0 0 160 14" width="160" height="14" aria-hidden="true" focusable="false">
      <path d="M2 9c12-8 22 6 34-1s22-6 34 0 22 6 34-1 22-6 34 0 14 2 18-2" fill="none" stroke="var(--marker)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
