"use client";
import AuthForm from "@/components/shared/AuthForm";

export default function ChangePasswordForm() {
  return (
    <AuthForm
      endpoint="/api/auth/student/change-password"
      submitLabel="Save password"
      fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password", minLength: 10, hint: "At least 10 characters." }]}
      onSuccess={() => window.location.assign("/student")}
    />
  );
}
