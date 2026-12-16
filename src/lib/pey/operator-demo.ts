import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { pey } from './client';
import { toMinorUnits } from './validation';
export function operatorDemoAllowed(userId:string){return (process.env.PEY_DEMO_OPERATOR_USER_IDS || '').split(',').map(v=>v.trim()).filter(v=>z.uuid().safeParse(v).success).includes(userId) && z.uuid().safeParse(process.env.PEY_DEMO_PLAN_ID).success;}
export async function readOperatorDemo(userId:string){
 if(!operatorDemoAllowed(userId))return null;
 const id=z.uuid().parse(process.env.PEY_DEMO_PLAN_ID);
 const plan=z.object({bankAccountId:z.string(),last4:z.string().regex(/^\d{4}$/),amountMinor:z.literal(1),currency:z.literal('MXN'),routing:z.enum(['EXPLICIT_ACCOUNT','KEY_LINKED_ACCOUNT'])}).parse(JSON.parse(await readFile(`.pey-local/${id}.plan.json`,'utf8')));
 const qr=z.object({id:z.string(),qrString:z.string(),qrImage:z.string().nullable().optional(),createdAt:z.string()}).parse(JSON.parse(await readFile(`.pey-local/${id}.qr.json`,'utf8')));
 const expiresAt=new Date(Date.parse(qr.createdAt)+600000).toISOString();let verifiedCount=0;let token:string|undefined;
 for(let page=0;page<10;page++){
 const result=await pey.listQrTransactions(qr.id,token);
 for(const item of result.items){if(item.status!=='PAID')continue;const t=await pey.getTransaction(item.id);if(t.status==='PAID'&&t.currency==='MXN'&&t.paymentMethod==='CODI'&&t.payableType==='API_CODI_QR'&&t.payableId===qr.id&&toMinorUnits(t.amount)===1&&t.datePaid&&t.metadata?.externalMetadata?.carepilotDemoId===id&&(plan.routing==='KEY_LINKED_ACCOUNT'||t.metadata?.externalMetadata?.bankAccountId===plan.bankAccountId))verifiedCount++;}
 if(!result.nextToken)break;token=result.nextToken;
 }
 return {id,providerQrId:qr.id,amountMinor:1,currency:'MXN',recipientLast4:plan.last4,status:verifiedCount?'PAID':Date.parse(expiresAt)<=Date.now()?'EXPIRED':'PENDING',expiresAt,qrString:qr.qrString,qrImage:qr.qrImage??null,verifiedPaymentCount:verifiedCount,operatorOnly:true,testBeneficiaryOnly:plan.routing==='KEY_LINKED_ACCOUNT',canRegenerate:false};
}
