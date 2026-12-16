// Real database checks with isolated simulated provider data; no Pey calls or money movement.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { connection,reconcile } from '../src/lib/pey/service';
async function main(){
 const sql=connection();const payer=randomUUID(),beneficiary=randomUUID(),circle=randomUUID(),account=randomUUID(),contribution=randomUUID(),payment=randomUUID();
 try{
  await sql.transaction([
   sql`INSERT INTO users(id) VALUES(${payer}::uuid),(${beneficiary}::uuid)`,
   sql`INSERT INTO care_circles(id,owner_id,state) VALUES(${circle}::uuid,${payer}::uuid,'{}'::jsonb)`,
   sql`INSERT INTO carepay_receiving_accounts(id,owner_id,provider_bank_account_id,alias,last4,codi_status,ownership_verified_at) VALUES(${account}::uuid,${beneficiary}::uuid,${'fixture-bank-'+account},'SIMULATED FIXTURE','0000','ACTIVE',now())`,
   sql`INSERT INTO carepay_contributions(id,circle_id,payer_id,beneficiary_id,receiving_account_id,amount_minor,currency) VALUES(${contribution}::uuid,${circle}::uuid,${payer}::uuid,${beneficiary}::uuid,${account}::uuid,40000,'MXN')`,
   sql`INSERT INTO carepay_payments(id,contribution_id,receiving_account_id,provider_bank_account_id,amount_minor,currency,status,provider_qr_id,expires_at) VALUES(${payment}::uuid,${contribution}::uuid,${account}::uuid,${'fixture-bank-'+account},40000,'MXN','PENDING',${'fixture-qr-'+payment},now()+interval '10 minutes')`
  ]);
  const p=(await sql`SELECT * FROM carepay_payments WHERE id=${payment}::uuid`)[0];
  const t={id:'fixture-tx-'+payment,status:'PAID' as const,amount:400,currency:'MXN',paymentMethod:'CODI',payableType:'API_CODI_QR',payableId:String(p.provider_qr_id),datePaid:Math.floor(Date.now()/1000),metadata:{externalMetadata:{carepilotPaymentId:payment,contributionId:contribution,bankAccountId:String(p.provider_bank_account_id)}}};
  await Promise.all([reconcile(p,t),reconcile(p,t),reconcile(p,{...t,id:'fixture-second-'+payment})]);
  const result=(await sql`SELECT c.status,p.status AS payment_status,(SELECT count(*)::int FROM carepay_payment_transactions WHERE payment_id=p.id) AS tx_count,(SELECT count(*)::int FROM carepay_payment_transactions WHERE payment_id=p.id AND disposition='APPLIED') AS applied_count FROM carepay_contributions c JOIN carepay_payments p ON p.contribution_id=c.id WHERE c.id=${contribution}::uuid`)[0];
  assert.equal(result.status,'PAID');assert.equal(result.payment_status,'PAID');assert.equal(result.tx_count,2);assert.equal(result.applied_count,1);
  await assert.rejects(sql`UPDATE carepay_contributions SET amount_minor=1 WHERE id=${contribution}::uuid`);
  console.log('PASS: concurrent replay deduplication, extra-payment audit, atomic reconciliation, immutable contribution. SIMULATED provider fixtures; no Pey requests.');
 }finally{
  await sql.transaction([
   sql`DELETE FROM carepay_payment_transactions WHERE payment_id=${payment}::uuid`,sql`DELETE FROM carepay_payments WHERE id=${payment}::uuid`,sql`DELETE FROM carepay_contributions WHERE id=${contribution}::uuid`,sql`DELETE FROM carepay_receiving_accounts WHERE id=${account}::uuid`,sql`DELETE FROM care_circles WHERE id=${circle}::uuid`,sql`DELETE FROM users WHERE id IN (${payer}::uuid,${beneficiary}::uuid)`
  ]);
 }
}
main().catch(()=>{console.error('Reconciliation fixture check failed; no provider requests were made.');process.exitCode=1;});
