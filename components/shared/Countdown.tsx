"use client";
import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/** Live countdown to an ISO time. Purely visual: the real dates are always written out next to it. */
export default function Countdown({ to, label, doneText }: { to: string; label: string; doneText: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const target = new Date(to).getTime();
  if (Number.isNaN(target)) return null;
  const left = now === null ? null : Math.max(0, target - now);
  if (left === 0) return <p className="count-done">{doneText}</p>;
  const s = left === null ? null : Math.floor(left / 1000);
  const parts = [
    { v: s === null ? "--" : pad(Math.floor(s / 86400)), u: "Days" },
    { v: s === null ? "--" : pad(Math.floor((s % 86400) / 3600)), u: "Hours" },
    { v: s === null ? "--" : pad(Math.floor((s % 3600) / 60)), u: "Minutes" },
    { v: s === null ? "--" : pad(s % 60), u: "Seconds" },
  ];
  return (
    <div role="timer" aria-label={label} className="countdown">
      {parts.map((p) => (
        <div className="count-box" key={p.u}>
          <strong>{p.v}</strong>
          <span>{p.u}</span>
        </div>
      ))}
    </div>
  );
}
