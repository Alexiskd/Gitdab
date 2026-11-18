export type AiProviderId = "mistral" | "openai" | "deepseek" | "claude" | "gemini";

export interface AiProvider {
  id: AiProviderId;
  label: string;
  keyUrl: string;
  keyHint: string;
  defaultModel: string;
}

export const AI_PROVIDERS: AiProvider[] = [
  {
    id: "mistral",
    label: "Mistral AI",
    keyUrl: "https://console.mistral.ai/api-keys/",
    keyHint: "Clé 32 caractères (ex. 09Kf2Xm3…)",
    defaultModel: "mistral-small-latest",
  },
  {
    id: "openai",
    label: "OpenAI",
    keyUrl: "https://platform.openai.com/api-keys",
    keyHint: "sk-…",
    defaultModel: "gpt-4o-mini",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    keyUrl: "https://platform.deepseek.com/api_keys",
    keyHint: "sk-…",
    defaultModel: "deepseek-chat",
  },
  {
    id: "claude",
    label: "Claude (Anthropic)",
    keyUrl: "https://console.anthropic.com/settings/keys",
    keyHint: "sk-ant-…",
    defaultModel: "claude-haiku-4-5-20251001",
  },
  {
    id: "gemini",
    label: "Gemini (Google)",
    keyUrl: "https://aistudio.google.com/apikey",
    keyHint: "AIza…",
    defaultModel: "gemini-2.0-flash",
  },
];

export const getProvider = (id: string | null): AiProvider | null =>
  AI_PROVIDERS.find((p) => p.id === id) ?? null;

const PROVIDER_KEY = "gitdab_ai_provider";
const KEY_KEY = "gitdab_ai_key";

export function getAiProvider(): AiProviderId | "" {
  try {
    return (localStorage.getItem(PROVIDER_KEY) ?? "") as AiProviderId | "";
  } catch {
    return "";
  }
}

export function setAiProvider(id: AiProviderId): void {
  try {
    localStorage.setItem(PROVIDER_KEY, id);
  } catch {
    /* stockage indisponible */
  }
}

export function getAiKey(): string {
  try {
    return localStorage.getItem(KEY_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setAiKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem(KEY_KEY, key.trim());
    else localStorage.removeItem(KEY_KEY);
  } catch {
    /* stockage indisponible */
  }
}

export interface AiMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

async function readError(res: Response): Promise<string> {
  let detail = res.statusText;
  try {
    const body = (await res.json()) as { error?: { message?: string } | string; message?: string };
    if (typeof body.error === "object" && body.error?.message) detail = body.error.message;
    else if (typeof body.error === "string") detail = body.error;
    else if (body.message) detail = body.message;
  } catch {
    /* corps non JSON */
  }
  return detail;
}

async function openAiCompatibleChat(
  baseUrl: string,
  apiKey: string,
  model: string,
  messages: AiMessage[],
  label: string
): Promise<string> {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages }),
  });
  if (!res.ok) throw new Error(`${label} — HTTP ${res.status} : ${await readError(res)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error(`${label} — réponse inattendue du modèle.`);
  return content;
}

export async function aiComplete(
  messages: AiMessage[],
  opts?: { provider?: AiProviderId | ""; key?: string; model?: string; signal?: AbortSignal }
): Promise<string> {
  const provider = getProvider((opts?.provider || getAiProvider()) ?? "") ?? AI_PROVIDERS[0];
  const apiKey = opts?.key ?? getAiKey();
  if (!apiKey) throw new Error(`Aucune clé API enregistrée pour ${provider.label}.`);
  const model = opts?.model || provider.defaultModel;

  if (provider.id === "claude") {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n") || undefined;
    const chat = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role, content: m.content }));
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: opts?.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({ model, max_tokens: 1024, system, messages: chat }),
    });
    if (!res.ok) throw new Error(`Claude — HTTP ${res.status} : ${await readError(res)}`);
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = (data.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("")
      .trim();
    if (!text) throw new Error("Claude — réponse inattendue du modèle.");
    return text;
  }

  if (provider.id === "gemini") {
    const system = messages.find((m) => m.role === "system")?.content;
    const contents = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        signal: opts?.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents,
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        }),
      }
    );
    if (!res.ok) throw new Error(`Gemini — HTTP ${res.status} : ${await readError(res)}`);
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    if (!text) throw new Error("Gemini — réponse inattendue du modèle.");
    return text;
  }

  const baseUrls: Record<"mistral" | "openai" | "deepseek", string> = {
    mistral: "https://api.mistral.ai/v1",
    openai: "https://api.openai.com/v1",
    deepseek: "https://api.deepseek.com/v1",
  };
  return openAiCompatibleChat(baseUrls[provider.id], apiKey, model, messages, provider.label);
}
