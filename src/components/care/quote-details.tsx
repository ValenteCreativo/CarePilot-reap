import type { Quote } from "@/lib/care-agent/types";
const money = (value: { amount: number; currency: string }) => new Intl.NumberFormat("es-MX", { style: "currency", currency: value.currency }).format(value.amount);
export default function QuoteDetails({ quote }: { quote: Quote }) {
  const labels: Record<string, string> = { subtotal: "Subtotal", shipping: "Envío", shippingAmount: "Envío", tax: "Impuestos", taxes: "Impuestos", taxAmount: "Impuestos", discount: "Descuento", discountAmount: "Descuento", finalAmount: "Total" };
  return <dl className="quote-readable-details">{Object.entries(quote.amountBreakdown).flatMap(([key, value]) => {
    if (!value || typeof value !== "object" || !("amount" in value) || !("currency" in value) || typeof value.amount !== "number" || typeof value.currency !== "string") return [];
    return <div key={key}><dt>{labels[key] || "Concepto adicional"}</dt><dd>{money({ amount: value.amount, currency: value.currency })}</dd></div>;
  })}{quote.shippingOptions?.map(option => <div key={option.id}><dt>Envío {option.selected ? "seleccionado" : "disponible"}</dt><dd>{money(option.price)}</dd></div>)}</dl>;
}
