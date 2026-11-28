#!/usr/bin/env node
// Scans the working tree for things that look like real secrets or committed env files.
// Usage: node scripts/check-secrets.mjs   (exit 1 on a finding). Wire it to a pre-commit hook or CI.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, basename } from "node:path";

export const PATTERNS = [
  ["private key block", /-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["OpenAI-style key", /\bsk-[A-Za-z0-9_-]{20,}\b/],
  ["Anthropic-style key", /\bsk-ant-[A-Za-z0-9_-]{20,}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["Supabase service/anon JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\b/],
  ["assigned secret value", /\b(?:SERVICE_ROLE_KEY|AI_API_KEY|CRON_SECRET)\s*=\s*['"]?[A-Za-z0-9._-]{16,}/],
];
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", ".claude", "coverage", "test-results"]);
const SKIP_EXT = /\.(png|jpe?g|webp|gif|ico|pdf|woff2?|tsbuildinfo|lock)$/i;

export function scanText(text) {
  return PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
}
export function scanTree(root) {
  const hits = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) { if (!SKIP_DIRS.has(name)) walk(p); continue; }
      if (/^\.env(\..+)?$/.test(name) && name !== ".env.example") hits.push([relative(root, p), "env file present (must not be committed)"]);
      if (SKIP_EXT.test(name) || st.size > 1_000_000 || basename(p) === "check-secrets.mjs" || /\.test\.ts$/.test(name)) continue;
      for (const what of scanText(readFileSync(p, "utf8"))) hits.push([relative(root, p), what]);
    }
  };
  walk(root);
  return hits;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const hits = scanTree(process.cwd());
  if (hits.length) { for (const [f, w] of hits) console.error(`${f}: ${w}`); process.exit(1); }
  console.log("No secret patterns found.");
}
