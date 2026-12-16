"use client";
import { careError } from "@/lib/care/presentation";
import { useEffect, useRef, useState } from "react";
import { Users, Check, Copy, ArrowRight } from "lucide-react";
import type { CircleState } from "@/lib/care-circle/schema";
type Member = { slot: string; name: string };
type Circle = {
  id: string;
  revision: number;
  slot: string;
  isOwner: boolean;
  state: CircleState;
  members: Member[];
};
async function api(path: string, payload?: unknown) {
  const r = await fetch(
    path,
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : { cache: "no-store" },
  );
  const d = await r.json();
  if (!r.ok) throw new Error(careError(d.message, "No fue posible sincronizar."));
  return d;
}
export default function CareCircle({
  state,
  onLoad,
  onMembers,
  loaded,
}: {
  state: CircleState;
  onLoad: (s: CircleState) => void;
  onMembers: (m: Member[], slot: string) => void;
  loaded: boolean;
}) {
  const [circle, setCircle] = useState<Circle | null>(null),
    [status, setStatus] = useState("Plan privado en este dispositivo"),
    [error, setError] = useState(""),
    [onboard, setOnboard] = useState(false),
    [invite, setInvite] = useState(""),
    [link, setLink] = useState(""),
    [busy, setBusy] = useState(false);
  const latest = useRef(state),
    current = useRef<Circle | null>(null),
    ack = useRef(""),
    working = useRef(false),
    onLoadRef = useRef(onLoad),
    onMembersRef = useRef(onMembers);
  useEffect(() => {
    latest.current = state;
    onLoadRef.current = onLoad;
    onMembersRef.current = onMembers;
  }, [state, onLoad, onMembers]);
  const accept = (c: Circle) => {
    current.current = c;
    localStorage.setItem("carepilot-circle-id", c.id);
    ack.current = JSON.stringify(c.state);
    latest.current = c.state;
    setCircle(c);
    onLoadRef.current(c.state);
    onMembersRef.current(c.members, c.slot);
    setStatus("Plan compartido · actualizado");
  };
  useEffect(() => {
    if (!loaded) return;
    let stopped = false;
    const token = new URL(location.href).searchParams.get("invite");
    const onboardingFrame = requestAnimationFrame(() => {
      if (token) {
        setInvite(token);
        setOnboard(true);
      } else {
        try { if (!localStorage.getItem("carepilot-onboarded")) setOnboard(true); } catch { setOnboard(true); }
      }
    });
    const refresh = async () => {
      if (working.current) return;
      try {
        const selectedId = localStorage.getItem("carepilot-circle-id");
        let d = await api(
          selectedId ? `/api/care/circle?id=${selectedId}` : "/api/care/circle",
        );
        if (!d.circle && selectedId) d = await api("/api/care/circle");
        if (!stopped && d.circle && !token) {
          accept(d.circle);
          setOnboard(false);
        }
      } catch {
        /* A private plan works before signing in. */
      }
    };
    void refresh();
    window.addEventListener("carepilot-session", refresh);
    return () => {
      stopped = true;
      cancelAnimationFrame(onboardingFrame);
      window.removeEventListener("carepilot-session", refresh);
    };
    // Initial shared snapshot is loaded once; subsequent snapshots use revision polling.
  }, [loaded]);
  useEffect(() => {
    if (!circle) return;
    let stopped = false;
    const sync = async () => {
      if (working.current || stopped || document.visibilityState !== "visible")
        return;
      working.current = true;
      try {
        const c = current.current;
        if (!c) return;
        const snapshot = latest.current;
        if (JSON.stringify(snapshot) !== ack.current) {
          setStatus("Guardando plan compartido…");
          const d = await api("/api/care/circle", {
            action: "save",
            circleId: c.id,
            revision: c.revision,
            state: snapshot,
          });
          c.revision = d.revision;
          ack.current = JSON.stringify(snapshot);
          setStatus("Plan compartido · guardado");
          setError("");
        } else {
          const d = await api(`/api/care/circle?id=${c.id}`);
          if (!d.circle) throw new Error("El círculo no está disponible en este momento.");
          if (JSON.stringify(latest.current) === ack.current) {
            if (d.circle.revision !== c.revision) accept(d.circle);
            else if (
              JSON.stringify(c.members) !== JSON.stringify(d.circle.members)
            ) {
              c.members = d.circle.members;
              onMembersRef.current(d.circle.members, c.slot);
              setCircle({ ...c });
            }
          }
          setStatus("Plan compartido · actualizado");
        }
      } catch (e) {
        setError(careError(e, "No se pudo sincronizar. Tus cambios siguen en este dispositivo."));
        setStatus("Cambios guardados en este dispositivo · sin sincronizar");
      } finally {
        working.current = false;
      }
    };
    const timer = setInterval(sync, 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // circle object is stable across local edits; refs protect in-flight snapshots.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [circle?.id]);
  async function setup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    working.current = true;
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      try {
        await api("/api/care/agent/session");
      } catch {
        await api("/api/care/demo", {});
      }
      window.dispatchEvent(new Event("carepilot-session"));
      let id: string;
      if (invite) {
        const d = await api("/api/care/circle", {
          action: "join",
          token: invite,
          name: f.get("name"),
        });
        id = d.id;
      } else {
        const person = String(f.get("person") || "Mamá");
        const title = String(f.get("need") || "Acompañarnos en equipo");
        const task = {
          id: crypto.randomUUID(),
          title,
          kind: /schedule|appointment|therapy|visit/i.test(title)
            ? "study"
            : /restock|soap|supplies/i.test(title)
              ? "supplies"
              : "task",
          owner: "vale",
          payer: "vale",
          budget: null,
          date: new Date().toLocaleDateString("en-CA"),
          due: "Hoy",
          clinical: /schedule|appointment|therapy|visit/i.test(title),
          approval: "pending",
          completed: false,
          evidence: "Agregado al crear el círculo.",
          inference: "",
        };
        const d = await api("/api/care/circle", {
          action: "create",
          name: f.get("name"),
          state: {
            person,
            tasks: [...latest.current.tasks, task],
            receipts: latest.current.receipts,
          },
        });
        id = d.id;
      }
      const d = await api(`/api/care/circle?id=${id}`);
      accept(d.circle);
      localStorage.setItem("carepilot-onboarded", "true");
      setOnboard(false);
      setInvite("");
      history.replaceState(null, "", "/app?view=overview");
    } catch (e) {
      setError(careError(e, "No fue posible iniciar tu círculo."));
    } finally {
      setBusy(false);
      working.current = false;
    }
  }
  async function inviteCaregiver() {
    setBusy(true);
    setError("");
    try {
      const d = await api("/api/care/circle", {
        action: "invite",
        circleId: circle!.id,
      });
      setLink(location.origin + d.path);
    } catch (e) {
      setError(careError(e, "No fue posible crear la invitación."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="circle-panel">
      <div className="circle-bar">
        <Users size={18} />
        <div>
          <strong>
            {circle
              ? `${circle.members.length} integrantes`
              : "Mi círculo"}
          </strong>
          <span role="status">{status}</span>
        </div>
        {circle?.isOwner ? (
          <button
            className="secondary-action"
            disabled={busy}
            onClick={inviteCaregiver}
          >
            Invitar a un cuidador
          </button>
        ) : (
          !circle && (
            <button
              className="secondary-action"
              onClick={() => setOnboard(!onboard)}
            >
              Configurar equipo <ArrowRight size={15} />
            </button>
          )
        )}
      </div>
      {circle && <div className="people-list">{circle.members.map(member=><article key={member.slot}><span className="avatar">{member.name[0]}</span><div><h3>{member.name}{member.slot===circle.slot?" · tú":""}</h3><p>{state.tasks.filter(task=>task.owner===member.slot&&!task.completed).length} pendientes</p></div></article>)}</div>}
      {error && (
        <p role="alert" className="form-error">
          {error}
          {circle && (
            <button
              className="text-action"
              onClick={async () => {
                try {
                  const d = await api(`/api/care/circle?id=${circle.id}`);
                  accept(d.circle);
                  setError("");
                } catch {
                  setError(
                    "La versión compartida no está disponible. Tus cambios siguen en este dispositivo.",
                  );
                }
              }}
            >
              Cargar versión compartida (reemplaza cambios locales)
            </button>
          )}
        </p>
      )}
      {link && (
        <div className="invite-link">
          <label>
            Invitación privada · un cuidador · vence en 7 días
            <input readOnly value={link} />
          </label>
          <button
            className="secondary-action"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setStatus(
                  "Invitación copiada · compártela de forma privada",
                );
              } catch {
                setStatus("Selecciona y copia el enlace de invitación.");
              }
            }}
          >
            <Copy size={15} /> Copiar invitación
          </button>
        </div>
      )}
      {onboard && (
        <form className="simple-form circle-setup" onSubmit={setup}>
          <div>
            <span className="eyebrow">CONFIGURAR CÍRCULO</span>
            <h2>
              {invite ? "Únete al equipo de cuidado" : "¿A quién acompañamos?"}
            </h2>
            <p>
              El plan se compartirá con las personas que invites. Comparte el enlace solo con quienes participarán en el cuidado.
            </p>
          </div>
          <div className="form-grid">
            <label>
              Tu nombre
              <input name="name" required maxLength={60} placeholder="Alex" />
            </label>
            {!invite && (
              <>
                <label>
                  Persona a quien acompañas
                  <input
                    name="person"
                    required
                    maxLength={60}
                    defaultValue={state.person}
                  />
                </label>
                <label>
                  Primer pendiente importante
                  <input
                    name="need"
                    required
                    maxLength={180}
                    placeholder="Confirmar una cita de terapia"
                  />
                </label>
              </>
            )}
          </div>
          <div className="task-actions">
            <button className="primary-action" disabled={busy}>
              <Check size={16} />
              {busy
                ? "Preparando tu equipo…"
                : invite
                  ? "Unirme al plan compartido"
                  : "Crear nuestro plan de cuidado"}
            </button>
            {!invite && (
              <button
                type="button"
                className="text-action"
                onClick={() => {
                  localStorage.setItem("carepilot-onboarded", "true");
                  setOnboard(false);
                }}
              >
                Seguir explorando en privado
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
