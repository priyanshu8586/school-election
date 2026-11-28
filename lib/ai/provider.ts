import "server-only";

export type AiResult = { text: string; tokensIn: number; tokensOut: number };
export type AiMessage = { role: "system" | "user" | "assistant"; content: string };

/** Base URL must be https (http is allowed only for localhost development servers). */
export function aiConfig(env: NodeJS.ProcessEnv = process.env): { baseUrl: string; key: string; model: string } | null {
  const baseUrl = (env.AI_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (env.AI_API_KEY ?? "").trim();
  const model = (env.AI_MODEL ?? "").trim();
  if (!baseUrl || !key || !model) return null;
  try {
    const u = new URL(baseUrl);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol !== "https:" && !(local && u.protocol === "http:")) return null;
  } catch { return null; }
  return { baseUrl, key, model };
}

/** One call to an OpenAI-compatible chat endpoint. The key never leaves the server. Returns null when AI is not configured. */
export async function complete(messages: AiMessage[], opts: { maxTokens?: number; timeoutMs?: number; fetchImpl?: typeof fetch } = {}): Promise<AiResult | null> {
  const cfg = aiConfig();
  if (!cfg) return null;
  const res = await (opts.fetchImpl ?? fetch)(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
    body: JSON.stringify({ model: cfg.model, messages, max_tokens: opts.maxTokens ?? 400, temperature: 0.3 }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
  });
  if (!res.ok) throw new Error(`ai_provider_${res.status}`); // body is not forwarded: it can echo the prompt
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const text = data.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Error("ai_empty_response");
  return { text: text.trim().slice(0, 3000), tokensIn: Number(data.usage?.prompt_tokens ?? 0), tokensOut: Number(data.usage?.completion_tokens ?? 0) };
}
