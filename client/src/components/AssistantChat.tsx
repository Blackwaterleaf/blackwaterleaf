import { trpc } from "@/lib/trpc";
import { readableAssistantError } from "@/lib/assistantErrors";
import { AiAccessNotice, useAiAccess } from "@/components/AiAccess";
import { Loader2, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Streamdown } from "streamdown";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string; error?: boolean };
type Realm = "botany" | "aquarium" | "terrarium";

const REALM_OPTIONS: Array<{ value: Realm | ""; label: string }> = [
  { value: "", label: "Allgemein" },
  { value: "botany", label: "Botanik" },
  { value: "aquarium", label: "Aquaristik" },
  { value: "terrarium", label: "Terraristik" },
];

const EXAMPLES = [
  "Wie pflege ich Javafarn im Schwarzwasser-Aquarium?",
  "Welche Bedingungen braucht ein Nebelterrarium für Moose?",
  "Wie baue ich einen Quarantäne-Bottich für neue Wasserpflanzen?",
];

export function AssistantChat() {
  const access = useAiAccess();
  const utils = trpc.useUtils();
  const chat = trpc.assistant.chat.useMutation();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [realm, setRealm] = useState<Realm | "">("");
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, chat.isPending]);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const text = input.trim();
    if (!text || chat.isPending || !access.available) return;
    const history = messages
      .filter(message => !message.error && message.content)
      .slice(-6)
      .map(message => ({ role: message.role, content: message.content.slice(0, 1_200) }));
    setInput("");
    setDisclaimer(null);
    setMessages(current => [...current, { id: crypto.randomUUID(), role: "user", content: text }]);
    try {
      const response = await chat.mutateAsync({
        clientRequestId: crypto.randomUUID(),
        message: text,
        history,
        ...(realm ? { realm } : {}),
      });
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", content: response.answer }]);
      setDisclaimer(response.disclaimer);
      void utils.assistant.quota.invalidate();
    } catch (error) {
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", content: readableAssistantError(error), error: true }]);
      void utils.assistant.quota.invalidate();
    }
  };

  const busy = chat.isPending;
  const quotaExhausted = access.quotaExhausted;
  const canSend = access.available && !quotaExhausted && !busy && input.trim().length >= 2;

  return (
    <section className="assistant-chat glass-panel" aria-label="KI-Chat">
      <header className="assistant-chat__head">
        <div>
          <span className="eyebrow">BlackWaterLeaf KI</span>
          <h2><Sparkles size={18} /> Frag die KI</h2>
        </div>
        {access.auth.isAuthenticated ? (
          <p className="assistant-chat__quota" data-empty={quotaExhausted || undefined}>
            {access.quota.isLoading ? "Kontingent wird geladen …" : quotaExhausted ? "Tageskontingent aufgebraucht" : `Heute noch ${access.remaining ?? "–"} von ${access.limit} Anfragen`}
          </p>
        ) : null}
      </header>

      <AiAccessNotice access={access} returnTo="/assistant?tab=chat" />

      {access.available ? (
        <>
          <div className="assistant-chat__log" ref={listRef} role="log" aria-live="polite">
            {messages.length === 0 && !busy ? (
              <div className="assistant-chat__empty">
                <p>Stelle Fragen zu Botanik, Aquaristik und Terraristik – etwa zu Pflege, Haltung oder Einrichtung.</p>
                <div className="assistant-chat__examples">
                  {EXAMPLES.map(example => (
                    <button key={example} type="button" className="secondary-action" onClick={() => setInput(example)}>{example}</button>
                  ))}
                </div>
              </div>
            ) : null}
            {messages.map(message => (
              <article key={message.id} className={`assistant-chat__bubble assistant-chat__bubble--${message.role}`} data-error={message.error || undefined}>
                <span className="assistant-chat__role">{message.role === "user" ? "Du" : "KI"}</span>
                {message.role === "assistant" && !message.error ? <Streamdown>{message.content}</Streamdown> : <p>{message.content}</p>}
              </article>
            ))}
            {busy ? (
              <article className="assistant-chat__bubble assistant-chat__bubble--assistant" role="status">
                <span className="assistant-chat__role">KI</span>
                <p><Loader2 className="spin" size={16} /> Die KI denkt nach …</p>
              </article>
            ) : null}
          </div>
          {disclaimer ? <p className="assistant-chat__disclaimer">{disclaimer}</p> : null}
          <form className="assistant-chat__form" onSubmit={event => void send(event)}>
            <label className="field assistant-chat__realm">
              <span>Bereich</span>
              <select value={realm} onChange={event => setRealm(event.target.value as Realm | "")}>
                {REALM_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <textarea
              value={input}
              onChange={event => setInput(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  if (canSend) void send();
                }
              }}
              rows={2}
              maxLength={1200}
              placeholder={quotaExhausted ? "Tageskontingent aufgebraucht – morgen wieder verfügbar." : "Deine Frage …"}
              disabled={quotaExhausted || busy}
              aria-label="Frage an die KI"
            />
            <button type="submit" className="primary-action" disabled={!canSend}>
              {busy ? <Loader2 className="spin" size={16} /> : <Send size={16} />}
              Senden
            </button>
          </form>
        </>
      ) : null}
    </section>
  );
}
