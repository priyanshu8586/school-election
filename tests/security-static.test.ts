import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
// @ts-expect-error plain .mjs script
import { scanText, scanTree } from "../scripts/check-secrets.mjs";

const root = join(__dirname, "..");
const walk = (dir: string, out: string[] = []): string[] => {
  for (const n of readdirSync(dir)) {
    if (["node_modules", ".next", ".git"].includes(n)) continue;
    const p = join(dir, n);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
const rel = (p: string) => relative(root, p).replace(/\\/g, "/");
const files = walk(root).filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes("/tests/"));
const routes = files.filter((f) => /app\/api\/.*route\.ts$/.test(rel(f)));
const read = (f: string) => readFileSync(f, "utf8");

describe("every API route is deliberately guarded", () => {
  it("admin routes call guard() or getAdminContext, student routes call getStudentContext", () => {
    const bad: string[] = [];
    for (const f of routes) {
      const r = rel(f); const src = read(f);
      if (r.startsWith("app/api/admin/") && !/\bguard\(|getAdminContext\(|=\s*\w+\.(list|create|update|patch|remove|get|delete)\b/.test(src)) bad.push(r);
      if (r.startsWith("app/api/student/") && !/getStudentContext\(/.test(src)) bad.push(r);
    }
    expect(bad).toEqual([]);
  });
  it("the only routes outside admin/student are auth (public by design) and the secret-protected cron", () => {
    const others = routes.map(rel).filter((r) => !r.startsWith("app/api/admin/") && !r.startsWith("app/api/student/"));
    expect(others.every((r) => r.startsWith("app/api/auth/") || r === "app/api/cron/close-elections/route.ts")).toBe(true);
  });
  it("route files export only HTTP handlers and config", () => {
    const allowed = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|dynamic|runtime|revalidate|maxDuration)$/;
    for (const f of routes) for (const m of read(f).matchAll(/^export\s+(?:async\s+)?(?:function|const)\s+(\w+)/gm)) expect(m[1], rel(f)).toMatch(allowed);
  });
  it("crud-based routes gate writes by role", () => {
    const crud = read(join(root, "lib/api/crud.ts"));
    expect(crud).toMatch(/guard\(/);
  });
});

describe("secret handling", () => {
  it("the service-role key is read only in lib/database/service.ts", () => {
    const users = files.filter((f) => /SERVICE_ROLE/.test(read(f))).map(rel);
    expect(users).toEqual(["lib/database/service.ts"]);
  });
  it("service client is imported only by server routes, never components or pages", () => {
    const importers = files.filter((f) => /database\/service"/.test(read(f))).map(rel);
    expect(importers.every((r) => r.startsWith("app/api/") && r.endsWith("route.ts") || r.startsWith("lib/"))).toBe(true);
  });
  it("client components never import server-only modules", () => {
    const offenders = files.filter((f) => /^["']use client["']/.test(read(f).trimStart()) && /(from\s+["'](?:@\/lib\/(?:database|auth\/session|ai\/(?:provider|run))|server-only)["'])/.test(read(f))).map(rel);
    expect(offenders).toEqual([]);
  });
  it("no secret-bearing NEXT_PUBLIC variable and no dangerouslySetInnerHTML", () => {
    for (const f of files) {
      const s = read(f);
      expect(s, rel(f)).not.toMatch(/NEXT_PUBLIC_[A-Z_]*(SERVICE|SECRET|AI_API|CRON|PASSWORD)/);
      if (rel(f) !== "app/layout.tsx") expect(s, rel(f)).not.toMatch(/dangerouslySetInnerHTML/);
    }
  });
  it("the one dangerouslySetInnerHTML (theme script in the root layout) is a constant with no interpolation", () => {
    const s = read(join(root, "app/layout.tsx"));
    expect(s.match(/dangerouslySetInnerHTML/g)).toHaveLength(1);
    expect(s).toMatch(/__html:\s*themeScript\b/);
    const decl = s.match(/const themeScript\s*=\s*([\s\S]*?);\n/)?.[1] ?? "";
    expect(decl).not.toMatch(/\$\{/);
    expect(decl).not.toMatch(/\b(props|params|searchParams|headers|cookies)\b/);
  });
  it("the working tree has no secret-looking strings or committed env files", () => {
    expect(scanTree(root)).toEqual([]);
  });
  it("the scanner recognises real-looking secrets", () => {
    expect(scanText("AI_API_KEY=abcdefghijklmnop1234")).toContain("assigned secret value");
    expect(scanText("-----BEGIN PRIVATE KEY-----")).toContain("private key block");
    expect(scanText("const k = 'sk-abcdefghijklmnopqrstuvwxyz123456'")).toContain("OpenAI-style key");
    expect(scanText("nothing to see here")).toEqual([]);
  });
});
