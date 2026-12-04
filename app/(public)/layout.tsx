import Link from "next/link";
import Shell from "@/components/shared/Shell";
import SiteFooter from "@/components/shared/SiteFooter";
import ThemeToggle from "@/components/shared/ThemeToggle";
import { NAV } from "@/components/shared/nav";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell
      brand="School Election Pro"
      home="/"
      items={NAV}
      note="One student, one voice. Every vote counts."
      footer={<SiteFooter />}
      actions={<><ThemeToggle /><Link href="/login" className="btn btn-primary">Student login</Link></>}
    >
      {children}
    </Shell>
  );
}
