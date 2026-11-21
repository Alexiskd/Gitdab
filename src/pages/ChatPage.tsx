import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";

type ChatMessage = { role: "user" | "assistant"; content: string };

export default function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    setError(null);
    const history: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(history);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? `Erreur HTTP ${res.status}`);
      setMessages([...history, { role: "assistant", content: data.reply ?? "" }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="max-w-[820px] mx-auto">
      <h1 className="text-2xl font-bold mt-2 mb-1">Chat Mistral</h1>
      <p className="text-muted text-[13px] mt-0 mb-4">
        Modèle <code>mistral-small-latest</code> via le SDK TypeScript officiel. La clé{" "}
        <code>MISTRAL_API_KEY</code> reste côté serveur (endpoint <code>POST /api/chat</code>).
      </p>

      <div className="border border-line rounded-[10px] bg-sunken overflow-hidden">
        <div className="h-[calc(100vh-330px)] min-h-[320px] overflow-y-auto px-4 py-4 flex flex-col gap-3">
          {messages.length === 0 && !loading && (
            <p className="text-muted text-center my-auto">
              Posez une question à Mistral…
            </p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-[10px] px-3 py-2 whitespace-pre-wrap break-words text-[14px] ${
                  m.role === "user"
                    ? "bg-accent text-canvas"
                    : "bg-surface border border-hairline text-fg"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-muted text-[13px]">Mistral réfléchit…</div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="px-4 py-2 text-danger text-[13px] border-t border-line bg-surface">
            {error}
          </div>
        )}

        <form onSubmit={send} className="flex gap-2 p-3 border-t border-line bg-surface">
          <TextField
            fullWidth
            size="small"
            variant="outlined"
            placeholder="Votre message…"
            aria-label="Message"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <Button type="submit" variant="contained" disabled={loading || !input.trim()}>
            Envoyer
          </Button>
        </form>
      </div>
    </section>
  );
}
