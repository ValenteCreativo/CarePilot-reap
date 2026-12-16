import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AgentError } from '@/lib/care-agent/types';
import { connection, accountView, paymentView } from './service';
import { hash } from '@/lib/care-agent/security';
import { operatorDemoAllowed } from './operator-demo';
export const expenseInput=z.object({id:z.uuid(),circleId:z.uuid(),title:z.string().trim().min(1).max(180),amountMinor:z.number().int().positive().max(100000000),currency:z.literal('MXN'),receivingAccountId:z.uuid().optional(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),shares:z.array(z.object({userId:z.uuid(),amountMinor:z.number().int().nonnegative().max(100000000)}).strict()).min(2).max(50)}).strict().refine(v=>new Set(v.shares.map(s=>s.userId)).size===v.shares.length && v.shares.reduce((n,s)=>n+s.amountMinor,0)===v.amountMinor,{message:'Shares must be unique and sum to the expense total.'});
export async function createExpense(userId:string,input:z.infer<typeof expenseInput>){
 const sql=connection();const own=input.shares.find(s=>s.userId===userId);
 if(!own || !input.shares.some(s=>s.userId!==userId&&s.amountMinor>0))throw new AgentError('SHARES_INVALID','Include the original payer and at least one reimbursement share.');
 const members=await sql`SELECT user_id FROM care_circle_members WHERE circle_id=${input.circleId}::uuid`;
 if(!input.shares.every(s=>members.some(m=>m.user_id===s.userId)))throw new AgentError('CIRCLE_FORBIDDEN','All expense participants must be current circle members.',403);
 if(input.receivingAccountId){const account=await sql`SELECT id FROM carepay_receiving_accounts WHERE id=${input.receivingAccountId}::uuid AND owner_id=${userId}::uuid`;
 if(!account[0])throw new AgentError('ACCOUNT_NOT_FOUND','Choose your own receiving account.',404);}
 const requestHash=hash({userId,...input,shares:[...input.shares].sort((a,b)=>a.userId.localeCompare(b.userId))});
 // Creator declares an expense they paid. Other participants must individually approve their contribution.
 await sql.transaction([
 sql`INSERT INTO carepay_expenses(id,circle_id,beneficiary_id,receiving_account_id,title,amount_minor,own_share_minor,currency,expense_date,request_hash) VALUES(${input.id}::uuid,${input.circleId}::uuid,${userId}::uuid,${input.receivingAccountId ?? null}::uuid,${input.title},${input.amountMinor},${own.amountMinor},'MXN',${input.date ?? new Date().toISOString().slice(0,10)},${requestHash}) ON CONFLICT(id) DO NOTHING`,
 ...input.shares.filter(s=>s.userId!==userId&&s.amountMinor>0).map(s=>sql`INSERT INTO carepay_contributions(id,expense_id,circle_id,payer_id,beneficiary_id,receiving_account_id,amount_minor,currency,status) SELECT ${randomUUID()}::uuid,e.id,e.circle_id,${s.userId}::uuid,e.beneficiary_id,e.receiving_account_id,${s.amountMinor},'MXN','PROPOSED' FROM carepay_expenses e WHERE e.id=${input.id}::uuid AND e.beneficiary_id=${userId}::uuid AND e.request_hash=${requestHash} ON CONFLICT(expense_id,payer_id) WHERE expense_id IS NOT NULL DO NOTHING`)
 ]);
 const stored=await sql`SELECT request_hash,beneficiary_id FROM carepay_expenses WHERE id=${input.id}::uuid`;
 if(stored[0]?.request_hash!==requestHash || stored[0]?.beneficiary_id!==userId)throw new AgentError('EXPENSE_CONFLICT','This identifier was already used for another expense.',409);
 return {id:input.id};
}
export async function approveContribution(id:string,userId:string){
 const sql=connection();const rows=await sql`UPDATE carepay_contributions c SET status='APPROVED',approved_at=COALESCE(approved_at,now()) WHERE c.id=${id}::uuid AND c.payer_id=${userId}::uuid AND c.status IN ('PROPOSED','APPROVED') AND EXISTS(SELECT 1 FROM care_circle_members m WHERE m.circle_id=c.circle_id AND m.user_id=${userId}::uuid) AND EXISTS(SELECT 1 FROM care_circle_members m WHERE m.circle_id=c.circle_id AND m.user_id=c.beneficiary_id) RETURNING id,status,amount_minor`;
 if(!rows[0])throw new AgentError('CONTRIBUTION_NOT_FOUND','No contribution is available for your approval.',404);
 return {id:rows[0].id,status:rows[0].status,amountMinor:rows[0].amount_minor};
}
export async function overview(userId:string){
 const sql=connection();const [circles,members,accounts,expenses,contributions,payments]=await Promise.all([
 sql`SELECT c.id FROM care_circles c JOIN care_circle_members m ON m.circle_id=c.id WHERE m.user_id=${userId}::uuid ORDER BY c.updated_at DESC`,
 sql`SELECT m.circle_id,m.user_id,m.name FROM care_circle_members m WHERE EXISTS(SELECT 1 FROM care_circle_members own WHERE own.circle_id=m.circle_id AND own.user_id=${userId}::uuid)`,
 sql`SELECT * FROM carepay_receiving_accounts WHERE owner_id=${userId}::uuid ORDER BY created_at DESC`,
 sql`SELECT e.*,a.alias,a.last4,a.codi_status,a.ownership_verified_at IS NOT NULL AS ownership_verified FROM carepay_expenses e LEFT JOIN carepay_receiving_accounts a ON a.id=e.receiving_account_id WHERE EXISTS(SELECT 1 FROM care_circle_members m WHERE m.circle_id=e.circle_id AND m.user_id=${userId}::uuid) ORDER BY e.created_at DESC LIMIT 100`,
 sql`SELECT c.* FROM carepay_contributions c WHERE EXISTS(SELECT 1 FROM care_circle_members m WHERE m.circle_id=c.circle_id AND m.user_id=${userId}::uuid) ORDER BY c.created_at`,
 sql`SELECT p.* FROM carepay_payments p JOIN carepay_contributions c ON c.id=p.contribution_id WHERE c.payer_id=${userId}::uuid OR c.beneficiary_id=${userId}::uuid`
 ]);
 return {currentUserId:userId,circles:circles.map(c=>({id:c.id,members:members.filter(m=>m.circle_id===c.id).map(m=>({userId:m.user_id,name:m.name}))})),accounts:accounts.map(accountView),expenses:expenses.map(e=>({id:e.id,circleId:e.circle_id,title:e.title,date:e.expense_date,amountMinor:e.amount_minor,currency:e.currency,beneficiaryId:e.beneficiary_id,ownShareMinor:e.own_share_minor,receivingAccountId:e.receiving_account_id,receivingAccount:e.receiving_account_id?{alias:e.alias,last4:e.last4,codiStatus:e.codi_status,ownershipVerified:e.ownership_verified}:null,contributions:contributions.filter(c=>c.expense_id===e.id).map(c=>({id:c.id,payerId:c.payer_id,beneficiaryId:c.beneficiary_id,amountMinor:c.amount_minor,status:c.status,canPay:c.payer_id===userId&&c.status==='APPROVED'&&!!e.receiving_account_id&&e.ownership_verified&&e.codi_status==='ACTIVE'&&process.env.PEY_MULTI_BENEFICIARY_ENABLED==='true',blockedReason:process.env.PEY_MULTI_BENEFICIARY_ENABLED!=='true'?'PEY_MODEL_NOT_AUTHORIZED':!e.receiving_account_id?'RECEIVING_ACCOUNT_REQUIRED':!e.ownership_verified?'ACCOUNT_OWNERSHIP_UNVERIFIED':e.codi_status!=='ACTIVE'?'ACCOUNT_NOT_ACTIVE':c.status==='PROPOSED'?'CONTRIBUTION_NOT_APPROVED':null,payment:payments.find(p=>p.contribution_id===c.id)?paymentView(payments.find(p=>p.contribution_id===c.id)!):null}))})),capabilities:{multiBeneficiaryEnabled:process.env.PEY_MULTI_BENEFICIARY_ENABLED==='true',webhookConfigured:!!process.env.PEY_WEBHOOK_SECRET,peyConfigured:!!process.env.PEY_API_KEY,qrRegenerationEnabled:false,operatorDemoEnabled:operatorDemoAllowed(userId)},operatorDemo:null};
}
export async function attachExpenseAccount(id:string,userId:string,accountId:string){
 const sql=connection();
 const rows=await sql`WITH chosen AS (SELECT id FROM carepay_receiving_accounts WHERE id=${accountId}::uuid AND owner_id=${userId}::uuid), locked AS (SELECT e.id FROM carepay_expenses e WHERE e.id=${id}::uuid AND e.beneficiary_id=${userId}::uuid AND EXISTS(SELECT 1 FROM care_circle_members m WHERE m.circle_id=e.circle_id AND m.user_id=${userId}::uuid) FOR UPDATE), changed AS (UPDATE carepay_expenses e SET receiving_account_id=${accountId}::uuid WHERE e.id IN(SELECT id FROM locked) AND EXISTS(SELECT 1 FROM chosen) AND NOT EXISTS(SELECT 1 FROM carepay_contributions c JOIN carepay_payments p ON p.contribution_id=c.id WHERE c.expense_id=e.id) RETURNING e.id), contributions AS (UPDATE carepay_contributions SET receiving_account_id=${accountId}::uuid,status=CASE WHEN status='APPROVED' THEN 'PROPOSED' ELSE status END,approved_at=NULL WHERE expense_id IN(SELECT id FROM changed) RETURNING id) SELECT id FROM changed`;
 if(!rows[0])throw new AgentError('EXPENSE_ACCOUNT_CONFLICT','Only the expense payer may attach their own account before any payment request. Participants must approve again after a change.',409);
 return {id};
}
