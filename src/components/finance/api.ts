export class FinanceError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}
const errors: Record<string,string> = {
  LOGIN_REQUIRED:"Inicia sesión para compartir gastos con tu círculo.",SESSION_INVALID:"Tu sesión terminó. Vuelve a ingresar para continuar.",
  PEY_MODEL_NOT_AUTHORIZED:"Los pagos a familiares siguen pendientes de autorización. Tu gasto permanece guardado.",
  ACCOUNT_NOT_ACTIVE:"La cuenta receptora aún no está activa para CoDi.",ACCOUNT_OWNERSHIP_UNVERIFIED:"Falta verificar que la cuenta pertenece a la persona que recibirá la aportación.",
  CONTRIBUTION_NOT_APPROVED:"La persona que aporta debe revisar y aceptar su parte antes de pagar.",
  PAYMENT_IN_PROGRESS:"Estamos verificando la solicitud anterior. No generaremos otra mientras tanto.",
  PAYMENT_REVIEW_REQUIRED:"Esta solicitud necesita revisión antes de emitir otra. Aún no hay un pago confirmado.",
  RATE_LIMIT:"Espera un momento antes de volver a consultar.",PEY_RATE_LIMIT:"La consulta está tardando. Inténtalo en un momento.",
  PEY_CONFIG_MISSING:"Los pagos todavía no están disponibles para tu círculo.",PEY_UNAVAILABLE:"No pudimos confirmar la respuesta del banco. Consulta el estado antes de volver a intentar.",
  CONTRIBUTION_NOT_FOUND:"No encontramos esta aportación en tu cuenta.",PAYMENT_NOT_FOUND:"La solicitud ya no está disponible para tu cuenta.",
  INPUT_INVALID:"Revisa el monto, las personas y los datos del gasto.",MEMBERSHIP_REQUIRED:"Necesitas pertenecer al círculo para compartir este gasto.",
  ACCOUNT_NOT_FOUND:"Selecciona una cuenta receptora autorizada.",ORIGIN_INVALID:"No pudimos validar esta solicitud. Abre CarePilot desde su dirección habitual.",
};
export async function financeApi<T>(path: string, payload?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try { response = await fetch(`/api/care/pay${path}`,{method:payload === undefined ? "GET" : "POST",cache:"no-store",credentials:"same-origin",signal:signal ?? AbortSignal.timeout(25000),...(payload === undefined ? {} : {headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)})}); }
  catch { throw new FinanceError("CONNECTION_UNCONFIRMED","No pudimos conectar. Tu pago no se considera confirmado. Consulta el estado antes de volver a intentar.",0); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new FinanceError(result.error || "UNAVAILABLE",errors[result.error] || "No pudimos completar esta solicitud. Tus registros no se marcaron como pagados.",response.status);
  return result as T;
}
export function providerQrImage(value: string | null | undefined): string | null {
  if (!value || value.length > 3000000) return null;
  const raw = value.replace(/^data:image\/png;base64,/,"").replace(/\s/g,"");
  return /^[A-Za-z0-9+/]+={0,2}$/.test(raw) ? `data:image/png;base64,${raw}` : null;
}
