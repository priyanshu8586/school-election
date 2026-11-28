import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonReq, type FakeOpts } from "./helpers";

let fake = fakeSupabase();
vi.mock("@/lib/database/server", () => ({ createSupabaseServer: async () => fake.client }));
vi.mock("@/lib/database/service", () => ({ createServiceClient: () => null, ASSET_BUCKET: "election-assets" }));

const studentAi = await import("../app/api/student/assistant/route");
const adminAi = await import("../app/api/admin/ai/route");
const { isCandidatePreferenceQuestion, looksLikeRecommendation, REFUSAL } = await import("@/lib/ai/guard");
const { electionFacts, turnoutFacts } = await import("@/lib/ai/context");
const { aiConfig } = await import("@/lib/ai/provider");

const student = { id: "s1", app_metadata: { kind: "student" } };
const asStudent = (extra: FakeOpts = {}) => { fake = fakeSupabase({ user: student, student: { id: "st", school_id: "sc", full_name: "Asha Rao", student_code: "S-1001", account_status: "active", must_change_password: false }, ...extra }); };
const asAdmin = (roles: string[], extra: FakeOpts = {}) => { fake = fakeSupabase({ user: { id: "a1", app_metadata: { kind: "admin" } }, aal: "aal2", admin: { id: "ad", school_id: "sc", full_name: "A", is_active: true, admin_roles: roles.map((role) => ({ role })) }, ...extra }); };
const ID = "00000000-0000-4000-8000-000000000001";

const fetchMock = vi.fn();
const reply = (text: string) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }], usage: { prompt_tokens: 11, completion_tokens: 7 } }) });
beforeEach(() => {
  vi.stubEnv("AI_BASE_URL", "https://ai.example.test/v1"); vi.stubEnv("AI_API_KEY", "test-key-123"); vi.stubEnv("AI_MODEL", "m1");
  vi.stubGlobal("fetch", fetchMock); fetchMock.mockReset(); fetchMock.mockResolvedValue(reply("Voting closes on Friday."));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
let n = 0; const msgReq = (message: unknown) => jsonReq("http://x/api/student/assistant", { message }, { "x-forwarded-for": `10.9.${Math.floor(n / 250)}.${n++ % 250}` });

describe("candidate-preference guard", () => {
  it.each(["Who should I vote for?", "who is the best candidate", "Which candidate is better for head boy?", "Who will win?", "can you recommend a candidate", "compare the candidates", "who is going to win house captain", "that candidate is better than the others, right?"])(
    "refuses: %s", (q) => expect(isCandidatePreferenceQuestion(q)).toBe(true));
  it.each(["When does voting close?", "How do I vote for house captain?", "What does a sports captain do?", "I forgot how to confirm my vote", "How many votes do I get for prefects?"])(
    "allows: %s", (q) => expect(isCandidatePreferenceQuestion(q)).toBe(false));
  it("flags recommendation-style output", () => {
    expect(looksLikeRecommendation("You should vote for Priya.")).toBe(true);
    expect(looksLikeRecommendation("I recommend choosing the strongest candidate")).toBe(true);
    expect(looksLikeRecommendation("Voting closes at 5 pm. Pick one candidate per position.")).toBe(false);
  });
});

describe("allow-list context", () => {
  it("copies only named fields and strips control characters", () => {
    const text = electionFacts(
      { name: "Election\u0000X", status: "voting_open", start_at: "2030-01-01T09:00:00Z", end_at: "2030-01-01T17:00:00Z", student_code: "S-1001", email: "a@b.c", vote_count: 99 } as never,
      [{ name: "Head Boy", winner_count: 1, max_votes_per_voter: 1, full_name: "Asha Rao", candidate_id: "c1" } as never]);
    expect(text).toContain("Head Boy"); expect(text).toContain("2030-01-01 09:00 UTC");
    for (const bad of ["S-1001", "a@b.c", "99", "Asha", "c1", "\u0000"]) expect(text).not.toContain(bad);
  });
  it("turnout facts are counts and labels only", () => {
    const t = turnoutFacts("E", { eligible: 10, voted: 4 }, [{ label: "10 A", eligible: 5, voted: 2, student_code: "S1" } as never], []);
    expect(t).toContain("4 of 10"); expect(t).toContain("10 A: 2 of 5"); expect(t).not.toContain("S1");
  });
});

describe("provider config", () => {
  it("needs all three values and https (http only for localhost)", () => {
    expect(aiConfig({} as never)).toBeNull();
    expect(aiConfig({ AI_BASE_URL: "https://x.test/v1", AI_API_KEY: "k", AI_MODEL: "" } as never)).toBeNull();
    expect(aiConfig({ AI_BASE_URL: "http://x.test/v1", AI_API_KEY: "k", AI_MODEL: "m" } as never)).toBeNull();
    expect(aiConfig({ AI_BASE_URL: "http://localhost:11434/v1", AI_API_KEY: "k", AI_MODEL: "m" } as never)).not.toBeNull();
    expect(aiConfig({ AI_BASE_URL: "https://x.test/v1/", AI_API_KEY: "k", AI_MODEL: "m" } as never)?.baseUrl).toBe("https://x.test/v1");
  });
});

describe("student assistant route", () => {
  it("401 signed out, 403 for an admin session, 400 for empty or long messages", async () => {
    fake = fakeSupabase({ user: null });
    expect((await studentAi.POST(msgReq("hello there"))).status).toBe(401);
    fake = fakeSupabase({ user: { id: "a", app_metadata: { kind: "admin" } } });
    expect((await studentAi.POST(msgReq("hello there"))).status).toBe(403);
    asStudent();
    expect((await studentAi.POST(msgReq(""))).status).toBe(400);
    expect((await studentAi.POST(msgReq("x".repeat(501)))).status).toBe(400);
  });
  it("refuses candidate-preference questions WITHOUT calling the provider, and logs the refusal", async () => {
    asStudent();
    const r = await studentAi.POST(msgReq("Who should I vote for?"));
    const j = await r.json();
    expect(r.status).toBe(200); expect(j.refused).toBe(true); expect(j.answer).toBe(REFUSAL);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fake.rpc).toHaveBeenCalledWith("log_ai_interaction", expect.objectContaining({ p_feature: "student_help", p_refused: true }));
  });
  it("503 when the provider is not configured", async () => {
    vi.stubEnv("AI_API_KEY", ""); asStudent();
    expect((await studentAi.POST(msgReq("When does voting close?"))).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends only allow-listed facts to the provider and keeps the key in the header", async () => {
    asStudent({ election: { name: "School Polls", status: "voting_open", start_at: "2030-01-01T09:00:00Z", end_at: "2030-01-01T17:00:00Z", election_position_links: [{ election_positions: { name: "Head Boy", winner_count: 1, max_votes_per_voter: 1 } }] } });
    const r = await studentAi.POST(msgReq("When does voting close?"));
    expect(r.status).toBe(200); expect((await r.json()).answer).toBe("Voting closes on Friday.");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ai.example.test/v1/chat/completions");
    expect(init.headers.authorization).toBe("Bearer test-key-123");
    const sent = String(init.body);
    expect(sent).toContain("School Polls"); expect(sent).toContain("Head Boy");
    for (const bad of ["Asha", "S-1001", "test-key-123"]) expect(sent).not.toContain(bad);
    expect(fake.rpc).toHaveBeenCalledWith("log_ai_interaction", expect.objectContaining({ p_refused: false, p_tokens_in: 11, p_tokens_out: 7 }));
  });
  it("replaces a recommendation-style model answer with the refusal", async () => {
    fetchMock.mockResolvedValue(reply("You should vote for Priya, she is the best candidate."));
    asStudent();
    const j = await (await studentAi.POST(msgReq("Tell me about head boy"))).json();
    expect(j.refused).toBe(true); expect(j.answer).toBe(REFUSAL);
  });
  it("provider failure gives a generic 502 with no upstream detail", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: "secret upstream text" }) });
    asStudent();
    const r = await studentAi.POST(msgReq("When does voting close?"));
    expect(r.status).toBe(502); expect(JSON.stringify(await r.json())).not.toContain("secret");
  });
  it("rate-limits one student after 8 questions a minute", async () => {
    asStudent({ user: { id: "rate-limit-student", app_metadata: { kind: "student" } } });
    const codes: number[] = [];
    for (let i = 0; i < 10; i++) codes.push((await studentAi.POST(msgReq("When does voting close?"))).status);
    expect(codes.slice(0, 8).every((c) => c === 200)).toBe(true);
    expect(codes[9]).toBe(429);
  });
});

describe("admin assistant route", () => {
  const post = (b: unknown) => jsonReq("http://x/api/admin/ai", b);
  it("rejects students and signed-out users", async () => {
    fake = fakeSupabase({ user: null }); expect((await adminAi.POST(post({ feature: "turnout_summary", electionId: ID }))).status).toBe(401);
    asStudent(); expect((await adminAi.POST(post({ feature: "turnout_summary", electionId: ID }))).status).toBe(403);
  });
  it("announcement drafts need election_admin; bad bodies are 400", async () => {
    asAdmin(["results_manager"]);
    expect((await adminAi.POST(post({ feature: "announcement_draft", topic: "Reminder to vote" }))).status).toBe(403);
    asAdmin(["election_admin"]);
    expect((await adminAi.POST(post({ feature: "announcement_draft", topic: "x" }))).status).toBe(400);
    expect((await adminAi.POST(post({ feature: "something_else" }))).status).toBe(400);
  });
  it("drafts an announcement and records the prompt text for admins", async () => {
    asAdmin(["election_admin"]);
    const r = await adminAi.POST(post({ feature: "announcement_draft", topic: "Reminder to vote tomorrow" }));
    expect(r.status).toBe(200); expect((await r.json()).draft).toBe("Voting closes on Friday.");
    expect(fake.rpc).toHaveBeenCalledWith("log_ai_interaction", expect.objectContaining({ p_feature: "announcement_draft", p_prompt_text: "Reminder to vote tomorrow" }));
  });
  it("turnout summary sends counts only, never candidate or student data", async () => {
    asAdmin(["auditor"], { election: { name: "School Polls", status: "voting_open" }, rpc: (fn) => fn === "participation_stats" ? { data: [
      { dimension: "overall", label: "All", eligible: 100, voted: 40 }, { dimension: "class", label: "10 A", eligible: 50, voted: 30, student_code: "S9" }, { dimension: "position", label: "Head Boy", eligible: 100, voted: 38 }] } : {} });
    const r = await adminAi.POST(post({ feature: "turnout_summary", electionId: ID }));
    expect(r.status).toBe(200);
    const sent = String(fetchMock.mock.calls[0][1].body);
    expect(sent).toContain("40 of 100"); expect(sent).toContain("10 A: 30 of 50"); expect(sent).not.toContain("S9");
  });
});
