import Link from "next/link";
import LogoutButton from "./LogoutButton";
import ThemeToggle from "./ThemeToggle";

export default function AppHeader({ area, name, home }: { area: string; name?: string; home: string }) {
  return (
    <header className="site-header">
      <div className="container header-row">
        <Link href={home} className="brand">
          <span className="brand-mark" aria-hidden="true">✓</span>
          <span>{area}</span>
        </Link>
        <div className="header-actions">
          {name && <span className="muted" style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>}
          <ThemeToggle />
          {name && <LogoutButton redirectTo={home === "/student" ? "/login" : "/admin/login"} />}
        </div>
      </div>
    </header>
  );
}
