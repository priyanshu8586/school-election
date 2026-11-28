"use client";
import { useState } from "react";
import { postJson } from "./postJson";

export default function LogoutButton({ redirectTo }: { redirectTo: string }) {
  const [busy, setBusy] = useState(false);
  async function out() {
    setBusy(true);
    await postJson("/api/auth/logout", {});
    window.location.assign(redirectTo);
  }
  return <button type="button" className="btn btn-ghost" onClick={out} disabled={busy}>{busy ? "Signing out…" : "Log out"}</button>;
}
