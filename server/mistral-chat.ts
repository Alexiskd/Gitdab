import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { Mistral } from "@mistralai/mistralai";

export const MISTRAL_MODEL = "mistral-small-latest";

const ROLES = new Set(["system", "user", "assistant"]);
const MAX_MESSAGES = 50;
const MAX_CONTENT_LENGTH = 8_000;
const MAX_BODY_BYTES = 256_000;

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
type RawMessage = { role?: unknown; content?: unknown };

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk: Buffer) => {
      data += chunk.toString("utf8");
      if (data.length > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error("corps trop volumineux"));
      }
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

export function mistralChatPlugin(options: { apiKey?: string } = {}): Plugin {
  let client: Mistral | null = null;

  function getClient(): Mistral | null {
    const apiKey = process.env.MISTRAL_API_KEY ?? options.apiKey;
    if (!apiKey) return null;
    client ??= new Mistral({ apiKey });
    return client;
  }

  async function handler(req: IncomingMessage, res: ServerResponse) {
    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Méthode non autorisée : POST attendu." });
      return;
    }
    const mistral = getClient();
    if (!mistral) {
      sendJson(res, 500, {
        error:
          "MISTRAL_API_KEY non définie côté serveur — renseignez .env (voir .env.example).",
      });
      return;
    }
    let messages: ChatMessage[];
    try {
      const raw = JSON.parse(await readBody(req)) as { messages?: unknown };
      if (!Array.isArray(raw.messages)) throw new Error("champ « messages » requis");
      messages = (raw.messages as RawMessage[])
        .filter(
          (m): m is RawMessage & { role: string; content: string } =>
            !!m &&
            typeof m === "object" &&
            typeof m.role === "string" &&
            ROLES.has(m.role) &&
            typeof m.content === "string" &&
            m.content.trim().length > 0
        )
        .slice(-MAX_MESSAGES)
        .map((m) => ({
          role: m.role as ChatMessage["role"],
          content: m.content.slice(0, MAX_CONTENT_LENGTH),
        }));
      if (messages.length === 0) throw new Error("aucun message valide");
    } catch (err) {
      sendJson(res, 400, {
        error: `Requête invalide : ${
          err instanceof Error ? err.message : 'JSON attendu : { "messages": [{ "role", "content" }] }'
        }`,
      });
      return;
    }
    try {
      const completion = await mistral.chat.complete({ model: MISTRAL_MODEL, messages });
      const content = completion.choices?.[0]?.message?.content;
      sendJson(res, 200, {
        reply: typeof content === "string" ? content : JSON.stringify(content ?? ""),
      });
    } catch (err) {
      sendJson(res, 502, {
        error: `API Mistral indisponible : ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  return {
    name: "gitdab-mistral-chat",
    configureServer(server) {
      server.middlewares.use("/api/chat", handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/chat", handler);
    },
  };
}
