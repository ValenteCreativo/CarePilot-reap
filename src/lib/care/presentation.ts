/** Traducciones de presentación; los estados originales del proveedor no cambian. */
export function careStatus(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    ACTIVE: "Activa", PENDING: "Pendiente", PROCESSING: "En proceso", REQUIRES_ACTION: "Requiere tu autorización",
    COMPLETED: "Completado", SUCCEEDED: "Completado", SUCCESS: "Completado", FAILED: "No completado",
    EXPIRED: "Vencido", REVOKED: "Revocada", CANCELED: "Cancelado", CANCELLED: "Cancelado", CREATED: "Creado",
    AGREEMENT_CONFIRMED_BY_PAYER: "Acuerdo confirmado", QUOTE_RECEIVED_NOT_AUTHORIZED: "Cotización recibida, pendiente de autorización",
    PAYMENT_AUTHORIZED_BY_PAYER: "Monto autorizado", CHECKOUT_CREATED_AWAIT_REAL_STATE: "Pedido solicitado, pendiente de verificación",
    enrollment: "Vinculación de tarjeta", quote: "Cotización", checkout: "Pedido",
  };
  if (value?.startsWith("CHECKOUT_READ_")) return `Estado consultado: ${careStatus(value.slice(14)).toLowerCase()}`;
  if (value?.endsWith("_REQUEST_PERSISTED")) return "Solicitud guardada para verificación";
  if (value?.endsWith("_NOT_CONFIRMED")) return "Solicitud pendiente de confirmación";
  if (value === "OWNED_ACTIVE_SANDBOX_CARD_REUSED") return "Tarjeta de prueba disponible";
  return value ? labels[value] || "Pendiente de verificación" : "Sin registrar";
}
export function careError(value: unknown, fallback = "No pudimos completar la solicitud. Inténtalo de nuevo."): string {
  const message = typeof value === "string" ? value : value instanceof Error ? value.message : "";
  if (/invalid email or password/i.test(message)) return "El correo o la contraseña no son correctos.";
  if (/email already in use/i.test(message)) return "Este correo ya tiene una cuenta. Puedes iniciar sesión.";
  if (/missing (credentials|required fields)/i.test(message)) return "Completa los campos para continuar.";
  if (/unauthorized|not authenticated|sign in|session.*expired/i.test(message)) return "Inicia sesión de nuevo para continuar.";
  if (/conflict|revision|changed.*plan/i.test(message)) return "El plan cambió. Actualízalo antes de volver a intentarlo.";
  if (/timeout|abort|timed out/i.test(message)) return "La respuesta está tardando. Inténtalo de nuevo en un momento.";
  // Los detalles de infraestructura no forman parte de la experiencia de cuidado.
  if (/\b(no pud|no se|int[eé]nt|revisa|completa|ingresa|selecciona|confirma|necesita|disponible|ocurri[oó]|el plan|la sesi[oó]n|quak est[aá])\b/i.test(message) && !/\b(checkout|sandbox|reap|failed|error_|fetch)\b/i.test(message)) return message;
  return fallback;
}
