import AppHeader from "@/components/shared/AppHeader";
import { getStudentContext } from "@/lib/auth/session";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getStudentContext();
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <AppHeader area="Student portal" home="/student" name={ctx.ok ? ctx.student.full_name : undefined} />
      <main id="main">{children}</main>
    </>
  );
}
