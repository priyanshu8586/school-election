"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";

export type ShellItem = { href: string; label: string; icon: IconName };

/** One nav, two looks: a vertical sidebar on wide screens and a scrollable tab strip on phones (chosen by CSS). */
export default function SideNav({ items, variant, label }: { items: ShellItem[]; variant: "side" | "tabs"; label: string }) {
  const path = usePathname();
  const rootish = new Set(["/", "/admin", "/student"]);
  const current = (href: string) => path === href || (!rootish.has(href) && path.startsWith(`${href}/`));
  return (
    <nav aria-label={label} className={variant === "side" ? "side-nav" : "tab-nav"}>
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={current(i.href) ? "page" : undefined}>
          <Icon name={i.icon} size={variant === "side" ? 20 : 18} />
          <span>{i.label}</span>
        </Link>
      ))}
    </nav>
  );
}
