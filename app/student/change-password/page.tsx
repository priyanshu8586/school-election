import type { Metadata } from "next";
import { requireStudent } from "@/lib/auth/session";
import ChangePasswordForm from "./ChangePasswordForm";

export const metadata: Metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

export default async function ChangePassword() {
  await requireStudent();
  return (
    <div className="container section" style={{ maxWidth: 480 }}>
      <p className="eyebrow">Account security</p>
      <h1>Choose a new password</h1>
      <p className="muted">Your school gave you a temporary password. Choose one only you know.</p>
      <ChangePasswordForm />
    </div>
  );
}
