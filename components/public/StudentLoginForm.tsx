"use client";
import AuthForm from "@/components/shared/AuthForm";

export default function StudentLoginForm() {
  return (
    <AuthForm<{ mustChangePassword: boolean }>
      endpoint="/api/auth/student/login"
      submitLabel="Log in"
      fields={[
        { name: "studentId", label: "Student ID", autoComplete: "username" },
        { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
      ]}
      onSuccess={(d) => window.location.assign(d.mustChangePassword ? "/student/change-password" : "/student")}
    />
  );
}
