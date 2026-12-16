"use client";
import { useEffect, useState } from "react";
import { FileText, Plus, Wallet, ArrowRight } from "lucide-react";
import type { CircleState } from "@/lib/care-circle/schema";
export type LocalReceipt = CircleState["receipts"][number] | (Omit<CircleState["receipts"][number], "source"> & { source: "demo" });
type Receipt = {
  id: string;
  title: string;
  amount: number;
  currency: string;
  date: string;
  reference: string;
  source: string;
  simulation?: boolean;
  runId?: string;
};
const money = (v: number, c: string) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: c }).format(v);
export default function ExpenseTracker({
  planned,
  receipts,
  onAdd,
  demo = false,
}: {
  demo?: boolean;
  planned: number;
  receipts: LocalReceipt[];
  onAdd: (r: LocalReceipt) => void;
}) {
  const allocationKey = demo ? "carepilot-demo-expense-splits-v1" : "carepilot-expense-splits-v1";
  const [allocations, setAllocations] = useState<Record<string, {paidBy: string; members: string[]}>>({});
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(allocationKey) || "{}");
        const valid: Record<string, {paidBy: string; members: string[]}> = {};
        for (const [id, value] of Object.entries(saved)) {
          const split = value as {paidBy?: unknown; members?: unknown};
          if (split && typeof split.paidBy === "string" && Array.isArray(split.members) && split.members.length && split.members.every(n => typeof n === "string") && split.members.includes(split.paidBy)) valid[id] = split as {paidBy: string; members: string[]};
        }
        if (demo) {
          for (const [id, paidBy] of [["demo-therapy", "Vale"], ["demo-supplies", "Guille"]]) {
            if (!valid[id]) valid[id] = {paidBy, members: ["Vale", "Guille", "Lucía"]};
          }
          localStorage.setItem(allocationKey, JSON.stringify(valid));
        }
        setAllocations(valid);
      } catch { /* Optional local details. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [receipts, demo, allocationKey]);
  const [orders, setOrders] = useState<Receipt[]>([]),
    [form, setForm] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (demo) return;
    let active = true;
    const refresh = async () => {
      try {
        const r = await fetch("/api/care/receipts", { cache: "no-store" });
        if (r.ok) {
          const d = await r.json();
          if (active) setOrders(d.receipts);
        }
      } catch {
        /* Manual receipts remain accessible. */
      }
    };
    void refresh();
    const timer = setInterval(refresh, 5000);
    window.addEventListener("carepilot-session", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("carepilot-session", refresh);
    };
  }, [demo]);
  const spent = receipts
    .filter((r) => r.currency === "MXN")
    .reduce((a, r) => a + r.amount, 0);
  const covered = receipts.filter(r => r.currency === "MXN").reduce((sum, r) => {
    const split = allocations[r.id];
    if (!split) return sum;
    const minor = Math.round(r.amount * 100);
    const index = split.members.indexOf(split.paidBy);
    return sum + (Math.floor(minor / split.members.length) + (index < minor % split.members.length ? 1 : 0)) / 100;
  }, 0);
  const allocated = receipts.filter(r => r.currency === "MXN" && allocations[r.id]).reduce((sum, r) => sum + r.amount, 0);
  return (
    <section className="expense-tracker">
      <div className="section-heading">
        <div>
          <h2>Gastos compartidos</h2>
          <p>Lo que pagaron y cómo proponen compartirlo.</p>
        </div>
        <button className="primary-action" onClick={() => setForm(!form)}>
          <Plus size={15} />
          Registrar gasto
        </button>
      </div>
      <div className="expense-metrics">
        <div><span>Total registrado · MXN</span><strong>{money(spent, "MXN")}</strong></div>
        <div><span>Parte de quien pagó</span><strong>{money(covered, "MXN")}</strong></div>
        <div><span>Pendiente de compartir</span><strong>{money(allocated - covered, "MXN")}</strong></div>
      </div>
      <details>
        <summary>Ver presupuesto</summary>
        <p>Planeado: {money(planned, "MXN")} · {spent > planned ? "Excedido" : "Disponible"}: {money(Math.abs(planned - spent), "MXN")}</p>
      </details>
      {form && (
        <form
          className="simple-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const amount = Number(f.get("amount"));
            if (!Number.isFinite(amount) || amount <= 0) {
              setError("Ingresa un monto mayor que cero.");
              return;
            }
            const id = crypto.randomUUID();
            const paidBy = String(f.get("paidBy") || "").trim();
            const members = [...new Set(String(f.get("members") || "").split(",").map(n => n.trim()).filter(Boolean))];
            if (!paidBy || !members.length || !members.includes(paidBy)) {
              setError("Incluye a quien pagó entre las personas que comparten el gasto.");
              return;
            }
            const next = {...allocations, [id]: {paidBy, members}};
            try { localStorage.setItem(allocationKey, JSON.stringify(next)); } catch { setError("No se pudo guardar la división en este dispositivo."); return; }
            setAllocations(next);
            onAdd({
              id,
              title: String(f.get("title")),
              amount,
              currency: String(f.get("currency")) as "MXN" | "SGD" | "USD",
              date: String(f.get("date")),
              reference: String(f.get("reference") || ""),
              source: demo ? "demo" : "manual",
            });
            setForm(false);
            setError("");
          }}
        >
          <div className="form-grid">
            <label>
              ¿Qué se pagó?
              <input
                name="title"
                required
                maxLength={180}
                placeholder="Sesión de terapia"
              />
            </label>
            <label>
              Monto
              <input
                name="amount"
                type="number"
                min="0.01"
                max="1000000"
                step="0.01"
                required
              />
            </label>
            <label>
              Moneda
              <select name="currency">
                <option>MXN</option>
                <option>SGD</option>
                <option>USD</option>
              </select>
            </label>
            <label>
              Fecha del gasto
              <input
                name="date"
                type="date"
                required
                defaultValue={new Date().toLocaleDateString("en-CA")}
              />
            </label>
          </div>
          <label>¿Quién pagó?<input name="paidBy" required maxLength={80} placeholder="Tu nombre" /></label>
          <label>Dividir en partes iguales entre<input name="members" required maxLength={400} placeholder="Ana, Luis, María" /><small>Nombres separados por comas, incluyendo a quien pagó. División local, pendiente de acuerdo familiar.</small></label>
          <label>
            Comprobante o referencia (opcional)
            <input
              name="reference"
              maxLength={250}
              placeholder="Comprobante #1042"
            />
          </label>
          <p>
            Este registro no realiza ni confirma pagos.
          </p>
          <button className="primary-action">Guardar gasto</button>
          <button className="text-action" type="button" onClick={() => { setForm(false); setError(""); }}>Cancelar</button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      {receipts.filter((r) => r.currency !== "MXN").length > 0 && (
        <p className="checkout-note">
          Otras monedas:{" "}
          {(["SGD", "USD"] as const)
            .map(
              (c) =>
                `${c}: ${money(
                  receipts
                    .filter((r) => r.currency === c)
                    .reduce((s, r) => s + r.amount, 0),
                  c,
                )}`,
            )
            .join(" · ")}
          . Sin conversión de moneda.
        </p>
      )}
      <details className="codi-explainer"><summary>¿Cómo se aportarían los gastos por CoDi?</summary><p>CoDi aún no está habilitado en CarePilot.</p><ol><li>Acordar en familia el reparto del gasto.</li><li>Elegir una cuenta receptora autorizada.</li><li>Solicitar la aportación y autorizarla desde la aplicación del banco.</li></ol><p>El registro actual solo organiza gastos; no solicita ni confirma transferencias. La división se guarda en este dispositivo.</p></details>
      <div className="receipt-list">
        {[...(demo ? [] : orders), ...receipts].map((r) => (
          <details key={r.id} className="receipt-row">
            <summary>
              <FileText size={17} />
              <span>
                <strong>{r.title}</strong>
                <small>
                  {r.source === "reap"
                    ? "Pedido de demostración · sin cobro real"
                    : (demo || r.source === "demo") ? "Demostración ficticia · sin dinero real" : "Registrado por la familia"}{" "}
                  · {new Date(`${String(r.date).slice(0, 10)}T12:00:00`).toLocaleDateString("es-MX", {day:"numeric",month:"short"})}{allocations[r.id] && <> · pagó {allocations[r.id].paidBy}</>}
                </small>
              </span>
              <b>{money(r.amount, r.currency)}</b>
            </summary>
            <div>
              {allocations[r.id] && (() => {
                const split = allocations[r.id];
                const totalMinor = Math.round(r.amount * 100);
                const base = Math.floor(totalMinor / split.members.length);
                return <div><p>Pagó: {split.paidBy}</p><p>{(demo || r.source === "demo") ? "Aportaciones ficticias · simulación" : "División propuesta · guardada en este dispositivo"}</p>{split.members.map((name, i) => <p key={name}>{name}: {money((base + (i < totalMinor % split.members.length ? 1 : 0)) / 100, r.currency)} · {name === split.paidBy ? "Cubierto por quien pagó" : "Pendiente de aportar"}</p>)}<p>CoDi no disponible: requiere un acuerdo familiar aprobado y una cuenta autorizada. Este registro no confirma transferencias.</p></div>;
              })()}
              <p>Referencia: {r.reference || "Sin referencia"}</p>
              {r.source === "reap" && (
                <p>
                  {r.simulation
                    ? "Pedido simulado."
                    : "Pedido de demostración."}{" "}
                  Sin cobro ni entrega reales.
                </p>
              )}
              <button
                className="text-action"
                onClick={() => {
                  const url = URL.createObjectURL(
                    new Blob([JSON.stringify(r, null, 2)], {
                      type: "application/json",
                    }),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `carepilot-receipt-${r.id}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Descargar registro <ArrowRight size={14} />
              </button>
            </div>
          </details>
        ))}
      </div>
      {!orders.length && !receipts.length && (
        <p className="checkout-note">
          <Wallet size={16} /> Registra el primer gasto de cuidado para compartirlo con tu familia.
        </p>
      )}
    </section>
  );
}
