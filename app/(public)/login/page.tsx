import type { Metadata } from "next";
import StudentLoginForm from "@/components/public/StudentLoginForm";
export const metadata: Metadata = { title: "Student login" };

export default function Login() {
  return (
    <div className="container section" style={{ maxWidth: 480 }}>
      <p className="eyebrow">Student login</p>
      <h1>Log in to vote</h1>
      <StudentLoginForm />
      <p className="muted" style={{ marginTop: 16 }}>Use the Student ID and password given by your school. You cannot register yourself. Forgot your password? Ask your school office to reset it.</p>
    </div>
  );
}
