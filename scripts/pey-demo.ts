// Operator-only authorized-beneficiary MXN 0.01 production test. Never used for family contributions.
// prepare performs GET only; create requires an explicit human-approved invocation.
import { mkdir,readFile,writeFile,open } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { pey } from '../src/lib/pey/client';
import { toMinorUnits } from '../src/lib/pey/validation';
const dir='.pey-local';
const planSchema=z.object({id:z.uuid(),bankAccountId:z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/),last4:z.string().regex(/^\d{4}$/),amountMinor:z.literal(1),currency:z.literal('MXN'),preparedAt:z.string(),routing:z.enum(['EXPLICIT_ACCOUNT','KEY_LINKED_ACCOUNT']),verificationSource:z.enum(['PEY_API','PEY_PORTAL'])}).strict();
async function main(){
 const [action,argument,confirmation,portalConfirmation]=process.argv.slice(2);
 await mkdir(dir,{recursive:true,mode:0o700});
 if(action==='prepare-linked'){
  const bankId=z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/).parse(argument);
  const last4=z.string().regex(/^\d{4}$/).parse(confirmation);
  if(portalConfirmation!=='--portal-active-and-key-connection-verified')throw new Error('Portal verification required.');
  const plan=planSchema.parse({id:randomUUID(),bankAccountId:bankId,last4,amountMinor:1,currency:'MXN',preparedAt:new Date().toISOString(),routing:'KEY_LINKED_ACCOUNT',verificationSource:'PEY_PORTAL'});
  await writeFile(`${dir}/${plan.id}.plan.json`,JSON.stringify(plan),{flag:'wx',mode:0o600});
  console.log(JSON.stringify({...plan,liveRequestCreated:false,next:'Human must explicitly approve the key-linked beneficiary. No bankAccountId is sent in this isolated operator test.'}));return;
 }
 if(action==='prepare'){
  const bankId=z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/).parse(argument || process.env.PEY_DEMO_BANK_ACCOUNT_ID);
  const account=await pey.getAccount(bankId);
  if(account.id!==bankId || account.codiStatus!=='ACTIVE')throw new Error('Account must be ACTIVE.');
  const plan=planSchema.parse({id:randomUUID(),bankAccountId:account.id,last4:account.clabe.slice(-4),amountMinor:1,currency:'MXN',preparedAt:new Date().toISOString(),routing:'EXPLICIT_ACCOUNT',verificationSource:'PEY_API'});
  await writeFile(`${dir}/${plan.id}.plan.json`,JSON.stringify(plan),{flag:'wx',mode:0o600});
  console.log(JSON.stringify({planId:plan.id,receivingAccountId:plan.bankAccountId,last4:plan.last4,codiStatus:account.codiStatus,amountMinor:1,currency:'MXN',expirationSeconds:600,liveRequestCreated:false,next:'Ask human for authorization before running create.'}));return;
 }
 const id=z.uuid().parse(argument);const plan=planSchema.parse(JSON.parse(await readFile(`${dir}/${id}.plan.json`,'utf8')));
 if(action==='create'){
  if(confirmation!==(plan.routing==='KEY_LINKED_ACCOUNT'?'--human-approved-key-linked-beneficiary-mxn-0.01':'--human-approved-own-account-mxn-0.01'))throw new Error('Explicit human authorization required.');
  if(Date.now()-Date.parse(plan.preparedAt)>24*60*60*1000)throw new Error('Plan expired; prepare and approve again.');
  if(plan.routing==='EXPLICIT_ACCOUNT'){
  const account=await pey.getAccount(plan.bankAccountId);
  if(account.id!==plan.bankAccountId || account.codiStatus!=='ACTIVE' || account.clabe.slice(-4)!==plan.last4)throw new Error('Account changed or is not active.');
  } else if(Date.now()-Date.parse(plan.preparedAt)>30*60*1000)throw new Error('Re-verify key-linked account in portal and prepare again.');
  // Atomic persistent reservation before provider POST. Never remove/retry after ambiguous failure.
  const reservation=await open(`${dir}/${id}.attempt`,'wx',0o600);await reservation.writeFile(new Date().toISOString());await reservation.close();
  const result=plan.routing==='KEY_LINKED_ACCOUNT'?await pey.createKeyLinkedDemoQr(id):await pey.createQr({amount:0.01,bankAccountId:plan.bankAccountId,concept:'CarePilot prueba MXN 0.01',expiration:600,numRef:'1',generateImage:true,metadata:{carepilotDemoId:id,bankAccountId:plan.bankAccountId}});
  await writeFile(`${dir}/${id}.qr.json`,JSON.stringify({...result,createdAt:new Date().toISOString()}),{flag:'wx',mode:0o600});
  if(result.qrImage)await writeFile(`${dir}/${id}.png`,Buffer.from(result.qrImage,'base64'),{flag:'wx',mode:0o600});
  console.log(JSON.stringify({planId:id,providerQrId:result.id,amountMinor:1,currency:'MXN',last4:plan.last4,status:'PENDING',qrFile:`${dir}/${id}.qr.json`,imageFile:result.qrImage?`${dir}/${id}.png`:null,transferExecuted:false}));return;
 }
 if(action==='status'){
  const qr=z.object({id:z.string()}).parse(JSON.parse(await readFile(`${dir}/${id}.qr.json`,'utf8')));
  const paidIds:string[]=[];let token:string|undefined;
  for(let page=0;page<10;page++){
   const list=await pey.listQrTransactions(qr.id,token);
   for(const item of list.items){if(item.status!=='PAID')continue;const t=await pey.getTransaction(item.id);
    if(t.status!=='PAID'||t.currency!=='MXN'||t.paymentMethod!=='CODI'||t.payableType!=='API_CODI_QR'||t.payableId!==qr.id||toMinorUnits(t.amount)!==1||t.metadata?.externalMetadata?.carepilotDemoId!==id||(plan.routing==='EXPLICIT_ACCOUNT'&&t.metadata?.externalMetadata?.bankAccountId!==plan.bankAccountId)||!t.datePaid)throw new Error('Payment mismatch; manual review required.');paidIds.push(t.id);
   }
   if(!list.nextToken)break;token=list.nextToken;
  }
  console.log(JSON.stringify({planId:id,status:paidIds.length?'PAID':'UNCONFIRMED',verifiedTransactionIds:paidIds,extraPayments:Math.max(0,paidIds.length-1),source:'independent Pey transaction reads',familyContributionUpdated:false}));return;
 }
 throw new Error('Use prepare ACCOUNT_ID, create PLAN_ID --human-approved-own-account-mxn-0.01, or status PLAN_ID.');
}
main().catch(()=>{console.error('Pey demo operation stopped. Check action, explicit authorization, active account and local plan/attempt state. Never retry an existing .attempt: review provider logs first. No credential or raw provider error logged.');process.exitCode=1;});
