"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Heart,
  Users,
  Activity,
  ClipboardCheck,
  FileText,
  Mic,
  MoreHorizontal,
  LayoutGrid,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Wallet,
  X,
} from "lucide-react";
import CareChat from "./chat";
import InstallButton from "@/components/pwa/install";
import CareCircle from "./circle";
import ExpenseTracker, { type LocalReceipt } from "./expense-tracker";
import type { CircleState } from "@/lib/care-circle/schema";
import CareAgent from "./agent";
import type { CareChatAction } from "@/lib/care/chat";
import { members, type Agreement } from "@/lib/care/types";

type View = "overview" | "clinical" | "calendar" | "payments" | "circle" | "quak";
type Task = Agreement & { started?: boolean; recurring?: boolean };
type Flow = "task" | "appointment" | "expense" | null;
const defaultTeam = members.filter((m) => !m.roles.includes("recipient"));
const money = (v: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(
    v,
  );
const dateLabel = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
  });
const localDate = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const stageOf = (t: Task) =>
  t.completed ? "done" : t.started ? "doing" : "todo";



function demoTasks(today: string): Task[] {
    const base = {
      payer: "vale",
      due: "Esta semana",
      approval: "pending" as const,
      completed: false,
      evidence: "Plan ficticio de cuidado",
      inference: "",
      date: today,
    };
    return [
      {
        ...base,
        id: crypto.randomUUID(),
        title: "Terapia física de Elena",
        date: new Date(new Date(`${today}T12:00:00`).getTime() + 2 * 86400000).toLocaleDateString("en-CA"),
        kind: "study",
        owner: "guille",
        budget: 900,
        clinical: true,
      },
      {
        ...base,
        id: crypto.randomUUID(),
        title: "Revisar inventario de medicamentos",
        kind: "supplies",
        owner: "guille",
        budget: 360,
        clinical: false,
        recurring: true,
      },
      {
        ...base,
        id: crypto.randomUUID(),
        title: "Preparar comida y registrar hidratación",
        kind: "task",
        owner: "vale",
        budget: null,
        clinical: false,
        started: true,
      },
      { ...base, id: crypto.randomUUID(), title: "Acompañar la caminata de Elena", kind: "task", owner: "vale", budget: null, clinical: false, completed: true },
    ];
}

export default function CareWorkspace({
  initialView = "overview",
  demo = false,
}: {
  initialView?: View;
  expensesFocus?: boolean;
  demo?: boolean;
}) {
  const storageKey = demo ? "carepilot-demo-workspace-v1" : "carepilot-workspace-v2";
  const [team, setTeam] = useState(defaultTeam.map(m => ({...m, name: demo && m.id === "helper" ? "Lucía" : m.name})));
  const name = (id: string) =>
    team.find((m) => m.id === id)?.name || "Sin asignar";
  const [receipts, setReceipts] = useState<LocalReceipt[]>([]);
  const [view, setView] = useState<View>(initialView);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [person, setPerson] = useState("Elena");
  const [actor, setActor] = useState("vale");
  const [today, setToday] = useState("");
  const [month, setMonth] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  const [flow, setFlow] = useState<Flow>(null);
  const [notice, setNotice] = useState("");
  const [removed, setRemoved] = useState<Task | null>(null);
  const [purchase, setPurchase] = useState({ query: "", instruction: "" });
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const date = localDate();
      setToday(date);
      setMonth(date.slice(0, 7));
      setSelectedDay(date);
      const params = new URL(window.location.href).searchParams;
      const initialView = params.has("invite") ? "circle" : params.get("view");
      if (
        initialView === "circle" ||
        initialView === "quak" ||
        initialView === "clinical" ||
        initialView === "overview" ||
        initialView === "calendar" ||
        initialView === "payments"
      )
        setView(initialView);
      else if (params.has("run")) setView("payments");
      if (params.get("query"))
        setPurchase({
          query: params.get("query")!.slice(0, 160),
          instruction: "",
        });
      try {
        const savedReceipts = JSON.parse(
          localStorage.getItem(`${storageKey}-receipts`) || "[]",
        );
        if (Array.isArray(savedReceipts))
          setReceipts(
            savedReceipts
              .filter(
                (r) =>
                  r &&
                  typeof r.amount === "number" &&
                  Number.isFinite(r.amount) &&
                  r.amount >= 0 &&
                  ["MXN", "USD", "SGD"].includes(r.currency) &&
                  typeof r.title === "string" &&
                  typeof r.id === "string",
              )
              .slice(0, 200),
          );
        const savedPerson = localStorage.getItem(`${storageKey}-person`);
        if (savedPerson && savedPerson.length <= 80) setPerson(savedPerson);
        const saved: unknown = JSON.parse(
          localStorage.getItem(storageKey) || "[]",
        );
        if (Array.isArray(saved))
          setTasks(
            saved
              .filter(
                (t): t is Task =>
                  t &&
                  typeof t.id === "string" &&
                  typeof t.title === "string" &&
                  ["task", "study", "supplies", "medication"].includes(
                    t.kind,
                  ) &&
                  ["vale", "guille", "helper"].includes(t.owner) &&
                  ["vale", "guille", "helper"].includes(t.payer) &&
                  typeof t.date === "string" &&
                  (!t.date || /^\d{4}-\d{2}-\d{2}$/.test(t.date)) &&
                  typeof t.completed === "boolean" &&
                  (t.budget === null ||
                    (typeof t.budget === "number" &&
                      Number.isFinite(t.budget) &&
                      t.budget >= 0)),
              )
              .slice(0, 200),
          );
      } catch {
        /* The workspace remains usable without browser storage. */
      }
      if (demo) {
        try {
          const existing = JSON.parse(localStorage.getItem(storageKey) || "[]");
          if (Array.isArray(existing) && !existing.length) {
            setTasks(demoTasks(date));
            const savedDemoReceipts = JSON.parse(localStorage.getItem(`${storageKey}-receipts`) || "[]");
            if (Array.isArray(savedDemoReceipts) && !savedDemoReceipts.length) setReceipts([
              { id: "demo-therapy", title: "Terapia física de Elena", amount: 900, currency: "MXN", date, reference: "Ejemplo ficticio · sin transferencia", source: "demo" },
              { id: "demo-supplies", title: "Insumos de cuidado", amount: 360, currency: "MXN", date, reference: "Ejemplo ficticio · sin transferencia", source: "demo" },
            ]);
            setPerson("Elena");
          }
        } catch { /* Do not replace unrecognized stored data. */ }
      }
      setLoaded(true);
    });
    return () => cancelAnimationFrame(frame);
  // The route remounts this workspace when demo mode changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!loaded) return;
    window.scrollTo({ top: 0, behavior: "auto" });
    const url = new URL(window.location.href);
    url.searchParams.set("view", view);
    document.title = `${({overview: "Hoy", calendar: "Agenda", clinical: "Plan clínico", payments: "Gastos", circle: "Círculo", quak: "Quak"})[view]} · CarePilot`;
    const route = url.pathname.startsWith("/app") ? (view === "payments" ? "/app/gastos" : "/app") : url.pathname;
    window.history.replaceState(null, "", route + url.search);
    try {
      localStorage.setItem(`${storageKey}-person`, person);
    } catch {
      /* Session stays usable. */
    }
  }, [view, loaded, person, storageKey]);
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem(storageKey, JSON.stringify(tasks));
      } catch {
        /* Keep the current session usable. */
      }
  }, [tasks, loaded, storageKey]);
  useEffect(() => {
    if (loaded) {
      try { localStorage.setItem(`${storageKey}-receipts`, JSON.stringify(receipts)); } catch { /* Keep session usable when storage is unavailable. */ }
    }
  }, [receipts, loaded, storageKey]);
  useEffect(() => {
    if (flow) {
      opener.current = document.activeElement as HTMLElement;
      dialog.current?.showModal();
    } else {
      dialog.current?.close();
      opener.current?.focus();
    }
  }, [flow]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => {
        setNotice("");
        setRemoved(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  function open(kind: Flow) {
    setFlow(kind);
  }
  function shop(query: string, task?: Task) {
    setPurchase({
      query: query.slice(0, 160),
      instruction: `Busca ${query}. ${task ? name(task.owner) : "Guille"} coordina y yo reviso un presupuesto máximo de ${task?.budget ?? 700} MXN.`,
    });
    setView("payments");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function saveTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const title = String(data.get("title") || "").trim();
    if (!title) return;
    const budget = String(data.get("budget") || "");
    setTasks((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        title,
        kind:
          flow === "appointment"
            ? "study"
            : flow === "expense"
              ? "supplies"
              : "task",
        owner: String(data.get("owner")),
        payer: String(data.get("payer") || actor),
        budget: budget ? Number(budget) : null,
        date: String(data.get("date") || ""),
        due: "Fecha por confirmar",
        clinical: flow === "appointment",
        approval: "pending",
        completed: false,
        evidence: "Agregado por la familia.",
        inference: "",
        recurring: data.get("recurring") === "on",
      },
    ]);
    setFlow(null);
    setNotice("Agregado a tu plan de cuidado.");
  }
  function apply(actions: CareChatAction[]) {
    if (
      actions.some(
        (a) =>
          (a.owner && !team.some((m) => m.id === a.owner)) ||
          (a.payer && !team.some((m) => m.id === a.payer)) ||
          (a.type === "update_task" && !tasks.some((t) => t.id === a.taskId)),
      )
    )
      return false;
    const rename = actions.find((a) => a.type === "rename_person");
    if (rename) setPerson(rename.title);
    setTasks((current) => [
      ...current.map((t) => {
        const a = actions.find(
          (a) => a.type === "update_task" && a.taskId === t.id,
        );
        return a
          ? { ...t, owner: a.owner, date: a.date, due: a.due || t.due }
          : t;
      }),
      ...actions
        .filter((a) => a.type === "create_task")
        .map((a) => ({
          id: crypto.randomUUID(),
          title: a.title,
          kind: a.kind,
          owner: a.owner,
          payer: a.payer,
          budget: a.budget,
          date: a.date,
          due: a.due || "Fecha por confirmar",
          clinical: a.clinical,
          approval: "pending" as const,
          completed: false,
          evidence: "Revisado con Quak.",
          inference: a.reason,
        })),
    ]);
    setNotice("Tu plan de cuidado está actualizado.");
    return true;
  }
  function loadExample() {
    window.location.assign("/app?demo=1");
  }
  const dailyTasks = tasks.filter((t) => t.date === today || !t.date);
  const dailyDone = dailyTasks.filter((t) => t.completed).length;
  const dailyProgress = dailyTasks.length ? Math.round(dailyDone / dailyTasks.length * 100) : 0;
  const isExample = tasks.some((t) => ["Sample care plan", "Plan ficticio de cuidado"].includes(t.evidence));
  const pending = tasks.filter((t) => !t.completed);
  const expenses = tasks.filter((t) => t.budget !== null);
  const budget = expenses.reduce((sum, t) => sum + (t.budget || 0), 0);
  const upcoming = pending
    .filter((t) => t.date && t.date >= today && (t.kind === "study" || t.clinical))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
  const monthDate = new Date(`${month || "2026-01"}-01T12:00:00`);
  const days = new Date(
    monthDate.getFullYear(),
    monthDate.getMonth() + 1,
    0,
  ).getDate();
  const offset = (monthDate.getDay() + 6) % 7;
  function changeMonth(n: number) {
    const d = new Date(monthDate);
    d.setMonth(d.getMonth() + n);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  function removeTask(task: Task) {
    setRemoved(task);
    setTasks((current) => current.filter((t) => t.id !== task.id));
    setNotice("Actividad eliminada del plan.");
  }
  function card(t: Task) {
    return (
      <article
        className={`task-card ${t.completed ? "is-done" : ""}`}
        key={t.id}
      >
        <div className="task-tags">
          <span className={`task-tag tag-${t.kind}`}>
            {t.kind === "study"
              ? "Cita"
              : t.kind === "supplies"
                ? "Insumos"
                : t.kind === "medication"
                  ? "Medicamento"
                  : "Cuidado diario"}
          </span>
          {t.recurring && (
            <span title="Recordatorio semanal de reposición" className="repeat-tag">
              <RefreshCw size={12} /> Semanal
            </span>
          )}
          <details className="task-menu">
            <summary aria-label={`Opciones para ${t.title}`}>
              <MoreHorizontal size={16} />
            </summary>
            {!t.completed && <button onClick={(e) => { setTasks(current => current.map(item => item.id === t.id ? {...item, started: !item.started} : item)); e.currentTarget.closest("details")?.removeAttribute("open"); }}>{t.started ? "Marcar por hacer" : "Marcar en curso"}</button>}
            <button onClick={() => removeTask(t)}>Eliminar actividad</button>
          </details>
        </div>
        <h3>{t.title}</h3>
        <div className="task-meta">
          <span className="avatar">{name(t.owner)[0]}</span>
          {name(t.owner)}
          {t.date && (
            <span className={t.date < today && !t.completed ? "overdue" : ""}>
              <CalendarDays size={12} />
              {dateLabel(t.date)}
            </span>
          )}
        </div>
        {t.budget !== null && (
          <div className="task-budget">
            <Wallet size={14} />
            <strong>{money(t.budget)}</strong>
            <small>Planeado · {name(t.payer)}</small>
          </div>
        )}
        <div className="task-actions">
          {!t.completed && (
            <button
              onClick={() => {
                setNotice("Quak: un cuidado más, en equipo. Gracias por estar presente.");
                setTasks((current) => {
                  const completing = true;
                  const next = current.map((item) =>
                    item.id === t.id
                      ? { ...item, started: true, completed: completing }
                      : item,
                  );
                  if (
                    completing &&
                    t.recurring &&
                    !current.some((item) => item.id === `${t.id}-next`)
                  ) {
                    const date = new Date(`${t.date || today}T12:00:00`);
                    date.setDate(date.getDate() + 7);
                    next.push({
                      ...t,
                      id: `${t.id}-next`,
                      date: date.toLocaleDateString("en-CA"),
                      started: false,
                      completed: false,
                    });
                  }
                  return next;
                });
              }}
            >
              <Check size={16} /> Completar
            </button>
          )}
          {t.completed && (
            <button
              onClick={() =>
                setTasks((current) =>
                  current.map((item) =>
                    item.id === t.id
                      ? { ...item, completed: false, started: false }
                      : item,
                  ),
                )
              }
            >
              Reabrir
            </button>
          )}
          {t.kind === "supplies" && !t.completed && (
            <button onClick={() => shop(t.title, t)}>Buscar productos</button>
          )}
        </div>
      </article>
    );
  }
  return (
    <div className="care-workspace" lang="es">
      <aside className="workspace-sidebar">
        <Link href="/" className="workspace-brand">
          <Image src="/images/logos/otters.png" alt="" width={39} height={39} />
          carepilot<span>CUIDAR, CON CLARIDAD.</span>
        </Link>
        <div className="care-profile">
          <span className="person-icon">
            <Heart size={21} />
          </span>
          <div>
            <small>PERSONA ACOMPAÑADA</small>
            <strong>Plan de {person}</strong>
            <span>Su cuidado, en un mismo lugar</span>
          </div>
        </div>
        <nav aria-label="Espacio de cuidado">
          {(
            [
              { id: "overview", title: "Hoy", icon: LayoutGrid },
              { id: "clinical", title: "Plan clínico", icon: Stethoscope },
              { id: "calendar", title: "Agenda", icon: CalendarDays },
              { id: "quak", title: "Quak", icon: Sparkles },
              { id: "circle", title: "Círculo", icon: Users },

            ] as const
          ).map((v) => (
            <button
              key={v.id}
              className={view === v.id ? "active" : ""}
              aria-current={view === v.id ? "page" : undefined}
              onClick={() => setView(v.id)}
            >
              <v.icon size={19} />
              {v.title}
              {v.id === "overview" && pending.length > 0 && (
                <span>{pending.length}</span>
              )}
            </button>
          ))}
          <Link className="desktop-expenses" href={demo ? "/app/gastos?demo=1" : "/app/gastos"} aria-current={view === "payments" ? "page" : undefined}><Wallet size={19} /> Gastos</Link>
        </nav>
        <div className="sidebar-bottom">
          <InstallButton className="secondary-action" />
          <div className="team-avatars">
            {team.map((m) => (
              <span className="avatar" key={m.id} title={m.name}>
                {m.name[0]}
              </span>
            ))}
            <span>Equipo de cuidado</span>
          </div>
          <p>
            Menos carga mental.
            <br />Más tiempo para estar presente.
          </p>
          <Link href="/">
            Ir al inicio <ArrowRight size={14} />
          </Link>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="workspace-topbar">
          <span>
            <span className="breadcrumb">{person} / </span>
            {view === "calendar"
              ? "Agenda"
              : view === "clinical"
                ? "Plan clínico"
              : view === "payments"
                ? "Gastos"
                : view === "circle" ? "Círculo" : view === "quak" ? "Quak" : "Hoy"}
          </span>
          <label className="identity">
            <span className="avatar">{name(actor)[0]}</span>
            <select
              aria-label="Participante del plan"
              value={actor}
              onChange={(e) => setActor(e.target.value)}
            >
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </header>
        <main className="workspace-main">
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {view === "overview"
                  ? "BUEN DÍA. AQUÍ ESTÁ LO QUE IMPORTA."
                  : view === "clinical"
                    ? "DE LA CONSULTA A UN PLAN CLARO."
                  : view === "calendar"
                    ? "HAZ LUGAR PARA LO QUE IMPORTA."
                    : view === "circle" ? "NADIE TIENE QUE CUIDAR A SOLAS." : view === "quak" ? "TU COMPAÑERO, A UN MENSAJE." : "LOS GASTOS, EN EQUIPO."}
              </span>
              <h1>
                {view === "overview"
                  ? `El cuidado de ${person}, hoy.`
                  : view === "clinical"
                    ? "Lo que dijo el médico, claro y accionable."
                  : view === "calendar"
                    ? "Tu agenda de cuidado."
                    : view === "circle" ? "Tu círculo, más cerca." : view === "quak" ? "Habla con Quak." : "Gastos claros. Cuidado compartido."}
              </h1>
              <p>
                {view === "overview"
                  ? `Un plan compartido. Un poco más de calma.`
                  : view === "clinical"
                    ? "Guarda indicaciones como actividades y consulta el contexto de tu plan."
                  : view === "calendar"
                    ? "Citas, cuidado diario y recordatorios de reposición en un calendario compartido."
                    : view === "circle" ? "Comparte el plan, acuerda responsabilidades y acompáñense en cada paso." : view === "quak" ? "Tu compañero para organizar tareas, preparar citas y aligerar el día." : "Quién pagó, cómo se divide y qué queda pendiente. En un solo lugar."}
              </p>
            </div>
            <button
              hidden={view === "payments" || view === "quak" || view === "circle"}
              className="primary-action"
              onClick={() =>
                open(
                  view === "clinical"
                    ? "appointment"
                    : view === "calendar"
                    ? "appointment"
                    : view === "payments"
                      ? "expense"
                      : "task",
                )
              }
            >
              <Plus size={17} />
              {view === "calendar"
                ? "Agregar cita"
                : view === "payments"
                  ? "Planear compra"
                  : view === "clinical"
                    ? "Agregar indicación"
                    : "Agregar pendiente"}
            </button>
          </div>
          <div hidden={view !== "circle"}>
            {demo ? <section className="circle-panel circle-people"><span className="eyebrow">UN MISMO PLAN</span><h2>El círculo de {person}</h2><p>Cada quien aporta su tiempo y compañía.</p><div className="people-list">{team.map(member => <article key={member.id}><span className="avatar">{member.name[0]}</span><div><h3>{member.name}{member.id === actor ? " · tú" : ""}</h3><p>{tasks.filter(t => t.owner === member.id && !t.completed).length} {tasks.filter(t => t.owner === member.id && !t.completed).length === 1 ? "actividad pendiente" : "actividades pendientes"}</p></div><Heart size={18} /></article>)}</div><small>Familia ficticia · cambios guardados solo en esta demostración.</small><Link className="text-action" href="/app">Crear mi propio círculo <ArrowRight size={14} /></Link></section> : <CareCircle
              loaded={loaded}
              state={{ person, tasks: tasks as CircleState["tasks"], receipts: receipts.filter((r): r is CircleState["receipts"][number] => r.source === "manual") }}
              onLoad={(s) => {
                setPerson(s.person);
                setTasks(s.tasks);
                setReceipts(s.receipts);
              }}
              onMembers={(m, slot) => {
                setTeam(
                  defaultTeam.map((member) => ({
                    ...member,
                    name:
                      m.find((p) => p.slot === member.id)?.name ||
                      (member.id === "vale"
                        ? "Coordinador"
                        : member.id === "guille"
                          ? "Cuidador 2"
                          : "Cuidador 3"),
                  })),
                );
                setActor(slot);
              }}
            />}
            <div className="device-install"><div><strong>CarePilot, siempre a mano</strong><p>Agrega tu círculo a la pantalla de inicio de tu celular.</p></div><InstallButton className="secondary-action" /></div>
          </div>
          {view === "overview" && <section className="daily-hero">
            <div className="daily-hero-copy"><span className="daily-label"><Heart size={14} /> CUIDANDO A {person.toUpperCase()}</span><h2>Cada cuidado<br />cuenta.</h2><p>{dailyDone ? "Gracias por estar presente." : "Un pequeño paso, a tu ritmo."}</p></div>
            <div className="daily-progress" role="progressbar" aria-label="Actividades de hoy completadas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={dailyProgress}><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51" /><circle cx="60" cy="60" r="51" strokeDasharray="320.44" strokeDashoffset={320.44 * (1-dailyProgress/100)} /></svg><div><strong>{dailyProgress}%</strong><span>{dailyDone} de {dailyTasks.length}</span><small>por hoy</small></div></div>
            <span className="daily-leaf" aria-hidden="true">✳</span>
          </section>}
          {(demo || isExample) && <p className="example-label">Perfil ficticio de Elena · información y gastos simulados. Sin transferencias reales.</p>}
          <div
            className={
              view === "payments" ? "payments-layout" : "workspace-grid"
            }
          >
            <div className="workspace-content">
              {view === "overview" && (
                <>
                  {pending.some((t) => t.date && t.date < today) && (
                    <section className="due-reminders">
                      <CalendarDays size={18} />
                      <div>
                        <strong>
                          {
                            pending.filter((t) => t.date && t.date < today)
                              .length
                          }{" "}
                          {pending.filter((t) => t.date && t.date < today).length === 1 ? "pendiente por atender" : "pendientes por atender"}
                        </strong>
                        <p>
                          {pending
                            .filter((t) => t.date && t.date < today)
                            .slice(0, 3)
                            .map(
                              (t) =>
                                `${t.title} · ${name(t.owner)}${t.date < today ? " (pendiente anterior)" : " (hoy)"}`,
                            )
                            .join(" / ")}
                        </p>
                      </div>
                      <button
                        className="secondary-action"
                        onClick={() => setView("calendar")}
                      >
                        Ver agenda
                      </button>
                    </section>
                  )}
                  <section className="care-board">
                    <div className="section-heading">
                      <div>
                        <h2>
                          Tu día, paso a paso <span>{dailyTasks.length}</span>
                        </h2>
                        <p>Lo pendiente, lo que está en marcha y lo que ya hiciste.</p>
                      </div>
                      {!tasks.length && (
                        <button
                          className="text-action"
                          disabled={!loaded}
                          onClick={loadExample}
                        >
                          Cargar plan de demostración <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                    <div className="board-columns">
                      {[
                        {
                          id: "todo",
                          title: "Por hacer",
                          empty: "Tu día empieza con un pequeño cuidado.",
                        },
                        {
                          id: "doing",
                          title: "En curso",
                          empty: "Comienza cuando estés listo.",
                        },
                        {
                          id: "done",
                          title: "Completado",
                          empty: "Aquí celebraremos tus pequeños pasos.",
                        },
                      ].map((stage) => (
                        <section
                          className={`board-column column-${stage.id}`}
                          key={stage.id}
                        >
                          <header>
                            <span className="stage-dot" />
                            <h3>{stage.title}</h3>
                            <span>
                              {
                                dailyTasks.filter((t) => stageOf(t) === stage.id)
                                  .length
                              }
                            </span>
                          </header>
                          <div>
                            {dailyTasks
                              .filter((t) => stageOf(t) === stage.id)
                              .map(card)}
                            {!dailyTasks.some((t) => stageOf(t) === stage.id) && (
                              <div className="board-empty">
                                <CircleDot size={22} />
                                <p>{stage.empty}</p>
                              </div>
                            )}
                          </div>
                          {stage.id === "todo" && (
                            <button
                              className="board-add"
                              onClick={() => open("task")}
                            >
                              <Plus size={15} /> Agregar actividad
                            </button>
                          )}
                        </section>
                      ))}
                    </div>
                  </section>
                  <div className="care-note">
                    <Heart size={16} />
                    <p>
                      Cuidar también es acompañarse. Comparte las responsabilidades con tu círculo.
                    </p>
                  </div>
                </>
              )}
              <div hidden={view !== "overview" && view !== "quak"}>
                <CareChat
                  key={demo ? "demo-elena" : "private"}
                  historyKey={demo ? "demo-elena" : "private"}
                  active={view === "quak"}
                  person={person}
                  actor={actor}
                  today={today}
                  team={team}
                  tasks={tasks}
                  onApply={apply}
                  onShop={shop}
                />
              </div>
              {view === "clinical" && (
                <section className="clinical-space">
                  <div className="clinical-hero">
                    <div className="clinical-icon"><Mic size={21} /></div>
                    <div>
                      <span className="eyebrow">ÚLTIMA CONSULTA · EJEMPLO FICTICIO</span>
                      <h2>Seguimiento de rehabilitación · hoy</h2>
                      <p>Ejemplo ficticio de cómo organizar una consulta. Este resumen no proviene de una grabación ni sustituye indicaciones médicas.</p>
                    </div>
                    <button className="secondary-action" onClick={() => open("appointment")}><Mic size={15} /> Agregar seguimiento</button>
                  </div>
                  <div className="clinical-grid">
                    <article className="clinical-card summary-card">
                      <div className="section-heading"><h2><Sparkles size={17} /> Resumen en claro</h2><span className="reviewed-pill">Por revisar</span></div>
                      <p className="clinical-lead">La recuperación sigue avanzando. El enfoque esta semana es mantener constancia en terapia, hidratación y descanso.</p>
                      <div className="clinical-callout"><Activity size={17} /><span><strong>Señal a vigilar</strong> Si hay confusión nueva, dolor intenso o un cambio súbito, contacten a su médico.</span></div>
                      <details><summary>Ver notas originales de la consulta</summary><p>Notas de demostración. En producción, aquí quedaría el audio, transcripción y fuente de cada indicación.</p></details>
                    </article>
                    <article className="clinical-card">
                      <div className="section-heading"><h2><ClipboardCheck size={17} /> Ejemplo de siguientes pasos</h2></div>
                      <ul className="action-list">
                        <li><span>1</span><div><strong>Confirmar terapia física</strong><small>Responsable: Guille · antes del viernes</small></div><Check size={16} /></li>
                        <li><span>2</span><div><strong>Registrar hidratación diaria</strong><small>Responsable: Vale · durante esta semana</small></div><ArrowRight size={16} /></li>
                        <li><span>3</span><div><strong>Revisar medicamento disponible</strong><small>Responsable: Vale · antes de que se agote</small></div><ArrowRight size={16} /></li>
                      </ul>
                      <button className="text-action" onClick={() => setView("overview")}>Ver el plan de cuidado <ArrowRight size={14} /></button>
                    </article>
                  </div>
                  <section className="question-card">
                    <FileText size={19} />
                    <div><strong>Preguntas para la próxima consulta</strong><p>¿Qué debemos observar? · ¿Qué conviene preguntar? · ¿Cuándo es la siguiente revisión?</p></div>
                    <button className="text-action" onClick={() => { setView("quak"); window.dispatchEvent(new Event("carepilot-open-quak")); }}>Preparar con Quak <ArrowRight size={14} /></button>
                  </section>
                </section>
              )}
              {view === "calendar" && (
                <section className="calendar-panel">
                  <div className="section-heading">
                    <h2>
                      {monthDate.toLocaleDateString("es-MX", {
                        month: "long",
                        year: "numeric",
                      })}
                    </h2>
                    <div className="month-controls">
                      <button
                        aria-label="Mes anterior"
                        onClick={() => changeMonth(-1)}
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <button
                        onClick={() => {
                          setMonth(today.slice(0, 7));
                          setSelectedDay(today);
                        }}
                      >
                        Hoy
                      </button>
                      <button
                        aria-label="Mes siguiente"
                        onClick={() => changeMonth(1)}
                      >
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  </div>
                  <div className="month-grid">
                    {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(
                      (day) => (
                        <span className="weekday" key={day}>
                          {day}
                        </span>
                      ),
                    )}
                    {Array.from({ length: offset }, (_, i) => (
                      <span className="calendar-blank" key={`blank${i}`} />
                    ))}
                    {Array.from({ length: days }, (_, i) => {
                      const date = `${month}-${String(i + 1).padStart(2, "0")}`;
                      const items = tasks.filter((t) => t.date === date);
                      return (
                        <button
                          key={date}
                          className={`calendar-day ${date === today ? "is-today" : ""} ${date === selectedDay ? "is-selected" : ""}`}
                          aria-label={`${dateLabel(date)}, ${items.length} ${items.length === 1 ? "actividad" : "actividades"}`}
                          aria-pressed={date === selectedDay}
                          onClick={() => setSelectedDay(date)}
                        >
                          <span>{i + 1}</span>
                          <div className="day-events">
                            {items.slice(0, 2).map((t) => (
                              <small key={t.id}>{t.title}</small>
                            ))}
                            {items.length > 2 && (
                              <small>+{items.length - 2} más</small>
                            )}
                          </div>
                          {items.length > 0 && <i />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="selected-day">
                    <h3>
                      {selectedDay ? dateLabel(selectedDay) : "Elige un día"}{" "}
                      <span>
                        {tasks.filter((t) => t.date === selectedDay).length}{" "}
                        actividades
                      </span>
                    </h3>
                    {tasks.filter((t) => t.date === selectedDay).map(card)}
                    {!tasks.some((t) => t.date === selectedDay) && (
                      <p>Sin actividades. Un respiro para ti.</p>
                    )}
                    <button
                      className="text-action"
                      onClick={() => open("appointment")}
                    >
                      <Plus size={15} /> Agregar a este día
                    </button>
                  </div>
                </section>
              )}
              <div hidden={view !== "payments"}>
                <ExpenseTracker
                  demo={demo}
                  planned={budget}
                  receipts={receipts}
                  onAdd={(r) => setReceipts((current) => [...current, r])}
                />
                <details className="legacy-purchases" open={Boolean(purchase.query || purchase.instruction)}><summary><Wallet size={18} /><span>Compras de prueba y presupuesto<small>Demostración sin dinero ni entregas reales</small></span></summary>
                {demo ? <p>Este perfil muestra la organización del cuidado y gastos ficticios. No inicia compras ni usa cuentas bancarias reales.</p> : <CareAgent
                  instruction={purchase.instruction}
                  productQuery={purchase.query}
                />}
                <div className="finance-summary">
                  <div>
                    <span>Presupuesto planeado</span>
                    <strong>
                      {money(budget)} <small>MXN</small>
                    </strong>
                    <p>{expenses.length} gastos planeados · sin cargos</p>
                  </div>
                  <div>
                    <span>Recordatorios recurrentes</span>
                    <strong>
                      {tasks.filter((t) => t.recurring && !t.completed).length}
                    </strong>
                    <p>Insumos por revisar</p>
                  </div>
                </div>
                </details>
                <details className="expense-list"><summary>Ver gastos planeados y abastecimiento</summary>
                  <div className="section-heading">
                    <div>
                      <h2>Necesidades de cuidado</h2>
                      <p>
                        Planear un gasto no autoriza una compra.
                      </p>
                    </div>
                  </div>
                  {expenses.length ? (
                    expenses.map((t) => (
                      <div className="expense-row" key={t.id}>
                        <span className={`expense-icon tag-${t.kind}`}>
                          <Wallet size={19} />
                        </span>
                        <div>
                          <strong>{t.title}</strong>
                          <span>
                            {name(t.owner)} coordina · {name(t.payer)} cubre el costo
                            {t.date ? ` · ${dateLabel(t.date)}` : ""}
                            {t.recurring ? " · recordatorio semanal" : ""}
                          </span>
                        </div>
                        <strong>{money(t.budget || 0)}</strong>
                        {t.kind === "supplies" ? (
                          <button
                            className="secondary-action"
                            onClick={() => shop(t.title, t)}
                          >
                            Buscar opciones <ArrowRight size={14} />
                          </button>
                        ) : (
                          <span className="planned-label">Gasto planeado</span>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="expenses-empty">
                      <Wallet size={26} />
                      <p>
                        Aún no hay gastos planeados. Agrega medicamentos, terapia o insumos.
                      </p>
                      <button
                        className="text-action"
                        onClick={() => open("expense")}
                      >
                        Planear un gasto <Plus size={15} />
                      </button>
                    </div>
                  )}
                </details>
              </div>
            </div>
            {(view === "overview" || view === "calendar" || view === "clinical") && (
              <aside className="workspace-rail">
                <section className="rail-card">
                  <div className="section-heading">
                    <h2>Próximas citas</h2>
                    <CalendarDays size={18} />
                  </div>
                  {upcoming.length ? (
                    upcoming.map((t) => (
                      <div className="upcoming-item" key={t.id}>
                        <span>{dateLabel(t.date)}</span>
                        <div>
                          <strong>{t.title}</strong>
                          <small>{name(t.owner)}</small>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rail-empty">
                      <p>Aún no tienes próximas citas.</p>
                      <button
                        className="text-action"
                        onClick={() => open("appointment")}
                      >
                        Agendar cita <Plus size={14} />
                      </button>
                    </div>
                  )}
                  <button className="text-action" onClick={() => setView("clinical")}><FileText size={14} /> Ver plan clínico</button>
                  {upcoming.length > 0 && (
                    <button
                      className="text-action"
                      onClick={() => setView("calendar")}
                    >
                      Abrir agenda <ArrowRight size={14} />
                    </button>
                  )}
                </section>
                {tasks.some((t) => t.inference) && <section className="rail-card care-context-notes"><div className="section-heading"><h2>Notas para el cuidado</h2><FileText size={18} /></div>{tasks.filter((t) => t.inference).slice(0,3).map((t) => <details key={t.id}><summary>{t.title}</summary><p>{t.inference}</p>{t.evidence && <small>Contexto: {t.evidence}</small>}</details>)}</section>}
                <section className="rail-card budget-card">
                  <span className="eyebrow">PRESUPUESTO DE CUIDADO</span>
                  <h2>
                    {money(budget)} <small>MXN</small>
                  </h2>
                  <p>Planeado en equipo. Aprobado por ti.</p>
                  <button
                    className="secondary-action"
                    onClick={() => setView("payments")}
                  >
                    Compras y presupuesto <ArrowRight size={15} />
                  </button>
                  <div className="powered-by">
                    <ShieldCheck size={13} />
                    <span>
                      Compras con aprobación familiar
                    </span>
                  </div>
                </section>
              </aside>
            )}
          </div>
          <nav className="mobile-care-nav" aria-label="Navegación principal">
            <button onClick={() => setView("overview")} aria-current={view === "overview" ? "page" : undefined}><Heart size={21} /><span>Hoy</span></button>
            <button onClick={() => setView("calendar")} aria-current={view === "calendar" ? "page" : undefined}><CalendarDays size={21} /><span>Agenda</span></button>
            <button className="quak-nav" onClick={() => { setView("quak"); window.dispatchEvent(new Event("carepilot-open-quak")); }} aria-current={view === "quak" ? "page" : undefined}><span className="quak-nav-icon"><Image src="/images/logos/otters.png" width={44} height={44} alt="" /></span><span>Quak</span></button>
            <button onClick={() => setView("circle")} aria-current={view === "circle" ? "page" : undefined}><Users size={21} /><span>Círculo</span></button>
            <Link href={demo ? "/app/gastos?demo=1" : "/app/gastos"} aria-current={view === "payments" ? "page" : undefined}><Wallet size={21} /><span>Gastos</span></Link>
          </nav>
          <footer className="workspace-footer">
            <span>Hecho para quienes cuidan. Cada esfuerzo cuenta.</span>
            <span>
              Plan privado hasta que lo compartes con tu círculo.
            </span>
          </footer>
        </main>
      </div>
      <dialog
        ref={dialog}
        className="care-dialog"
        aria-labelledby="flow-title"
        onCancel={() => setFlow(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setFlow(null);
        }}
      >
        <div className="dialog-body">
          <button
            className="dialog-close"
            aria-label="Cerrar"
            onClick={() => setFlow(null)}
          >
            <X size={21} />
          </button>
          <span className="dialog-icon">
            {flow === "appointment" ? (
              <CalendarDays size={24} />
            ) : flow === "expense" ? (
              <Wallet size={24} />
            ) : (
              <Plus size={24} />
            )}
          </span>
          <h2 id="flow-title">
            {flow === "appointment"
              ? "Agendar cita"
              : flow === "expense"
                ? "Planear un gasto de cuidado"
                : `Un pequeño paso para ${person}`}
          </h2>
          <p>Lo esencial para que tu equipo pueda acompañarte.</p>
          <form className="simple-form" onSubmit={saveTask}>
            <label>
              ¿Qué hace falta?
              <input
                name="title"
                placeholder={
                  flow === "appointment"
                    ? "Ej. Sesión de terapia"
                    : flow === "expense"
                      ? "Ej. Insumos de higiene"
                      : "Ej. Preparar la comida de Elena"
                }
                required
                autoFocus
                maxLength={180}
              />
            </label>
            <div className="form-grid">
              <label>
                ¿Quién se encarga?
                <select name="owner" defaultValue={actor}>
                  {team.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {flow === "appointment"
                  ? "Fecha de la cita"
                  : "¿Cuándo? (opcional)"}
                <input
                  name="date"
                  type="date"
                  required={flow === "appointment"}
                  defaultValue={view === "calendar" ? selectedDay : today}
                />
              </label>
            </div>
            {flow !== "task" && (
              <div className="form-grid">
                <label>
                  Presupuesto planeado (MXN)
                  <input
                    name="budget"
                    type="number"
                    min="0"
                    max="100000"
                    step="0.01"
                    placeholder="700"
                    required={flow === "expense"}
                  />
                </label>
                <label>
                  ¿Quién cubre el costo?
                  <select name="payer" defaultValue={actor}>
                    {team.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {flow === "expense" && (
              <label className="check-label">
                <input name="recurring" type="checkbox" /> Recordar reposición semanal (las compras requieren aprobación)
              </label>
            )}
            {flow === "appointment" && (
              <label className="check-label">
                <input type="checkbox" required /> Confirmaré la hora y las indicaciones con la clínica.
              </label>
            )}
            <button className="primary-action full-action" type="submit">
              Agregar al plan <Check size={17} />
            </button>
          </form>
        </div>
      </dialog>
      {notice && (
        <div className="care-toast" role="status">
          <Check size={18} />
          {notice}
          {removed && (
            <button
              className="undo-action"
              onClick={() => {
                setTasks((current) => [...current, removed]);
                setRemoved(null);
                setNotice("Actividad restaurada.");
              }}
            >
              Deshacer
            </button>
          )}
          <button
            aria-label="Cerrar aviso"
            onClick={() => setNotice("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
