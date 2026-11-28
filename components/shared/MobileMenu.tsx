"use client";
import Link from "next/link";
import { useState } from "react";
import { NAV } from "./nav";

export default function MobileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="icon-btn menu-btn" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)} aria-label={open ? "Close menu" : "Open menu"}>
        <span aria-hidden="true">{open ? "✕" : "☰"}</span>
      </button>
      {open && (
        <nav id="mobile-nav" className="mobile-nav container" aria-label="Mobile" style={{ position: "absolute", left: 0, right: 0, top: "100%", background: "var(--bg)", borderBottom: "1px solid var(--border)" }}>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)}>{n.label}</Link>
          ))}
          <Link href="/login" onClick={() => setOpen(false)} style={{ color: "var(--link)" }}>Student login</Link>
        </nav>
      )}
    </>
  );
}
