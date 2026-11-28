import { describe, expect, it } from "vitest";
import { MAX_CSV_ROWS, parseStudentCsv, type Lookups } from "../lib/csv/students";

const C10 = "00000000-0000-0000-0000-0000000000c1";
const SEC_A = "00000000-0000-0000-0000-0000000000a1";
const RED = "00000000-0000-0000-0000-0000000000b1";
const lookups = (): Lookups => ({
  classes: new Map([["class 10", { id: C10, sections: new Map([["a", SEC_A]]) }]]),
  houses: new Map([["red house", RED]]),
  existingCodes: new Set(["old1"]),
});
const HDR = "student_id,full_name,class,section,house\n";

describe("parseStudentCsv", () => {
  it("parses a clean file and resolves class, section and house by name (case-insensitive)", () => {
    const r = parseStudentCsv(HDR + "S100,Asha Rao,CLASS 10,a,Red House\nS101,Ben Lee,Class 10,,\n", lookups());
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ student_code: "S100", class_id: C10, section_id: SEC_A, house_id: RED });
    expect(r.rows[1]).toMatchObject({ section_id: null, house_id: null });
  });
  it("handles BOM, quoted commas and header spacing/case", () => {
    const r = parseStudentCsv('﻿Student ID,Full Name,Class\nS1x,"Rao, Asha",Class 10\n', lookups());
    expect(r.errors).toEqual([]);
    expect(r.rows[0].full_name).toBe("Rao, Asha");
  });
  it("rejects unknown columns and missing required columns", () => {
    expect(parseStudentCsv("student_id,full_name,class,password\nS1,Asha Rao,Class 10,x\n", lookups()).errors[0].message).toMatch(/Unknown column/);
    expect(parseStudentCsv("student_id,full_name\nS1,Asha Rao\n", lookups()).errors.some((e) => /Missing required column "class"/.test(e.message))).toBe(true);
  });
  it("reports per-row errors with spreadsheet row numbers and imports nothing", () => {
    const r = parseStudentCsv(HDR + "S100,Asha Rao,Class 10,,\nS101,Ben Lee,Class 99,,\nS102,Cy Doe,Class 10,Z,\nS103,Di Fox,Class 10,,Blue\n", lookups());
    expect(r.rows).toEqual([]);
    expect(r.errors.map((e) => [e.row, e.field])).toEqual([[3, "class"], [4, "section"], [5, "house"]]);
  });
  it("flags duplicates inside the file and IDs that already exist", () => {
    const r = parseStudentCsv(HDR + "S100,Asha Rao,Class 10,,\ns100,Ben Lee,Class 10,,\nOLD1,Cy Doe,Class 10,,\n", lookups());
    expect(r.errors.map((e) => e.message)).toEqual([expect.stringMatching(/Duplicate/), expect.stringMatching(/already exists/)]);
  });
  it("rejects bad Student IDs and short names", () => {
    const r = parseStudentCsv(HDR + "a b,X,Class 10,,\n", lookups());
    expect(r.errors.map((e) => e.field).sort()).toEqual(["full_name", "student_id"]);
  });
  it("rejects empty files and files over the row cap", () => {
    expect(parseStudentCsv(HDR, lookups()).errors[0].message).toMatch(/no student rows/);
    const big = HDR + Array.from({ length: MAX_CSV_ROWS + 1 }, (_, i) => `S${i + 1000},Name ${i},Class 10,,`).join("\n");
    expect(parseStudentCsv(big, lookups()).errors[0].message).toMatch(/Too many rows/);
  });
  it("treats spreadsheet formulas in names as plain text (they are never executed or exported here)", () => {
    const r = parseStudentCsv(HDR + "S100,=cmd|' /C calc'!A0,Class 10,,\n", lookups());
    expect(r.rows[0].full_name.startsWith("=")).toBe(true); // stored verbatim; export neutralises (Phase 8)
  });
});
