import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { complete } from "./provider";
import { looksLikeRecommendation, REFUSAL } from "./guard";

type Out = { kind: "answer"; text: string } | { kind: "refused"; text: string } | { kind: "not_configured" } | { kind: "failed" };

export const hashText = (s: string) => createHash("sha256").update(s).digest("hex");

async function log(sb: SupabaseClient, feature: string, text: string, refused: boolean, tin = 0, tout = 0) {
  try { await sb.rpc("log_ai_interaction", { p_feature: feature, p_prompt_hash: hashText(text), p_prompt_text: text, p_refused: refused, p_tokens_in: tin, p_tokens_out: tout }); } catch { /* logging must not break the answer */ }
}

/** Calls the provider, applies the output filter, and records the call. Student message text is never stored (the database drops it). */
export async function runAssistant(sb: SupabaseClient, feature: string, system: string, user: string, loggedText: string, maxTokens = 350): Promise<Out> {
  let r;
  try { r = await complete([{ role: "system", content: system }, { role: "user", content: user }], { maxTokens }); } catch { return { kind: "failed" }; }
  if (!r) return { kind: "not_configured" };
  if (looksLikeRecommendation(r.text)) { await log(sb, feature, loggedText, true, r.tokensIn, r.tokensOut); return { kind: "refused", text: REFUSAL }; }
  await log(sb, feature, loggedText, false, r.tokensIn, r.tokensOut);
  return { kind: "answer", text: r.text };
}
export const logRefusal = (sb: SupabaseClient, feature: string, text: string) => log(sb, feature, text, true);
