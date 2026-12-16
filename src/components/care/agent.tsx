"use client";
import QuoteDetails from "./quote-details";
import { careError, careStatus } from "@/lib/care/presentation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  CreditCard,
  LoaderCircle,
  LockKeyhole,
  Package,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import CareResearch from "./research";
import type { Draft, Identity, Run, Shipping } from "@/lib/care-agent/types";
type PublicRun = Omit<Run, "operations"> & {
  termsHash: string | null;
  verifiedCompleted: boolean;
  amountDiscrepancy: boolean;
  sandboxSimulation?: boolean;
  operations: Record<string, { state: string; code?: string }>;
};
const defaultInstruction =
  "Necesitamos insumos de cuidado para esta semana. Busca opciones; Guille coordina y yo reviso un presupuesto máximo de $700 MXN.";
const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(
    amount,
  ) +
  " " +
  currency;
const date = (value: string) =>
  new Date(value).toLocaleString("es-MX", { timeZone: "America/Mexico_City" });
export default function CareAgent({
  instruction = "",
  productQuery = "",
}: {
  instruction?: string;
  productQuery?: string;
}) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [text, setText] = useState(instruction || defaultInstruction);
  const [draft, setDraft] = useState<{
    draft: Draft;
    signature: string;
  } | null>(null);
  const [run, setRun] = useState<PublicRun | null>(null);
  const [variant, setVariant] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [agreementConsent, setAgreementConsent] = useState(false);
  const [purchaseConsent, setPurchaseConsent] = useState(false);
  const [manualCategory, setManualCategory] = useState<
    "soap" | "wipes" | "gloves"
  >("soap");
  const [manual, setManual] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [budget, setBudget] = useState(50);
  const [currency, setCurrency] = useState<"MXN" | "SGD" | "USD">("SGD");
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [responsible, setResponsible] = useState("Guille");
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (instruction && !run && !draft) setText(instruction);
    });
    return () => cancelAnimationFrame(frame);
  }, [instruction, run, draft]);
  const request = useCallback(async (url: string, payload?: unknown) => {
    const response = await fetch(
      url,
      payload === undefined
        ? { cache: "no-store" }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
    );
    const result = await response.json();
    if (!response.ok)
      throw new Error(
        careError(result.message),
      );
    return result;
  }, []);
  useEffect(() => {
    let active = true;
    const pendingId = new URL(window.location.href).searchParams.get("run");
    const frame = requestAnimationFrame(() => {
      if (active && pendingId) setShowSignIn(true);
    });
    request("/api/care/agent/session")
      .then(async (result) => {
        if (!active) return;
        setIdentity(result.identity);
        setDemoMode(String(result.identity.email).startsWith("judge-"));
        const id = new URL(window.location.href).searchParams.get("run");
        if (id && /^[a-f0-9-]{36}$/i.test(id)) {
          try {
            const saved = await request("/api/care/agent", {
              action: "read",
              runId: id,
            });
            if (active) {
              setRun(saved.run);
              setVariant(
                saved.run.selected?.variantId ||
                  saved.run.agreement.candidates[0]?.variantId ||
                  "",
              );
            }
          } catch (e) {
            if (active)
              setError(
                careError(e, "No se pudo recuperar la compra."),
              );
          }
        }
      })
      .catch(() => {
        /* Signing in supplies explicit diagnostics. */
      })
      .finally(() => {
        if (active) setSessionLoaded(true);
      });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [request]);
  async function command(payload: unknown) {
    setBusy(true);
    setError("");
    try {
      const result = await request("/api/care/agent", payload);
      if (result.draft) {
        setDraft(result);
        setAgreementConsent(false);
      }
      if (result.run) {
        setRun(result.run);
        if (result.run.agreement?.candidates?.[0] && !variant)
          setVariant(result.run.agreement.candidates[0].variantId);
        if (result.run.checkout && !result.run.checkoutVerifiedAt) {
          const verified = await request("/api/care/agent", {
            action: "sync-checkout",
            runId: result.run.id,
          });
          setRun(verified.run);
        }
        setDraft(null);
        window.history.replaceState(
          null,
          "",
          `/admin?view=payments&run=${result.run.id}`,
        );
      }
      return result;
    } catch (e) {
      setError(
        careError(e),
      );
      return null;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    fetch("/api/care/demo")
      .then((r) => r.json())
      .then((d) => setDemoEnabled(d.enabled))
      .catch(() => {});
    const refresh = () =>
      request("/api/care/agent/session")
        .then((r) => setIdentity(r.identity))
        .catch(() => {});
    window.addEventListener("carepilot-session", refresh);
    return () => window.removeEventListener("carepilot-session", refresh);
  }, [request]);
  async function startDemo() {
    setBusy(true);
    setError("");
    try {
      const result = await request("/api/care/demo", {});
      setIdentity(result.identity);
      setDemoMode(true);
      setCurrency("SGD");
      setBudget(50);
      setText(
        "Autorizo un presupuesto máximo de 50 SGD para jabón de manos. Guille coordina la compra.",
      );
      window.dispatchEvent(new Event("carepilot-session"));
    } catch (e) {
      setError(careError(e));
    } finally {
      setBusy(false);
    }
  }
  const checkoutId = run?.checkout?.id;
  const checkoutStatus = run?.checkout?.status;
  const runId = run?.id;
  // Poll only an existing checkout. Bounded per page: 12 attempts, then manual verification.
  useEffect(() => {
    if (
      !runId ||
      !checkoutId ||
      !checkoutStatus ||
      !["PROCESSING", "REQUIRES_ACTION"].includes(checkoutStatus)
    )
      return;
    let stopped = false;
    let count = 0;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (stopped || ++count > 12) return;
      if (document.visibilityState === "visible") {
        try {
          const result = await request("/api/care/agent", {
            action: "sync-checkout",
            runId,
          });
          if (!stopped) setRun(result.run);
          if (
            !["PROCESSING", "REQUIRES_ACTION"].includes(
              result.run.checkout?.status,
            )
          )
            return;
        } catch (e) {
          if (!stopped)
            setError(
              careError(e),
            );
          return;
        }
      }
      timer = setTimeout(poll, Math.min(2000 * count, 10000));
    };
    timer = setTimeout(poll, 2000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [runId, checkoutId, checkoutStatus, request]);
  const proposal = draft?.draft ?? run?.agreement;
  const selected = run?.agreement.candidates.find(
    (c) => c.variantId === variant,
  );
  const cardReady = run?.enrollment?.status === "ACTIVE";
  const step = !identity
    ? 0
    : run?.checkout
      ? 6
      : !run && !draft
        ? 1
        : draft
          ? 2
          : !run?.quote
            ? 3
            : !cardReady
              ? 4
              : !run?.checkout
                ? 5
                : 6;
  const steps = [
    showSignIn ? "Ingresar" : "Explorar",
    "Describir",
    "Revisar",
    "Cotizar",
    "Tarjeta",
    "Autorizar",
    "Resultado",
  ];
  const quoteAmount = run?.quote?.amountBreakdown.finalAmount;
  return (
    <section className="payment-workflow" aria-labelledby="payment-title">
      <div className="payment-heading">
        <span className="payment-icon">
          <ShieldCheck size={23} />
        </span>
        <div>
          <span className="eyebrow">COMPRAS · SOLO PRUEBAS</span>
          <h2 id="payment-title">Explora una compra de prueba.</h2>
          <p>Sin movimientos de dinero ni entregas. Tú revisas cada paso.</p>
        </div>
      </div>
      <ol className="checkout-progress" aria-label="Progreso de la compra">
        {steps.map((label, i) => (
          <li
            key={label}
            className={i === step ? "current" : i < step ? "complete" : ""}
            aria-current={i === step ? "step" : undefined}
          >
            <span>{i < step ? <Check size={12} /> : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <p className="operation-status" role="status">
          <LoaderCircle size={17} className="care-spin" />  Estamos preparando este paso. Mantén abierta esta ventana.
        </p>
      )}
      {identity && (
        <div className="verified-identity">
          <ShieldCheck size={14} />
          <span>

            Compras autorizadas por <strong>{identity.name}</strong>
          </span>
          <button
            className="text-action"
            disabled={busy}
            onClick={() => {
              setRun(null);
              setDraft(null);
              setVariant("");
              setAgreementConsent(false);
              setPurchaseConsent(false);
              setText(instruction || defaultInstruction);
              setError("");
              window.history.replaceState(null, "", "/admin?view=payments");
            }}
          >

            Nueva solicitud
          </button>
          <button
            className="text-action"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                const response = await fetch("/api/care/agent/session", {
                  method: "DELETE",
                });
                if (!response.ok)
                  throw new Error("No se pudo cerrar la sesión.");
                setIdentity(null);
                setRun(null);
                setDraft(null);
                window.history.replaceState(null, "", "/admin?view=payments");
              } catch (e) {
                setError(careError(e));
              } finally {
                setBusy(false);
              }
            }}
          >

            Cerrar sesión
          </button>
        </div>
      )}
      {!identity && demoEnabled && (
        <div className="demo-access">
          <div>
            <strong>Explorar compra de prueba</strong>
            <p>
              Perfil ficticio para probar el flujo. Usa únicamente datos de prueba; no se cobra ni se entrega ningún producto.
            </p>
          </div>
          <button
            className="primary-action"
            disabled={busy}
            onClick={startDemo}
          >
            Abrir prueba de compra <ArrowRight size={16} />
          </button>
        </div>
      )}
      {step === 0 && !showSignIn && (
        <CareResearch
          query={productQuery}
          onContinue={(request) => {
            setText(request);
            setShowSignIn(true);
          }}
        />
      )}
      {step === 0 && showSignIn && (
        <div className="checkout-step">
          <div className="step-intro">
            <LockKeyhole size={26} />
            <h3>Tus compras, bajo tu control.</h3>
            <p>

              Ingresa a tu cuenta para revisar y autorizar una compra. Elegir un familiar solo cambia el plan de cuidado.
            </p>
          </div>
          {!sessionLoaded ? (
            <p role="status">Revisando tu cuenta…</p>
          ) : (
            <form
              className="simple-form login-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                setBusy(true);
                setError("");
                try {
                  const result = await request("/api/care/agent/session", {
                    email: form.get("email"),
                    password: form.get("password"),
                  });
                  setIdentity(result.identity);
                  const id = new URL(window.location.href).searchParams.get(
                    "run",
                  );
                  if (id && /^[a-f0-9-]{36}$/i.test(id)) {
                    const saved = await request("/api/care/agent", {
                      action: "read",
                      runId: id,
                    });
                    setRun(saved.run);
                  }
                } catch (err) {
                  setError(
                    careError(err, "No se pudo validar tu identidad."),
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>

                Correo electrónico
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  placeholder="you@example.com"
                />
              </label>
              <label>

                Contraseña
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="Tu contraseña de CarePilot"
                />
              </label>
              <button className="primary-action" disabled={busy}>

                Ingresar para continuar <ArrowRight size={16} />
              </button>
            </form>
          )}
          <button
            className="text-action"
            disabled={busy}
            onClick={() => setShowSignIn(false)}
          >

            ← Volver a la búsqueda
          </button>
          <p className="checkout-footnote">
            <ShieldCheck size={14} />  Los datos de tarjeta y códigos se ingresan únicamente en la página segura del proveedor.
          </p>
        </div>
      )}
      {step === 1 && (
        <div className="checkout-step">
          <h3>¿Qué hace falta reponer?</h3>
          {demoEnabled && (
            <div className="demo-access">
              <strong>Un ejemplo para explorar</strong>
              <p>

                Prueba con jabón de manos y un límite de 50 dólares de Singapur. La cotización incluye envío; el pedido es simulado.
              </p>
              <button
                className="primary-action"
                disabled={busy}
                onClick={() => {
                  setDemoMode(true);
                  command({
                    action: "prepare-human",
                    confirmed: true,
                    intent: {
                      needs: ["soap"],
                      responsible: "Guille",
                      payer: "self",
                      budget: { amount: 50, currency: "SGD" },
                      tasks: [
                        "Reponer jabón de manos",
                        "Guille coordina; yo reviso y autorizo la cotización final",
                      ],
                      clarification: null,
                    },
                  });
                }}
              >

                Usar ejemplo de jabón · límite de 50 SGD <ArrowRight size={16} />
              </button>
            </div>
          )}
          <p>

            Quak prepara el plan y consulta las opciones del catálogo disponible.
          </p>
          <form
            className="simple-form"
            onSubmit={(e) => {
              e.preventDefault();
              command({ action: "prepare", text });
            }}
          >
            <label>

              Describe lo que necesitan
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={4000}
                rows={3}
                required
              />
            </label>
            <button className="primary-action" disabled={busy}>
              <Sparkles size={16} />  Buscar con Quak
            </button>
          </form>
          <details className="workflow-details">
            <summary>¿Prefieres elegir los insumos?</summary>
            <p>

              Define el plan y después consulta las opciones de compra.
            </p>
            <div className="simple-form">
              <div className="form-grid">
                <label>

                  Insumo
                  <select
                    value={manualCategory}
                    onChange={(e) => {
                      setManualCategory(
                        e.target.value as typeof manualCategory,
                      );
                      setManual(false);
                    }}
                  >
                    <option value="soap">Jabón de manos</option>
                    <option value="wipes">Toallitas de higiene</option>
                    <option value="gloves">Guantes desechables</option>
                  </select>
                </label>
                <label>

                  Presupuesto máximo ({currency})
                  <input
                    type="number"
                    value={budget}
                    onChange={(e) => {
                      setBudget(Number(e.target.value));
                      setManual(false);
                    }}
                    min="1"
                    max="100000"
                  />
                </label>
              </div>
              <label>

                Moneda del presupuesto
                <select
                  value={currency}
                  onChange={(e) => {
                    setCurrency(e.target.value as typeof currency);
                    setManual(false);
                  }}
                >
                  <option value="SGD">SGD · Dólar de Singapur</option>
                  <option value="MXN">MXN · Peso mexicano</option>
                  <option value="USD">USD · Dólar estadounidense</option>
                </select>
              </label>
              <label>

                ¿Quién coordina la compra?
                <select
                  value={responsible}
                  onChange={(e) => {
                    setResponsible(e.target.value);
                    setManual(false);
                  }}
                >
                  <option>Guille</option>
                  <option>Vale</option>
                </select>
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={manual}
                  onChange={(e) => setManual(e.target.checked)}
                />{" "}

                Confirmo el insumo, la persona responsable y el presupuesto para revisarlos.
              </label>
              <button
                className="secondary-action"
                disabled={busy || !manual || budget <= 0 || budget > 100000}
                onClick={() =>
                  command({
                    action: "prepare-human",
                    confirmed: true,
                    intent: {
                      needs: [manualCategory],
                      responsible,
                      payer: "self",
                      budget: { amount: budget, currency },
                      tasks: [
                        "Revisar insumos de higiene para esta semana",
                        `${responsible} coordinates the purchase after my authorization`,
                      ],
                      clarification: null,
                    },
                  })
                }
              >

                Buscar estas opciones <ArrowRight size={15} />
              </button>
            </div>
          </details>
        </div>
      )}
      {step === 2 && proposal && draft && (
        <div className="checkout-step">
          <h3>Un plan para revisar.</h3>
          <div className="agreement-summary">
            <div>
              <span>Presupuesto máximo</span>
              <strong>
                {money(
                  proposal.intent.budget.amount,
                  proposal.intent.budget.currency,
                )}
              </strong>
            </div>
            <div>
              <span>Coordina</span>
              <strong>{proposal.intent.responsible}</strong>
            </div>
            <div>
              <span>Autoriza el pago</span>
              <strong>{identity?.name}</strong>
            </div>
          </div>
          <ul className="agreement-tasks">
            {proposal.intent.tasks.map((task, i) => (
              <li key={i}>
                <Check size={15} />
                {task}
              </li>
            ))}
          </ul>
          <h4>Disponible en el catálogo</h4>
          {proposal.candidates.length ? (
            <div className="product-grid">
              {proposal.candidates.map((c) => (
                <article key={c.variantId}>
                  <Package size={22} />
                  <strong>{c.name}</strong>
                  <span>{c.merchant}</span>
                  <b>{money(c.price.amount, c.price.currency)}</b>
                  <small>Precio de catálogo · total por confirmar</small>
                </article>
              ))}
            </div>
          ) : (
            <p className="checkout-note">

              No se encontró un producto compatible. Puedes guardar el plan y buscar otra opción antes de comprar.
            </p>
          )}
          <details className="workflow-details">
            <summary>

              Fuentes y detalles de la búsqueda ({proposal.sources.length})
            </summary>
            <p>

              Los precios de referencia pueden cambiar al solicitar una cotización.{" "}
              {proposal.origin === "human"
                ? "Tú preparaste este plan."
                : "Quak preparó esta propuesta. Revísala antes de continuar."}
            </p>
            {proposal.sources.map((source) => (
              <article className="source-card" key={source.url}>
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.title}
                </a>
                <p>{source.excerpt}</p>
                <small>Consultado {date(source.consultedAt)}</small>
              </article>
            ))}
            {proposal.blockers.length > 0 && (
              <p>Servicios por confirmar: No se pudieron confirmar todas las fuentes. Puedes revisar las opciones disponibles o repetir la búsqueda.</p>
            )}
          </details>
          <label className="check-label">
            <input
              type="checkbox"
              checked={agreementConsent}
              onChange={(e) => setAgreementConsent(e.target.checked)}
            />{" "}

            Revisé las responsabilidades y el presupuesto. Guardar el plan no autoriza un pago.
          </label>
          <div className="workflow-actions">
            <button
              className="primary-action"
              disabled={busy || !agreementConsent}
              onClick={() =>
                command({ action: "confirm", ...draft, confirmed: true })
              }
            >

              Guardar y continuar <ArrowRight size={16} />
            </button>
            <button
              className="text-action"
              disabled={busy}
              onClick={() => setDraft(null)}
            >

              Editar solicitud
            </button>
          </div>
        </div>
      )}
      {step === 4 && run && (
        <div className="checkout-step">
          <div className="step-intro">
            <CreditCard size={26} />
            <h3>Vincula tu tarjeta de prueba.</h3>
            <p className="checkout-note">

              Usa Chrome o Safari con las claves de acceso activadas para verificar el dispositivo. Utiliza únicamente tarjetas de prueba.
            </p>
            <p>

              Registra la tarjeta de prueba en la página del proveedor y vuelve para consultar su estado. Vincularla no autoriza una compra.
            </p>
          </div>
          {run.quote && (
            <div className="quote-total">
              <div>
                <span>

                  Cotización disponible · vence {date(run.quote.expiresAt)}
                </span>
                <h4>{run.selected?.name}</h4>
              </div>
              <strong>
                {money(
                  run.quote.amountBreakdown.finalAmount.amount,
                  run.quote.amountBreakdown.finalAmount.currency,
                )}
              </strong>
            </div>
          )}
          <div className="payment-status">
            <span>Estado de la tarjeta</span>
            <strong>{careStatus(run.enrollment?.status)}</strong>
          </div>
          <div className="workflow-actions">
            {!run.enrollment ||
            ["FAILED", "EXPIRED", "REVOKED"].includes(run.enrollment.status) ? (
              <button
                className="primary-action"
                disabled={busy}
                onClick={() => command({ action: "enroll", runId: run.id })}
              >

                Vincular tarjeta de prueba <ArrowRight size={16} />
              </button>
            ) : (
              <>
                {run.enrollment.nextAction?.url && (
                  <a
                    className="primary-action"
                    href={run.enrollment.nextAction.url}
                    rel="noopener noreferrer"
                  >

                    Continuar en la página segura ↗
                  </a>
                )}
                <button
                  className="secondary-action"
                  disabled={busy}
                  onClick={() =>
                    command({ action: "sync-enrollment", runId: run.id })
                  }
                >

                  Consultar estado de la tarjeta
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {step === 4 && run && (
        <button
          className="text-action"
          disabled={busy}
          onClick={() => {
            setVariant(run.selected?.variantId || "");
            setRun({ ...run, quote: undefined, approval: undefined });
          }}
        >

          Actualiza la cotización para continuar
        </button>
      )}
      {step === 4 && (
        <div className="demo-card-guide">
          <strong>Compra segura de prueba</strong>
          <p>

            Ingresa los datos de prueba únicamente en la página segura del proveedor.{" "}
            <a
              href="https://docs.reap.global/agentic-payments/setup#test-cards"
              target="_blank"
              rel="noopener noreferrer"
            >

              Instrucciones de la tarjeta de prueba ↗
            </a>
          </p>
        </div>
      )}
      {step === 3 && run && (
        <div className="checkout-step">
          <h3>Conoce el total antes de decidir.</h3>
          <p>

            Elige un producto disponible para confirmar el total, la moneda y el envío.
          </p>
          <form
            className="simple-form"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const shipping: Record<string, string> = {};
              for (const key of [
                "firstName",
                "lastName",
                "phone",
                "addressLine1",
                "city",
                "region",
                "postalCode",
                "country",
              ]) {
                const value = String(form.get(key) || "").trim();
                if (value) shipping[key] = value;
              }
              setPurchaseConsent(false);
              command({
                action: "quote",
                runId: run.id,
                variantId: variant,
                ...(Object.keys(shipping).length
                  ? { shipping: shipping as Shipping }
                  : {}),
              });
            }}
          >
            <label>

              Producto
              <select
                value={variant}
                onChange={(e) => {
                  setVariant(e.target.value);
                  setPurchaseConsent(false);
                }}
                required
              >
                <option value="">Elige un producto</option>
                {run.agreement.candidates.map((c) => (
                  <option key={c.variantId} value={c.variantId}>
                    {c.name} · {c.merchant}
                  </option>
                ))}
              </select>
            </label>
            {!run.agreement.candidates.length && (
              <p className="checkout-note">

                No hay productos compatibles en este plan. Busca otra opción para solicitar una cotización.
              </p>
            )}
            {selected?.requiresShipping && (
              <fieldset>
                <legend>¿A dónde se enviaría?</legend>
                <p>
                  {demoMode
                    ? "Dirección ficticia de prueba. No se realizará ninguna entrega. Revísala antes de cotizar."
                    : "La dirección se comparte solo con el proveedor para cotizar el envío."}
                </p>
                <div className="form-grid">
                  {[
                    ["firstName", "Nombre"],
                    ["lastName", "Apellidos"],
                    ["phone", "Teléfono (con código de país)"],
                    ["addressLine1", "Calle y número"],
                    ["city", "Ciudad"],
                    ["region", "Estado"],
                    ["postalCode", "Código postal"],
                    ["country", "Código del país"],
                  ].map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        name={key}
                        required={!["region", "postalCode"].includes(key)}
                        defaultValue={
                          demoMode
                            ? (
                                {
                                  firstName: "Prueba",
                                  lastName: "Cuidador",
                                  phone: "+6581234567",
                                  addressLine1: "Calle de ejemplo 1",
                                  city: "Singapur",
                                  region: "Singapur",
                                  postalCode: "018989",
                                  country: "SG",
                                } as Record<string, string>
                              )[key]
                            : key === "country"
                              ? "MX"
                              : ""
                        }
                        maxLength={200}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <button className="primary-action" disabled={busy || !selected}>

              Solicitar cotización <ArrowRight size={16} />
            </button>
          </form>
        </div>
      )}
      {step === 5 && run && run.quote && quoteAmount && (
        <div className="checkout-step">
          <h3>Un total claro. Tú decides.</h3>
          <div className="quote-total">
            <div>
              <span>{run.selected?.merchant}</span>
              <h4>{run.selected?.name}</h4>
            </div>
            <strong>{money(quoteAmount.amount, quoteAmount.currency)}</strong>
            <small>

              Cotización final · vence {date(run.quote.expiresAt)}
            </small>
          </div>
          <details className="workflow-details">
            <summary>Envío, impuestos y detalles</summary>
            <QuoteDetails quote={run.quote} />
          </details>
          <label className="check-label">
            <input
              type="checkbox"
              checked={purchaseConsent}
              onChange={(e) => setPurchaseConsent(e.target.checked)}
            />{" "}

            Autorizo el producto, comercio, envío, moneda y total. Confirmaré la autorización en la página del proveedor.
          </label>
          <div className="workflow-actions">
            {!run.approval ? (
              <button
                className="primary-action"
                disabled={busy || !purchaseConsent}
                onClick={() =>
                  command({
                    action: "approve",
                    runId: run.id,
                    termsHash: run.termsHash,
                    confirmed: true,
                  })
                }
              >

                Autorizar este monto <ShieldCheck size={16} />
              </button>
            ) : (
              <button
                className="primary-action"
                disabled={busy || !purchaseConsent}
                onClick={() =>
                  command({
                    action: "checkout",
                    runId: run.id,
                    confirmed: true,
                  })
                }
              >

                Continuar para autorizar <ArrowRight size={16} />
              </button>
            )}
            <button
              className="text-action"
              disabled={busy}
              onClick={() => {
                setRun({ ...run, quote: undefined });
                setPurchaseConsent(false);
              }}
            >

              Solicitar otra cotización
            </button>
          </div>
        </div>
      )}
      {step === 6 && run?.checkout && (
        <div className="checkout-step">
          <h3>
            {run.verifiedCompleted
              ? "Tu pedido de prueba está confirmado."
              : "Revisemos el estado del pedido."}
          </h3>
          <div className="payment-status">
            <span>Estado verificado del pedido</span>
            <strong>{careStatus(run.checkout.status)}</strong>
          </div>
          {run.checkout.nextAction?.url && (
            <a
              className="primary-action"
              href={run.checkout.nextAction.url}
              rel="noopener noreferrer"
            >

              Revisar y autorizar con el proveedor ↗
            </a>
          )}
          <button
            className="secondary-action"
            disabled={busy}
            onClick={() => command({ action: "sync-checkout", runId: run.id })}
          >

            Actualizar estado del pedido
          </button>
          {run.verifiedCompleted ? (
            <p className="checkout-note success">

              Pedido {run.checkout.orderId} ·{" "}
              {run.checkout.finalAmount &&
                money(
                  run.checkout.finalAmount.amount,
                  run.checkout.finalAmount.currency,
                )}
              .{" "}
              {run.sandboxSimulation
                ? "Pedido simulado. Sin movimientos de dinero ni entregas."
                : "Confirmación de prueba. No confirma una entrega."}
            </p>
          ) : (
            <p>

              Al volver, verificaremos el estado. Solo mostraremos la compra como completada cuando el proveedor la confirme.
            </p>
          )}
          {run.amountDiscrepancy && (
            <p className="form-error">

              El total difiere de la cotización autorizada. Es necesario revisar el pedido.
            </p>
          )}
        </div>
      )}
      {run && (
        <details className="workflow-details evidence-details">
          <summary>Actividad y verificación del pedido</summary>
          <p>Acuerdo {run.id}</p>
          <ul>
            {run.audit.map((entry, i) => (
              <li key={i}>
                {date(entry.at)} · {careStatus(entry.event)}
              </li>
            ))}
          </ul>
          {Object.entries(run.operations)
            .filter(([, op]) => op?.state === "pending")
            .map(([key]) => (
              <p className="checkout-note" key={key}>
                {careStatus(key)}: pendiente de confirmación. Conservamos la solicitud existente para evitar duplicados.
              </p>
            ))}
        </details>
      )}
      <div className="workflow-footer">
        <ShieldCheck size={14} /> Solo pruebas. No se mueve dinero ni se realizan entregas.
      </div>
    </section>
  );
}
