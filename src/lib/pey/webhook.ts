import { Webhook } from 'standardwebhooks';
import { z } from 'zod';
import { AgentError } from '@/lib/care-agent/types';
const paymentEvent=z.object({type:z.literal('codi.qr.payment_received'),apiKeyId:z.string(),bankAccountId:z.string(),codiQrId:z.string(),transactionId:z.string(),amount:z.number(),datePaid:z.number()});
const accountEvent=z.object({type:z.literal('bank.account.updated'),bankAccountId:z.string(),ownerType:z.literal('API_KEY'),ownerId:z.string(),codiStatus:z.literal('ACTIVE')});
export function verifyWebhook(raw:string,headers:Headers) {
  const secret=process.env.PEY_WEBHOOK_SECRET;const keyId=process.env.PEY_API_KEY_ID;
  if(!secret) throw new AgentError('PEY_CONFIG_MISSING','Configure the Pey webhook signing secret.',503);
  let event:unknown;
  try{event=new Webhook(secret).verify(raw,Object.fromEntries(headers.entries()));}catch{throw new AgentError('WEBHOOK_INVALID','Invalid webhook signature or timestamp.',401);}
  const type=z.object({type:z.string()}).parse(event).type;
  if(type==='codi.qr.payment_received'){const e=paymentEvent.parse(event);if(keyId && e.apiKeyId!==keyId)throw new AgentError('WEBHOOK_INVALID','Unexpected Pey API key.',401);return e;}
  if(type==='bank.account.updated'){const e=accountEvent.parse(event);if(keyId && e.ownerId!==keyId)throw new AgentError('WEBHOOK_INVALID','Unexpected Pey owner.',401);return e;}
  return {type};
}
