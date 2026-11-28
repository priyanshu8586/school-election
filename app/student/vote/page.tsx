import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import VotingFlow from "@/components/voting/VotingFlow";

export const metadata: Metadata = { title: "Vote" };
export const dynamic = "force-dynamic";

export default async function VotePage() {
  const { student } = await requireStudent();
  if (student.must_change_password) redirect("/student/change-password");
  return <div className="container section"><VotingFlow /></div>;
}
