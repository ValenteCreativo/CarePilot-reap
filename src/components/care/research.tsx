"use client";
import QuoteDetails from "./quote-details";
import { careError } from "@/lib/care/presentation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  LoaderCircle,
  Package,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { Candidate, Quote, ResearchSource } from "@/lib/care-agent/types";
type Research = {
  sources: ResearchSource[];
  candidates: Candidate[];
  errors: string[];
  proof: unknown;
  signature: string;
  checkoutReady: boolean;
};
const money = (n: number, c: string) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: c }).format(n) +
  " " +
  c;
export default function CareResearch({
  query: initialQuery,
  onContinue,
}: {
  query: string;
  onContinue: (request: string) => void;
}) {
  const [query, setQuery] = useState(initialQuery || "Jabón de manos");
  const [research, setResearch] = useState<Research | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [variant, setVariant] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (initialQuery) {
        setQuery(initialQuery);
        setResearch(null);
        setQuote(null);
        setVariant("");
        try {
          const raw = sessionStorage.getItem("cuak-shopping-research");
          sessionStorage.removeItem("cuak-shopping-research");
          if (raw) {
            const saved = JSON.parse(raw);
            if (
              saved.query === initialQuery &&
              saved.proof?.expires > Date.now() &&
              typeof saved.signature === "string" &&
              Array.isArray(saved.sources) &&
              Array.isArray(saved.candidates)
            ) {
              setResearch(saved);
              setVariant(saved.candidates[0]?.variantId || "");
            }
          }
        } catch {
          /* Research can be repeated if the browser cache is unavailable. */
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [initialQuery]);
  async function call(payload: unknown) {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/care/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await r.json();
      if (!r.ok)
        throw new Error(
          result.message || "No se pudo confirmar la solicitud. Inténtalo de nuevo.",
        );
      return result;
    } catch (e) {
      setError(careError(e));
      return null;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const selected = research?.candidates.find((c) => c.variantId === variant);
  return (
    <div className="supply-explorer">
      <h3>Encuentra lo que necesitan.</h3>
      <p>
        Consulta fuentes y opciones de compra. Aquí no se realiza ningún pago.
      </p>
      <form
        className="research-search"
        onSubmit={async (e) => {
          e.preventDefault();
          setResearch(null);
          setQuote(null);
          const result = await call({ action: "research", query });
          if (result) {
            setResearch(result);
            setVariant(result.candidates[0]?.variantId || "");
          }
        }}
      >
        <label className="sr-only" htmlFor="supply-search">

          Producto para buscar
        </label>
        <Search size={18} />
        <input
          id="supply-search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setResearch(null);
            setQuote(null);
            setVariant("");
          }}
          required
          minLength={2}
          maxLength={160}
          placeholder="e.g. hygiene wipes, gloves or soap"
        />
        <button
          className="primary-action"
          disabled={busy || query.trim().length < 2}
        >
          {busy ? (
            <LoaderCircle size={16} className="care-spin" />
          ) : (
            <Search size={15} />
          )}{" "}

          Buscar insumos
        </button>
      </form>
      <small>

        Busca por nombre del producto, sin datos personales ni médicos.
      </small>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {research && (
        <>
          <div className="research-result-heading">
            <h4>Opciones disponibles</h4>
            <span>{research.candidates.length}  opciones</span>
          </div>
          <div className="product-grid">
            {research.candidates.map((c) => (
              <button
                className={`research-product ${variant === c.variantId ? "selected" : ""}`}
                key={c.variantId}
                disabled={busy}
                aria-pressed={variant === c.variantId}
                onClick={() => {
                  setVariant(c.variantId);
                  setQuote(null);
                }}
              >
                <Package size={22} />
                <strong>{c.name}</strong>
                <span>{c.merchant}</span>
                <b>{money(c.price.amount, c.price.currency)}</b>
                <small>Precio de catálogo · selecciona para cotizar</small>
              </button>
            ))}
          </div>
          {!research.candidates.length && (
            <p className="checkout-note">

              No se encontró un producto compatible. Prueba con toallitas, jabón de manos o guantes desechables.
            </p>
          )}
          <details className="workflow-details">
            <summary>

              Fuentes consultadas ({research.sources.length}  fuentes)
            </summary>
            {research.sources.map((s) => (
              <article className="source-card" key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
                <p>{s.excerpt}</p>
                <small>Información de referencia. El precio final se confirma al cotizar.</small>
              </article>
            ))}
            {!research.sources.length && <p>Aún no hay fuentes confirmadas.</p>}
            {research.errors.length > 0 && (
              <p>Servicios por confirmar: No se pudieron confirmar todas las fuentes. Puedes repetir la búsqueda.</p>
            )}
          </details>
          {selected && (
            <div className="research-quote">
              <h4>Consulta el precio final</h4>
              <p>

                La cotización confirma la moneda y el total. Esta prueba tiene un límite de $700 MXN.
              </p>
              <form
                className="simple-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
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
                    const value = String(data.get(key) || "").trim();
                    if (value) shipping[key] = value;
                  }
                  setQuote(null);
                  const result = await call({
                    action: "quote",
                    proof: research.proof,
                    signature: research.signature,
                    variantId: variant,
                    email: data.get("email"),
                    ...(selected.requiresShipping ? { shipping } : {}),
                  });
                  if (result) setQuote(result.quote);
                }}
              >
                <label>

                  Correo para la cotización
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="you@example.com"
                  />
                </label>
                {selected.requiresShipping && (
                  <details className="workflow-details" open>
                    <summary>Datos de envío</summary>
                    <div className="form-grid">
                      {[
                        ["firstName", "Nombre"],
                        ["lastName", "Apellidos"],
                        ["phone", "Teléfono (con código de país)"],
                        ["addressLine1", "Dirección"],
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
                            defaultValue={key === "country" ? "MX" : ""}
                            maxLength={200}
                          />
                        </label>
                      ))}
                    </div>
                  </details>
                )}
                <button className="secondary-action" disabled={busy}>
                  {busy ? "Solicitando cotización…" : "Solicitar cotización de prueba"}{" "}
                  <ArrowRight size={15} />
                </button>
              </form>
              <small>

                El correo y la dirección se comparten solo con el proveedor para cotizar.
              </small>
            </div>
          )}
          {quote && (
            <div className="quote-total">
              <span>Cotización del proveedor de compras</span>
              <h4>{selected?.name}</h4>
              <strong>
                {money(
                  quote.amountBreakdown.finalAmount.amount,
                  quote.amountBreakdown.finalAmount.currency,
                )}
              </strong>
              <small>

                Vence {new Date(quote.expiresAt).toLocaleString("es-MX")}
              </small>
              <details className="workflow-details">
                <summary>Desglose y envío</summary>
                <QuoteDetails quote={quote} />
              </details>
              {quote.amountBreakdown.finalAmount.currency !== "MXN" ||
              quote.amountBreakdown.finalAmount.amount > 700 ? (
                <p className="checkout-note">

                  La cotización supera el límite de $700 MXN o usa otra moneda. No se puede continuar con la compra.
                </p>
              ) : (
                <>
                  <p className="quote-next">

                    Para continuar, ingresa y confirma el acuerdo de cuidado. Revisarás una nueva cotización antes de autorizar.
                  </p>
                  <button
                    className="primary-action"
                    disabled={busy || !research.checkoutReady}
                    onClick={() =>
                      onContinue(
                        `Busca ${selected?.name || query}. Guille coordina y yo reviso un presupuesto máximo de 700 MXN.`,
                      )
                    }
                  >

                    Ingresar para preparar la compra <ShieldCheck size={15} />
                  </button>
                </>
              )}
              {!research.checkoutReady && (
                <p className="checkout-note">

                  Las compras aún no están disponibles. Puedes seguir consultando productos y cotizaciones.
                </p>
              )}
            </div>
          )}
        </>
      )}
      {!quote && (
        <button
          className="text-action"
          onClick={() =>
            onContinue(
              initialQuery ||
                `Busca ${query}. Guille coordina, con un presupuesto máximo de 700 MXN.`,
            )
          }
        >

          ¿Ya sabes qué necesitas? Ingresa para preparar la compra{" "}
          <ArrowRight size={14} />
        </button>
      )}
    </div>
  );
}
