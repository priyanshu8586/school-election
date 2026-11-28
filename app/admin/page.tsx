import { requireAdmin } from "@/lib/auth/session";
import DashboardView from "@/components/admin/DashboardView";

export const dynamic = "force-dynamic";

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { admin } = await requireAdmin();
  const { denied } = await searchParams;
  return (
    <div className="container section stack">
      <p className="eyebrow">Admin</p>
      <h1>Hello, {admin.full_name}</h1>
      {denied && <p className="notice" role="alert" style={{ borderColor: "var(--danger)" }}>Your role does not allow access to that page.</p>}
      <section className="card">
        <h2 style={{ fontSize: "1.2rem" }}>Your roles</h2>
        {admin.roles.length === 0 ? <p className="muted">No roles assigned. Ask a super admin to grant you access.</p> :
          <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{admin.roles.map((r) => <span className="stamp" key={r}>{r.replace(/_/g, " ")}</span>)}</p>}
      </section>
      <DashboardView />
    </div>
  );
}
