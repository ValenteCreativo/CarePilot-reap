import { z } from 'zod';
import { AgentError } from '@/lib/care-agent/types';
export const accountStatus = z.enum(['PENDING', 'PROCESSING', 'ACTIVE', 'ERROR']);
export const registeredAccount = z.object({ id: z.string().min(1), codiStatus: accountStatus });
export const bankAccount = registeredAccount.extend({ alias: z.string(), name: z.string(), clabe: z.string().regex(/^\d{18}$/), entity: z.enum(['PERSON', 'BUSINESS']) });
export const qr = z.object({ id: z.string().min(1), qrString: z.string().min(1), qrImage: z.string().nullable().optional() });
export const transaction = z.object({ id: z.string().min(1), status: z.enum(['PENDING', 'PAID']), amount: z.number().finite(), currency: z.string(), paymentMethod: z.string(), payableType: z.string().optional(), payableId: z.string().optional(), datePaid: z.number().optional(), metadata: z.object({ externalMetadata: z.record(z.string(), z.string()).optional() }).passthrough().optional() });
export type PeyTransaction = z.infer<typeof transaction>;
export function assertPeyCredentials() {
  if (!process.env.PEY_API_KEY) throw new AgentError('PEY_CONFIG_MISSING', 'Configure the server-side Pey API key.', 503);
}
export function assertPeyConfigured() {
  assertPeyCredentials();
  if (process.env.PEY_MULTI_BENEFICIARY_ENABLED !== 'true') throw new AgentError('PEY_MODEL_NOT_AUTHORIZED', 'The operator must verify Pey beneficiary onboarding permissions before enabling payments.', 503);
}
export function createPeyClient(fetcher: typeof fetch = fetch) {
  async function call<T>(path: string, schema: z.ZodType<T>, payload?: unknown): Promise<T> {
    assertPeyCredentials();
    let response: Response;
    try { response = await fetcher(`https://api.pey.mx${path}`, { method: payload === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${process.env.PEY_API_KEY}`, 'Content-Type': 'application/json' }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }), cache: 'no-store', signal: AbortSignal.timeout(15000) }); }
    catch { throw new AgentError('PEY_UNAVAILABLE', 'Pey did not return a definitive response; check payment status before retrying.', 503); }
    if (!response.ok) throw new AgentError(response.status === 429 ? 'PEY_RATE_LIMIT' : 'PEY_UNAVAILABLE', 'Pey rejected the operation. Check provider permissions, activation and request logs.', response.status === 429 ? 429 : 503);
    try { return schema.parse(await response.json()); } catch { throw new AgentError('PEY_RESPONSE_INVALID', 'Pey returned an unexpected response; manual review may be required.', 503); }
  }
  return {
    registerAccount: async (input: {alias: string; name: string; clabe: string; entity: 'PERSON'|'BUSINESS'; taxId?: string}) => { assertPeyConfigured(); return call('/bank-account', registeredAccount, input); },
    getAccount: (id: string) => call(`/bank-account/${encodeURIComponent(id)}`, bankAccount),
    createQr: (input: {amount: number; concept: string; expiration: number; numRef: string; generateImage: boolean; bankAccountId: string; metadata: Record<string,string>}) => call('/codi/qr', qr, input),
    listKeyTransactions: (nextToken?: string) => call(`/transaction/api-key${nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : ''}`, z.object({items: z.array(transaction), nextToken: z.string().nullable().optional()})),
    // Operator-only fixed one-cent test of the explicitly approved key-linked recipient.
    createKeyLinkedDemoQr: (demoId: string) => call('/codi/qr', qr, {amount:0.01,concept:'CarePilot prueba MXN 0.01',expiration:600,numRef:'1',generateImage:true,metadata:{carepilotDemoId:demoId}}),
    getTransaction: (id: string) => call(`/transaction/${encodeURIComponent(id)}`, transaction),
    listQrTransactions: (id: string, nextToken?: string) => call(`/transaction/codi/qr/${encodeURIComponent(id)}${nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : ''}`, z.object({items: z.array(transaction), nextToken: z.string().nullable().optional()})),
  };
}
export const pey = createPeyClient();
