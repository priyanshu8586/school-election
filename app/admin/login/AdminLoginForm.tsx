"use client";
import AuthForm from "@/components/shared/AuthForm";

export default function AdminLoginForm() {
  return (
    <AuthForm<{ next: string }>
      endpoint="/api/auth/admin/login"
      submitLabel="Continue"
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "username" },
        { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
      ]}
      onSuccess={(d) => window.location.assign(d.next)}
    />
  );
}
