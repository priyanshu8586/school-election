import { describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonReq, type FakeOpts } from "./helpers";

let fake = fakeSupabase();
vi.mock("@/lib/database/server", () => ({ createSupabaseServer: async () => fake.client }));
vi.mock("@/lib/database/service", () => ({ createServiceClient: () => null, ASSET_BUCKET: "election-assets" }));

const results = await import("../app/api/admin/elections/[id]/results/route");
const finalize = await import("../app/api/admin/elections/[id]/results/finalize/route");
const ties = await import("../app/api/admin/elections/[id]/results/ties/route");
const report = await import("../app/api/admin/elections/[id]/results/report/route");
const { csvCell, resultsCsv } = await import("@/lib/results/csv");
const { groupResults } = await import("@/lib/results/group");
const { resultsPdf } = await import("@/lib/results/pdf");
const { tieResolution } = await import("@/lib/validation/schemas");
const { dbErrorResponse } = await import("@/lib/api/db-errors");

const ID = "00000000-0000-4000-8000-000000000001";
const P = "00000000-0000-4000-8000-0000000000f1";
const C = "00000000-0000-4000-8000-0000000000d1";
const params = { params: Promise.resolve({ id: ID }) };
const as = (roles: string[], extra: FakeOpts = {}) => {
  fake = fakeSupabase({ user: { id: "a1", app_metadata: { kind: "admin" } }, aal: "aal2", admin: { id: "ad", school_id: "sc", full_name: "A", is_active: true, admin_roles: roles.map((role) => ({ role })) }, ...extra });
};
const rows = [
  { position_id: P, position_name: "Head Boy", winner_count: 1, tie_rule: "manual_review", candidate_id: C, candidate_name: "=HYPERLINK(\"x\")", class_name: "10 A", house_name: "Red", vote_count: "3", rank: 1, is_winner: true, needs_review: false, published: false },
  { position_id: P, position_name: "Head Boy", winner_count: 1, tie_rule: "manual_review", candidate_id: "c2", candidate_name: "Zoë, \"Z\" Müller", class_name: "10 B", house_name: null, vote_count: 1, rank: 2, is_winner: false, needs_review: false, published: false },
];

describe("results routes", () => {
  it("gate by role and sign-in", async () => {
    fake = fakeSupabase({ user: null });
    expect((await results.GET(new Request("http://x"), params)).status).toBe(401);
    as(["election_admin"]);
    expect((await results.GET(new Request("http://x"), params)).status).toBe(403);
    expect((await finalize.POST(new Request("http://x", { method: "POST" }), params)).status).toBe(403);
    expect((await report.GET(new Request("http://x?format=csv"), params)).status).toBe(403);
    as(["auditor"]);
    expect((await finalize.POST(new Request("http://x", { method: "POST" }), params)).status).toBe(403);
    expect((await ties.POST(jsonReq("http://x", { method: "draw", positionId: P }), params)).status).toBe(403);
  });
  it("finalize calls finalize_results only", async () => {
    as(["results_manager"]);
    expect((await finalize.POST(new Request("http://x", { method: "POST" }), params)).status).toBe(200);
    expect(fake.rpc).toHaveBeenCalledWith("finalize_results", { p_election: ID });
  });
  it("ties: validates the body, then calls the right function", async () => {
    as(["results_manager"]);
    expect((await ties.POST(jsonReq("http://x", { method: "manual_decision", positionId: P, winners: [C], note: "" }), params)).status).toBe(400);
    expect((await ties.POST(jsonReq("http://x", { method: "coin_flip", positionId: P }), params)).status).toBe(400);
    expect((await ties.POST(jsonReq("http://x", { method: "draw", positionId: P }), params)).status).toBe(200);
    expect(fake.rpc).toHaveBeenCalledWith("draw_tie", { p_election: ID, p_position: P });
    expect((await ties.POST(jsonReq("http://x", { method: "manual_decision", positionId: P, winners: [C], note: "Committee decision" }), params)).status).toBe(200);
    expect(fake.rpc).toHaveBeenCalledWith("resolve_tie", { p_election: ID, p_position: P, p_winners: [C], p_method: "manual_decision", p_note: "Committee decision" });
  });
  it("report: bad format 400, empty results 409, csv and pdf headers", async () => {
    as(["auditor"], { rpc: () => ({ data: [] }) });
    expect((await report.GET(new Request("http://x?format=xls"), params)).status).toBe(400);
    expect((await report.GET(new Request("http://x?format=csv"), params)).status).toBe(409);
  });
  it("report: csv and pdf downloads carry the right headers and no caching", async () => {
    as(["auditor"], { rpc: () => ({ data: rows }) });
    const csv = await report.GET(new Request("http://x?format=csv"), params);
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toMatch(/text\/csv/);
    expect(csv.headers.get("content-disposition")).toMatch(/attachment; filename="e-results\.csv"/);
    expect(csv.headers.get("cache-control")).toBe("no-store");
    const pdf = await report.GET(new Request("http://x?format=pdf"), params);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
  });
  it("tally errors map to readable 4xx messages", async () => {
    for (const m of ["tally_unavailable_until_voting_closes", "invalid_tie_resolution: choose exactly 1", "no_tie_to_resolve", "position_does_not_use_a_draw"]) {
      const r = dbErrorResponse({ code: "22023", message: m });
      expect(r.status).toBeGreaterThanOrEqual(400); expect(r.status).toBeLessThan(500);
    }
  });
});

describe("report content", () => {
  it("groups rows by position and converts counts to numbers", () => {
    const g = groupResults(rows as never);
    expect(g).toHaveLength(1);
    expect(g[0].totalVotes).toBe(4);
    expect(g[0].candidates[0].votes).toBe(3);
  });
  it("csvCell quotes and defuses spreadsheet formulas", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+cmd")).toBe("'+cmd");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell(null)).toBe("");
    expect(csvCell(12)).toBe("12");
  });
  it("resultsCsv has a header, one line per candidate, and marks winners and ties", () => {
    const g = groupResults(rows as never);
    g[0].candidates[1].tied = true;
    const lines = resultsCsv("E", g).replace("﻿", "").trim().split("\r\n");
    expect(lines[0]).toBe("Election,Position,Rank,Candidate,Class,House,Votes,Result");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain("Winner");
    expect(lines[1]).toContain("'=HYPERLINK");
    expect(lines[2]).toContain("Tie - unresolved");
  });
  it("resultsPdf produces a real PDF even with non-Latin names", async () => {
    const g = groupResults(rows as never);
    g[0].candidates[1].name = "田中 太郎";
    const bytes = await resultsPdf("Election", "voting_closed", g);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(800);
  });
});

describe("tieResolution schema", () => {
  it("accepts draw and recorded decisions, rejects the rest", () => {
    expect(tieResolution.safeParse({ method: "draw", positionId: P }).success).toBe(true);
    expect(tieResolution.safeParse({ method: "runoff", positionId: P, winners: [C], note: "Runoff on Friday" }).success).toBe(true);
    expect(tieResolution.safeParse({ method: "manual_decision", positionId: P, winners: [], note: "abc" }).success).toBe(false);
    expect(tieResolution.safeParse({ method: "manual_decision", positionId: "x", winners: [C], note: "abc" }).success).toBe(false);
  });
});
