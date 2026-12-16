import { neon } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';
import { AgentError } from '@/lib/care-agent/types';
import { pey, assertPeyConfigured, type PeyTransaction } from './client';
import { toMinorUnits } from './validation';
export const connection = () => {
  if (!process.env.DATABASE_URL) throw new AgentError('DATABASE_CONFIG_MISSING','Configure the existing database and apply database/pey.sql.',503);
  return neon(process.env.DATABASE_URL);
};
type Row = Record<string, unknown>;
export function accountView(a: Row) { return {id:a.id,providerBankAccountId:a.provider_bank_account_id,alias:a.alias,last4:a.last4,codiStatus:a.codi_status,ownershipVerified:!!a.ownership_verified_at}; }
export function paymentView(p: Row) {
  return {id:p.id,contributionId:p.contribution_id,status:p.status === 'PENDING' && new Date(String(p.expires_at)).getTime() <= Date.now() ? 'EXPIRED' : p.status,amountMinor:p.amount_minor,currency:p.currency,providerQrId:p.provider_qr_id,qrString:p.qr_string,qrImage:p.qr_image,expiresAt:p.expires_at,transactionId:p.transaction_id};
}
export async function ownAccount(id: string, ownerId: string) {
  const sql=connection(); const rows=await sql`SELECT * FROM carepay_receiving_accounts WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid`;
  if (!rows[0]) throw new AgentError('ACCOUNT_NOT_FOUND','Receiving account not found.',404);
  return rows[0];
}
export async function refreshAccount(account: Row) {
  if (!account.provider_bank_account_id) return account;
  const remote=await pey.getAccount(String(account.provider_bank_account_id));
  if (remote.id !== account.provider_bank_account_id || remote.clabe.slice(-4) !== account.last4) throw new AgentError('ACCOUNT_REVIEW_REQUIRED','Receiving account details require review.',409);
  const sql=connection();
  const rows=await sql`UPDATE carepay_receiving_accounts SET codi_status=${remote.codiStatus},updated_at=now() WHERE id=${account.id}::uuid RETURNING *`;
  return rows[0];
}
export async function createPayment(contributionId: string, payerId: string) {
  assertPeyConfigured();
  const sql=connection();
  const rows=await sql`SELECT c.*,a.provider_bank_account_id,a.ownership_verified_at,a.owner_id AS account_owner,a.last4 FROM carepay_contributions c JOIN carepay_receiving_accounts a ON a.id=c.receiving_account_id JOIN care_circle_members pm ON pm.circle_id=c.circle_id AND pm.user_id=c.payer_id JOIN care_circle_members bm ON bm.circle_id=c.circle_id AND bm.user_id=c.beneficiary_id WHERE c.id=${contributionId}::uuid AND c.payer_id=${payerId}::uuid`;
  const c=rows[0];
  if (!c) throw new AgentError('CONTRIBUTION_NOT_FOUND','Contribution not found for your account.',404);
  if(c.account_owner!==c.beneficiary_id || !c.ownership_verified_at || !c.provider_bank_account_id) throw new AgentError('ACCOUNT_OWNERSHIP_UNVERIFIED','The beneficiary receiving account needs verified ownership.',409);
  const existing=await sql`SELECT * FROM carepay_payments WHERE contribution_id=${contributionId}::uuid`;
  if(existing[0]) return existingPayment(existing[0]);
  if(c.status!=='APPROVED') throw new AgentError('CONTRIBUTION_NOT_APPROVED','The contribution is not approved for payment.',409);
  if(c.currency!=='MXN' || !Number.isSafeInteger(c.amount_minor) || Number(c.amount_minor)<=0) throw new AgentError('AMOUNT_INVALID','A positive integer MXN amount is required.');
  const remote=await pey.getAccount(String(c.provider_bank_account_id));
  if(remote.id!==c.provider_bank_account_id || remote.codiStatus!=='ACTIVE' || remote.clabe.slice(-4)!==c.last4) throw new AgentError('ACCOUNT_NOT_ACTIVE','The beneficiary account is not active yet.',409);
  const id=randomUUID(); const expiresAt=new Date(Date.now()+600000).toISOString();
  // Reserve once before contacting Pey. No provider idempotency is documented: a timeout must not create another QR.
  const inserted=await sql`WITH approved AS (SELECT * FROM carepay_contributions WHERE id=${contributionId}::uuid FOR UPDATE) INSERT INTO carepay_payments(id,contribution_id,receiving_account_id,provider_bank_account_id,amount_minor,currency,status,expires_at) SELECT ${id}::uuid,c.id,c.receiving_account_id,${c.provider_bank_account_id},c.amount_minor,c.currency,'CREATING',${expiresAt}::timestamptz FROM approved c WHERE c.id=${contributionId}::uuid AND c.status='APPROVED' AND c.payer_id=${payerId}::uuid AND c.amount_minor=${c.amount_minor} AND c.receiving_account_id=${c.receiving_account_id}::uuid AND c.beneficiary_id=${c.beneficiary_id}::uuid ON CONFLICT(contribution_id) DO NOTHING RETURNING *`;
  if(!inserted[0]) { const repeated=await sql`SELECT * FROM carepay_payments WHERE contribution_id=${contributionId}::uuid`; if(repeated[0]) return existingPayment(repeated[0]); throw new AgentError('CONTRIBUTION_CONFLICT','Contribution changed. Reload it.',409); }
  try {
    const result=await pey.createQr({amount:Number(c.amount_minor)/100,concept:`CarePilot ${id.slice(0,8)}`,expiration:600,numRef:String(parseInt(id.replaceAll('-','').slice(0,6),16)%10000000),generateImage:true,bankAccountId:String(c.provider_bank_account_id),metadata:{carepilotPaymentId:id,contributionId,bankAccountId:String(c.provider_bank_account_id)}});
    const saved=await sql`UPDATE carepay_payments SET status='PENDING',provider_qr_id=${result.id},qr_string=${result.qrString},qr_image=${result.qrImage ?? null} WHERE id=${id}::uuid RETURNING *`;
    return saved[0];
  } catch(error) { await sql`UPDATE carepay_payments SET status='REVIEW_REQUIRED' WHERE id=${id}::uuid`; throw error; }
}
function existingPayment(p: Row) {
  if(p.status==='CREATING') throw new AgentError('PAYMENT_IN_PROGRESS','Payment creation is in progress. Check status; do not create another request.',409);
  if(p.status==='REVIEW_REQUIRED') throw new AgentError('PAYMENT_REVIEW_REQUIRED','A previous provider request needs manual review before retrying.',409);
  return p;
}
export async function authorizedPayment(id: string,userId: string) {
  const sql=connection();const rows=await sql`SELECT p.* FROM carepay_payments p JOIN carepay_contributions c ON c.id=p.contribution_id WHERE p.id=${id}::uuid AND (c.payer_id=${userId}::uuid OR c.beneficiary_id=${userId}::uuid)`;
  if(!rows[0]) throw new AgentError('PAYMENT_NOT_FOUND','Payment not found.',404);return rows[0];
}
export function matchesPayment(p: Row,t: PeyTransaction) {
  try {return t.status==='PAID' && t.currency==='MXN' && t.paymentMethod==='CODI' && t.payableType==='API_CODI_QR' && t.payableId===p.provider_qr_id && toMinorUnits(t.amount)===p.amount_minor && t.metadata?.externalMetadata?.carepilotPaymentId===p.id && t.metadata?.externalMetadata?.bankAccountId===p.provider_bank_account_id && t.metadata?.externalMetadata?.contributionId===p.contribution_id && Number.isFinite(t.datePaid) && Number(t.datePaid)>0;}catch{return false;}
}
export async function reconcile(p: Row,t: PeyTransaction) {
  if(!matchesPayment(p,t)) throw new AgentError('PAYMENT_MISMATCH','Provider transaction does not match the contribution.',409);
  const sql=connection();
  // Serialize payment reconciliation; transaction IDs and contribution payment IDs are unique.
  await sql`WITH locked AS (SELECT * FROM carepay_payments WHERE id=${p.id}::uuid FOR UPDATE), recorded AS (INSERT INTO carepay_payment_transactions(transaction_id,payment_id,amount_minor,disposition) SELECT ${t.id},id,amount_minor,CASE WHEN transaction_id IS NULL THEN 'APPLIED' ELSE 'DUPLICATE_PAYMENT' END FROM locked ON CONFLICT(transaction_id) DO NOTHING RETURNING *), paid AS (UPDATE carepay_payments SET status='PAID',transaction_id=${t.id},paid_at=to_timestamp(${t.datePaid!}) WHERE id IN (SELECT payment_id FROM recorded WHERE disposition='APPLIED') AND transaction_id IS NULL RETURNING *) UPDATE carepay_contributions c SET status='PAID',paid_at=p.paid_at FROM paid p WHERE c.id=p.contribution_id AND c.amount_minor=p.amount_minor AND c.currency=p.currency AND c.receiving_account_id=p.receiving_account_id`;
}
export async function refreshPayment(p: Row) {
  if(!p.provider_qr_id) return p;
  let token: string|undefined;
  // Bounded paging. Repeated QR payments are recorded separately, never applied twice.
  for(let page=0;page<10;page++) {
    const result=await pey.listQrTransactions(String(p.provider_qr_id),token);
    for(const item of result.items) if(item.status==='PAID') await reconcile(p,await pey.getTransaction(item.id));
    if(!result.nextToken) break;token=result.nextToken;
  }
  const sql=connection(); const rows=await sql`SELECT * FROM carepay_payments WHERE id=${p.id}::uuid`;return rows[0];
}
