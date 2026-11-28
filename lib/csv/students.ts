import Papa from "papaparse";
import { studentCode } from "@/lib/validation/schemas";

export const MAX_CSV_BYTES = 1_000_000;
export const MAX_CSV_ROWS = 500;
export const CSV_HEADERS = ["student_id", "full_name", "class", "section", "house"] as const;
const REQUIRED = ["student_id", "full_name", "class"] as const;

export type CsvError = { row: number; field: string; message: string };
export type ParsedStudent = { line: number; student_code: string; full_name: string; class_id: string; section_id: string | null; house_id: string | null };
export type Lookups = {
  classes: Map<string, { id: string; sections: Map<string, string> }>; // keys are lower-cased names
  houses: Map<string, string>;
  existingCodes: Set<string>; // lower-cased
};

/**
 * Parses and validates a student CSV. Strict: unknown columns, unknown class/section/house
 * names and duplicate IDs are reported per row, and the caller imports nothing unless the
 * whole file is clean. Row numbers match what a spreadsheet shows (header is row 1).
 */
export function parseStudentCsv(text: string, lookups: Lookups): { rows: ParsedStudent[]; errors: CsvError[] } {
  const errors: CsvError[] = [];
  const clean = text.replace(/^﻿/, "");
  const parsed = Papa.parse<Record<string, string>>(clean, {
    header: true, skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, "_"),
  });

  const headers = parsed.meta.fields ?? [];
  for (const h of headers) if (!(CSV_HEADERS as readonly string[]).includes(h)) errors.push({ row: 1, field: h || "(blank)", message: `Unknown column "${h}". Allowed: ${CSV_HEADERS.join(", ")}.` });
  for (const h of REQUIRED) if (!headers.includes(h)) errors.push({ row: 1, field: h, message: `Missing required column "${h}".` });
  if (errors.length) return { rows: [], errors };

  for (const e of parsed.errors) if (e.row !== undefined) errors.push({ row: e.row + 2, field: "row", message: e.message });
  if (parsed.data.length === 0) return { rows: [], errors: [{ row: 1, field: "file", message: "The file has no student rows." }] };
  if (parsed.data.length > MAX_CSV_ROWS) return { rows: [], errors: [{ row: 1, field: "file", message: `Too many rows (${parsed.data.length}). Import at most ${MAX_CSV_ROWS} at a time.` }] };

  const rows: ParsedStudent[] = [];
  const seen = new Set<string>();
  parsed.data.forEach((r, i) => {
    const line = i + 2;
    const err = (field: string, message: string) => errors.push({ row: line, field, message });
    const code = (r.student_id ?? "").trim();
    const name = (r.full_name ?? "").trim();
    const cls = (r.class ?? "").trim();
    const sec = (r.section ?? "").trim();
    const house = (r.house ?? "").trim();

    const codeOk = studentCode.safeParse(code).success;
    if (!codeOk) err("student_id", "Student ID must be 2-40 letters, digits, dot, dash or underscore.");
    else if (seen.has(code.toLowerCase())) err("student_id", `Duplicate Student ID "${code}" in this file.`);
    else if (lookups.existingCodes.has(code.toLowerCase())) err("student_id", `Student ID "${code}" already exists.`);
    if (codeOk) seen.add(code.toLowerCase());

    if (name.length < 2 || name.length > 150) err("full_name", "Full name must be 2-150 characters.");

    const c = lookups.classes.get(cls.toLowerCase());
    if (!c) err("class", `Unknown class "${cls}".`);
    let sectionId: string | null = null;
    if (sec) {
      const s = c?.sections.get(sec.toLowerCase());
      if (c && !s) err("section", `Unknown section "${sec}" for class "${cls}".`);
      sectionId = s ?? null;
    }
    let houseId: string | null = null;
    if (house) {
      houseId = lookups.houses.get(house.toLowerCase()) ?? null;
      if (!houseId) err("house", `Unknown house "${house}".`);
    }

    if (c && codeOk && name.length >= 2) rows.push({ line, student_code: code, full_name: name, class_id: c.id, section_id: sectionId, house_id: houseId });
  });

  return { rows: errors.length ? [] : rows, errors };
}
