import { NextResponse } from 'next/server';
import { AgentError } from '@/lib/care-agent/types';
import { fail } from '@/lib/care-agent/http';
import { verifyWebhook } from '@/lib/pey/webhook';
import { connection,reconcile,refreshAccount } from '@/lib/pey/service';
import { pey } from '@/lib/pey/client';
export const runtime='nodejs';
export async function POST(request:Request){try{
  const reader=request.body?.getReader();if(!reader)throw new AgentError('INPUT_REQUIRED','Webhook body required.');
  const chunks:Uint8Array[]=[];let size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>80000){await reader.cancel();throw new AgentError('INPUT_TOO_LARGE','Webhook body too large.',413);}chunks.push(value);}
  const event=verifyWebhook(Buffer.concat(chunks).toString('utf8'),request.headers);const eventId=request.headers.get('webhook-id')!;
  const sql=connection();const done=await sql`SELECT event_id FROM carepay_webhook_events WHERE event_id=${eventId}`;
  if(done[0])return NextResponse.json({received:true});
  if('transactionId' in event && 'bankAccountId' in event && 'codiQrId' in event){
    const rows=await sql`SELECT * FROM carepay_payments WHERE provider_qr_id=${event.codiQrId}`;
    if(!rows[0])throw new AgentError('PAYMENT_NOT_FOUND','Payment is not yet available; retry delivery.',503);
    const p=rows[0];if(p.provider_bank_account_id!==event.bankAccountId)throw new AgentError('PAYMENT_MISMATCH','Unexpected beneficiary.',409);
    await reconcile(p,await pey.getTransaction(event.transactionId));
  }else if('ownerId' in event && 'bankAccountId' in event){
    const rows=await sql`SELECT * FROM carepay_receiving_accounts WHERE provider_bank_account_id=${event.bankAccountId}`;
    if(rows[0])await refreshAccount(rows[0]);
  }
  // Mark processed only after reconciliation succeeds. Concurrent deliveries are safe via unique transaction ID.
  await sql`INSERT INTO carepay_webhook_events(event_id,type) VALUES(${eventId},${event.type}) ON CONFLICT DO NOTHING`;
  return NextResponse.json({received:true});
}catch(e){return fail(e);}}
