"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string };

export default function AdminNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin sections" className="admin-nav">
      <div className="container" style={{ display: "flex", gap: 4, overflowX: "auto", padding: "8px 16px" }}>
        {items.map((i) => (
          <Link key={i.href} href={i.href} aria-current={path === i.href || (i.href !== "/admin" && path.startsWith(i.href)) ? "page" : undefined}>{i.label}</Link>
        ))}
      </div>
    </nav>
  );
}
