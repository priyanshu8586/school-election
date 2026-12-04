import Link from "next/link";
import SideNav, { type ShellItem } from "./SideNav";
import { BrandMark, Squiggle } from "./Icon";

/**
 * Page frame for every area: sidebar + top bar on wide screens, top bar + tab strip on phones.
 * Pure layout. Which pages exist and who may open them is decided by the layouts and the server, not here.
 */
export default function Shell({ brand, home, items, actions, footer, note, children }: {
  brand: string; home: string; items: ShellItem[]; actions: React.ReactNode; footer?: React.ReactNode; note?: string; children: React.ReactNode;
}) {
  const hasSide = items.length > 0;
  return (
    <div className={`shell${hasSide ? "" : " no-side"}`}>
      <a href="#main" className="skip-link">Skip to content</a>
      {hasSide && (
        <aside className="side">
          <Link href={home} className="brand">
            <BrandMark />
            <span className="brand-name">{brand}</span>
          </Link>
          <SideNav items={items} variant="side" label={`${brand} sections`} />
          {note && (
            <p className="side-note" aria-hidden="true">
              {note}
              <Squiggle />
            </p>
          )}
        </aside>
      )}
      <div className="shell-main">
        <header className="topbar">
          <Link href={home} className="brand topbar-brand">
            <BrandMark size={34} />
            <span className="brand-name">{brand}</span>
          </Link>
          <div className="topbar-actions">{actions}</div>
        </header>
        {hasSide && <SideNav items={items} variant="tabs" label={`${brand} sections (tabs)`} />}
        <main id="main">{children}</main>
        {footer}
      </div>
    </div>
  );
}
