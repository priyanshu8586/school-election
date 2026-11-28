import type { Metadata } from "next";
import AdminLoginForm from "./AdminLoginForm";
export const metadata: Metadata = { title: "Admin login" };

export default function AdminLogin() {
  return (
    <div className="container section" style={{ maxWidth: 480 }}>
      <p className="eyebrow">School staff</p>
      <h1>Admin login</h1>
      <AdminLoginForm />
      <p className="muted" style={{ marginTop: 16 }}>Admin accounts are created by a super admin. Two-factor authentication is required.</p>
    </div>
  );
}
