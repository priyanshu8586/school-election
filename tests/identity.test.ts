import { describe, expect, it } from "vitest";
import { roleAllowed, sessionKind, studentCodeToEmail } from "../lib/auth/identity";

describe("studentCodeToEmail", () => {
  it("maps a Student ID to the internal identity", () => {
    expect(studentCodeToEmail("AB-102", "students.my-school.invalid")).toBe("ab-102@students.my-school.invalid");
  });
  it("rejects malformed IDs and domains", () => {
    expect(studentCodeToEmail("a", "x.invalid")).toBeNull();
    expect(studentCodeToEmail("bad id", "x.invalid")).toBeNull();
    expect(studentCodeToEmail("a@b.com", "x.invalid")).toBeNull();
    expect(studentCodeToEmail("ok123", "")).toBeNull();
    expect(studentCodeToEmail("ok123", "evil.com/../x")).toBeNull();
  });
});

describe("sessionKind", () => {
  it("only trusts app_metadata.kind", () => {
    expect(sessionKind({ app_metadata: { kind: "admin" } })).toBe("admin");
    expect(sessionKind({ app_metadata: { kind: "student" } })).toBe("student");
    expect(sessionKind({ app_metadata: { kind: "root" } })).toBeNull();
    expect(sessionKind({ app_metadata: {} })).toBeNull();
    expect(sessionKind(null)).toBeNull();
  });
});

describe("roleAllowed", () => {
  it("super_admin satisfies any role", () => expect(roleAllowed(["super_admin"], ["results_manager"])).toBe(true));
  it("requires a matching role otherwise", () => {
    expect(roleAllowed(["election_admin"], ["results_manager"])).toBe(false);
    expect(roleAllowed(["election_admin"], ["election_admin", "auditor"])).toBe(true);
  });
  it("no required roles means any admin", () => expect(roleAllowed([], undefined)).toBe(true));
  it("an admin with no roles fails a role check", () => expect(roleAllowed([], ["auditor"])).toBe(false));
});
