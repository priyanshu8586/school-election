import type { PositionResult } from "./group";

/** Quotes a CSV cell and neutralises spreadsheet formulas (=, +, -, @, tab, CR at the start). */
export function csvCell(v: string | number | boolean | null): string {
  let s = v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function resultsCsv(electionName: string, positions: PositionResult[]): string {
  const head = ["Election", "Position", "Rank", "Candidate", "Class", "House", "Votes", "Result"];
  const lines = [head.map(csvCell).join(",")];
  for (const p of positions) for (const c of p.candidates) {
    lines.push([electionName, p.name, c.rank, c.name, c.className, c.house, c.votes, c.winner ? "Winner" : c.tied ? "Tie - unresolved" : ""].map(csvCell).join(","));
  }
  return "﻿" + lines.join("\r\n") + "\r\n"; // BOM so Excel reads UTF-8 names correctly
}
