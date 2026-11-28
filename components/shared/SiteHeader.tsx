import Link from "next/link";
import ThemeToggle from "./ThemeToggle";
import MobileMenu from "./MobileMenu";
import { NAV } from "./nav";

export default function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container header-row" style={{ position: "relative" }}>
        <Link href="/" className="brand" aria-label="School Election Pro home">
          <span className="brand-mark" aria-hidden="true">✓</span>
          School Election Pro
        </Link>
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}
        </nav>
        <div className="header-actions">
          <ThemeToggle />
          <Link href="/login" className="btn btn-primary">Student login</Link>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
