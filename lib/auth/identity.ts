/** Pure helpers for student identity. No I/O. */

// Same shape the database enforces on students.student_code.
const STUDENT_CODE = /^[A-Za-z0-9._-]{2,40}$/;

export function isValidStudentCode(code: string): boolean {
  return STUDENT_CODE.test(code);
}

/**
 * Supabase Auth needs an email-shaped identifier, so each student has an internal
 * identity `<student_code>@<domain>`. Students only ever type their Student ID.
 * The domain ends in `.invalid`, so it can never receive mail.
 */
export function studentCodeToEmail(code: string, domain: string): string | null {
  const c = code.trim();
  if (!isValidStudentCode(c)) return null;
  if (!/^[a-z0-9.-]+$/i.test(domain)) return null;
  return `${c.toLowerCase()}@${domain.toLowerCase()}`;
}

export type SessionKind = "student" | "admin" | null;

/** Reads the account class from app_metadata (server-controlled; users cannot edit it). */
export function sessionKind(user: { app_metadata?: Record<string, unknown> } | null | undefined): SessionKind {
  const k = user?.app_metadata?.kind;
  return k === "student" || k === "admin" ? k : null;
}

export const ADMIN_ROLES = [
  "super_admin", "election_admin", "student_manager",
  "credential_manager", "results_manager", "auditor",
] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

/** super_admin satisfies every role check (mirrors has_admin_role() in SQL). With no roles required, any admin passes. */
export function roleAllowed(held: readonly string[], required?: readonly AdminRole[]): boolean {
  if (!required || required.length === 0) return true;
  if (held.includes("super_admin")) return true;
  return required.some((r) => held.includes(r));
}
