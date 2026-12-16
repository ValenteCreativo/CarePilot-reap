"use client";
import { careError } from "@/lib/care/presentation";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Check,
  CalendarDays,
  LoaderCircle,
  Send,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { Agreement, CareMember } from "@/lib/care/types";
import type { CareChatAction, CareChatResponse } from "@/lib/care/chat";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  actions?: CareChatAction[];
  applied?: boolean;
  dismissed?: boolean;
  shopping?: CareChatResponse["shopping"];
  research?: CareChatResponse["research"];
  shoppingError?: string;
};
type Props = {
  active?: boolean;
  historyKey: string;
  person: string;
  actor: string;
  today: string;
  team: CareMember[];
  tasks: Agreement[];
  onApply: (actions: CareChatAction[]) => boolean;
  onShop: (query: string) => void;
};
const suggestions = [
  "Ayúdame a organizar una cita",
  "Ayúdame a repartir los pendientes",
  "Busca jabón para el cuidado semanal",
];
export default function CareChat({
  active = false,
  historyKey,
  person,
  actor,
  today,
  team,
  tasks,
  onApply,
  onShop,
}: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hola, soy Quak 👋 Estoy aquí para acompañarte. Cuéntame qué necesitan hoy y preparemos el siguiente paso: organizar citas, repartir tareas o investigar productos y precios.",
    },
  ]);
  const [loadedHistoryKey, setLoadedHistoryKey] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  useEffect(() => {
    let restored: Message[] = [];
    try {
      const value: unknown = JSON.parse(sessionStorage.getItem(`carepilot-quak:${historyKey}`) || "null");
      if (Array.isArray(value) && value.length <= 60 && value.every((item) =>
        item && typeof item === "object" && (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" && item.content.length > 0 && item.content.length <= 4000)) {
        restored = value.map((item) => ({ id: crypto.randomUUID(), role: item.role, content: item.content }));
      }
    } catch { /* Storage is optional; never block a conversation. */ }
    const frame = requestAnimationFrame(() => {
    setMessages(restored.length ? restored : [{ id: "welcome", role: "assistant", content: "Hola, soy Quak 👋 ¿Qué necesitan organizar hoy?" }]);
    setLoadedHistoryKey(historyKey);
    });
    return () => cancelAnimationFrame(frame);
  }, [historyKey]);
  useEffect(() => {
    if (loadedHistoryKey !== historyKey) return;
    try {
      sessionStorage.setItem(`carepilot-quak:${historyKey}`, JSON.stringify(messages.slice(-60).map(({ role, content }) => ({ role, content }))));
    } catch { /* The current conversation remains available in memory. */ }
  }, [messages, historyKey, loadedHistoryKey]);
  function resetConversation() {
    if (inFlight.current) return;
    setMessages([{ id: "welcome", role: "assistant", content: "Hola, soy Quak 👋 ¿Qué necesitan organizar hoy?" }]);
    setText("");
    setError("");
    try { sessionStorage.removeItem(`carepilot-quak:${historyKey}`); } catch { /* Optional storage. */ }
  }
  useEffect(() => {
    if (open) panel.current?.showModal();
    else panel.current?.close();
  }, [open]);
  useEffect(() => {
    if (open) end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy, open]);
  useEffect(() => {
    if (!active) return;
    const frame = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(frame);
  }, [active]);
  useEffect(() => {
    const launch = () => setOpen(true);
    window.addEventListener("carepilot-open-quak", launch);
    return () => window.removeEventListener("carepilot-open-quak", launch);
  }, []);
  useEffect(() => {
    const research = (event: Event) => {
      const query = (event as CustomEvent<{query:string}>).detail?.query;
      if (query) {setText(`Busca opciones de ${query}.`);setOpen(true);}
    };
    window.addEventListener("carepilot-research",research);
    return () => window.removeEventListener("carepilot-research",research);
  }, []);
  async function send(message = text) {
    if (!message.trim() || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setText("");
    const next: Message[] = [
      ...messages,
      { id: crypto.randomUUID(), role: "user", content: message.trim() },
    ];
    setMessages(next);
    try {
      const response = await fetch("/api/care/chat", {
        signal: AbortSignal.timeout(50_000),
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next
            .slice(-16)
            .map((m) => ({ role: m.role, content: m.content })),
          context: {
            person,
            actorId: actor,
            today,
            team: team.map((m) => ({ id: m.id, name: m.name })),
            tasks: tasks.slice(-100).map((t) => ({
              id: t.id,
              title: t.title,
              owner: t.owner,
              payer: t.payer,
              date: t.date,
              completed: t.completed,
            })),
          },
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "No pudimos conectar con Quak.");
      const reply = result as CareChatResponse;
      setMessages((current) => [
        ...current.map((m) =>
          m.actions?.length && !m.applied ? { ...m, dismissed: true } : m,
        ),
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: reply.reply,
          actions: reply.actions,
          shopping: reply.shopping,
          research: reply.research,
          shoppingError: reply.shoppingError,
        },
      ]);
    } catch (failure) {
      setError(
        failure instanceof Error && (failure.name === "TimeoutError" || failure.name === "AbortError")
          ? "Quak está tardando más de lo habitual. Tu mensaje está listo para reintentar."
          : careError(failure, "No pudimos conectar con Quak. Tu mensaje sigue listo para reintentar."),
      );
      setText(message);
    } finally {
      inFlight.current = false;
      setBusy(false);
      input.current?.focus();
    }
  }
  useEffect(() => {
    if (!open || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const resize = () => panel.current?.style.setProperty("--quak-available-height", `${Math.max(260, viewport.height - 12)}px`);
    resize();
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, [open]);
  function close() {
    setOpen(false);
    launcher.current?.focus();
  }
  const name = (id: string) =>
    team.find((m) => m.id === id)?.name || "Por asignar";
  return (
    <>
      <section className="cuak-banner">
        <div className="quak-portrait">
          <Image
            src="/images/logos/otters.png"
            alt="Quak, tu compañero de cuidado"
            width={145}
            height={145}
            priority
          />
        </div>
        <div className="quak-welcome">
          <span className="eyebrow">TU COMPAÑERO DE CUIDADO</span>
          <h2>¿Lo organizamos juntos?</h2>
          <p>
            Quak te ayuda a encontrar el siguiente paso.
          </p>
          <button
            ref={launcher}
            className="primary-action"
            onClick={() => setOpen(true)}
          >
            <Sparkles size={16} /> Hablar con Quak <span>↗</span>
          </button>
        </div>
        <span className="quak-sparkle" aria-hidden="true">
          ✳
        </span>
      </section>
      <dialog
        ref={panel}
        className="cuak-panel"
        aria-labelledby="cuak-title"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClose={() => setOpen(false)}
      >
        <header className="cuak-header">
          <span className="cuak-avatar">
            <Image
              src="/images/logos/otters.png"
              alt=""
              width={42}
              height={42}
            />
          </span>
          <div>
            <h2 id="cuak-title">Quak</h2>
            <p>
              <span className="cuak-dot" /> Tu compañero de cuidado
            </p>
          </div>
          <button aria-label="Cerrar conversación" onClick={close}>
            <X size={21} />
          </button>
        </header>
        <button className="text-action quak-reset" disabled={busy} onClick={resetConversation}>Nueva conversación</button>
        <div
          className="cuak-conversation"
          role="log"
          aria-label="Conversación con Quak"
          aria-live="polite"
        >
          <div className="cuak-context">
            Cuidando a {person} · {team.length} personas en el círculo
          </div>
          {messages.map((m) => (
            <article key={m.id} className={`cuak-message cuak-${m.role}`}>
              <small>{m.role === "assistant" ? "Quak" : "Tú"}</small>
              <p>{m.content}</p>
              {m.shopping && (
                <div className="cuak-shopping">
                  {m.shoppingError && <p role="status">{careError(m.shoppingError, "No pudimos completar la búsqueda. Puedes cambiar los términos e intentarlo de nuevo.")}</p>}
                  {m.research && (
                    <>
                      <strong>Fuentes consultadas · {m.research.query}</strong>
                      {m.research.sources.map((source) => (
                        <div key={source.url}>
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {source.title}
                          </a>
                          <p>{source.excerpt.slice(0, 280)}</p>
                          <small>
                            {new Date(source.consultedAt).toLocaleString(
                              "es-MX",
                            )}
                          </small>
                          {source.prices.map((price, i) => (
                            <p key={i}>
                              {price.evidence} ·{" "}
                              {price.currency || "moneda sin confirmar"} ·
                              referencia
                            </p>
                          ))}
                        </div>
                      ))}
                      <strong>Opciones disponibles</strong>
                      {m.research.candidates.map((candidate) => (
                        <p key={candidate.variantId}>
                          {candidate.name} · {candidate.merchant} ·{" "}
                          {candidate.price.amount} {candidate.price.currency}{" "}
                          (precio de catálogo; por confirmar)
                        </p>
                      ))}
                      {!m.research.candidates.length && (
                        <p>No se confirmaron productos disponibles.</p>
                      )}
                      {m.research.errors.length > 0 && (
                        <p>Algunas fuentes no se pudieron confirmar. Puedes repetir la búsqueda.</p>
                      )}
                    </>
                  )}
                  <button
                    className="primary-action"
                    onClick={() => {
                      if (m.research)
                        try {
                          sessionStorage.setItem(
                            "cuak-shopping-research",
                            JSON.stringify(m.research),
                          );
                        } catch {
                          /* A fresh search is still available. */
                        }
                      close();
                      onShop(m.shopping!.query);
                    }}
                  >
                    Seguir buscando con Quak ↗
                  </button>
                  <small>
                    Los precios son referencias; no se realiza ninguna compra.
                  </small>
                </div>
              )}
              {!!m.actions?.length && (
                <div className="cuak-actions">
                  <span className="cuak-eyebrow">
                    {m.applied ? "CAMBIOS APLICADOS" : "PROPUESTA PARA TU PLAN"}
                  </span>
                  {m.actions.map((action, i) => (
                    <div className="cuak-action" key={i}>
                      {action.type === "rename_person" ? (
                        <Sparkles size={17} />
                      ) : action.kind === "study" ? (
                        <CalendarDays size={17} />
                      ) : (
                        <Users size={17} />
                      )}
                      <div>
                        <strong>
                          {action.type === "rename_person"
                            ? `Cuidando a ${action.title}`
                            : action.title}
                        </strong>
                        {action.type !== "rename_person" && (
                          <span>
                            {name(action.owner)} ·{" "}
                            {action.date ||
                              action.due ||
                              "Fecha por confirmar"}
                            {action.budget !== null &&
                              ` · Hasta $${action.budget} MXN · a cargo de ${name(action.payer)}`}
                          </span>
                        )}
                        <small>{action.reason}</small>
                        {action.clinical && (
                          <small>
                            Confirma las indicaciones y disponibilidad con el profesional de salud.
                          </small>
                        )}
                      </div>
                    </div>
                  ))}
                  {m.applied ? (
                    <p className="cuak-applied">
                      <Check size={16} /> Listo, ya aparece en tu plan.
                    </p>
                  ) : m.dismissed ? (
                    <small>Esta propuesta fue descartada.</small>
                  ) : (
                    <>
                      <button
                        className="primary-action"
                        disabled={busy}
                        onClick={() => {
                          if (onApply(m.actions!)) {
                            setError("");
                            setMessages((current) =>
                              current.map((item) =>
                                item.id === m.id
                                  ? { ...item, applied: true }
                                  : item,
                              ),
                            );
                          } else
                            setError(
                              "El equipo o el plan cambió. Pide a Quak actualizar la propuesta.",
                            );
                        }}
                      >
                        Aplicar al plan <Check size={16} />
                      </button>
                      <button
                        className="text-action"
                        disabled={busy}
                        onClick={() =>
                          setMessages((current) =>
                            current.map((item) =>
                              item.id === m.id
                                ? { ...item, dismissed: true }
                                : item,
                            ),
                          )
                        }
                      >
                        Descartar
                      </button>
                    </>
                  )}
                </div>
              )}
            </article>
          ))}
          {busy && (
            <div className="cuak-thinking" role="status">
              <LoaderCircle size={17} className="care-spin" /> Quak está organizando los siguientes pasos…
            </div>
          )}
          <div ref={end} />
        </div>
        {messages.length === 1 && (
          <div className="cuak-suggestions">
            {suggestions.map((s) => (
              <button key={s} disabled={busy} onClick={() => send(s)}>
                {s}
                <span>↗</span>
              </button>
            ))}
          </div>
        )}
        <form
          className="cuak-composer"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <div>
            <textarea
              ref={input}
              aria-label="Mensaje para Quak"
              placeholder="Quak, ayúdame a organizar…"
              rows={2}
              maxLength={4000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button
              type="submit"
              aria-label="Enviar mensaje"
              disabled={busy || !text.trim()}
            >
              {busy ? (
                <LoaderCircle className="care-spin" size={20} />
              ) : (
                <Send size={20} />
              )}
            </button>
          </div>
          <small>
            Tú revisas y decides los cambios. Confirma las citas e indicaciones con la clínica.
          </small>
        </form>
      </dialog>
    </>
  );
}
