import Shell from "@/components/shared/Shell";
import ThemeToggle from "@/components/shared/ThemeToggle";
import LogoutButton from "@/components/shared/LogoutButton";
import { STUDENT_NAV } from "@/components/shared/nav";
import { getStudentContext } from "@/lib/auth/session";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getStudentContext();
  return (
    <Shell
      brand="Student portal"
      home="/student"
      items={ctx.ok ? STUDENT_NAV : []}
      note="Your vote is secret. Take your time."
      actions={<>
        {ctx.ok && <span className="who">{ctx.student.full_name}</span>}
        <ThemeToggle />
        {ctx.ok && <LogoutButton redirectTo="/login" />}
      </>}
    >
      {children}
    </Shell>
  );
}
