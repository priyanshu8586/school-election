import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import HelpAssistant from "@/components/voting/HelpAssistant";
export const metadata: Metadata = { title: "Help" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const { student } = await requireStudent();
  if (student.must_change_password) redirect("/student/change-password");
  return <HelpAssistant />;
}
