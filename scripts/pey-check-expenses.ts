// Isolated database fixture; no provider API calls or payments.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { connection } from '../src/lib/pey/service';
import { expenseInput,createExpense,approveContribution,overview } from '../src/lib/pey/expenses';
async function main(){const sql=connection();const a=randomUUID(),b=randomUUID(),outsider=randomUUID(),circle=randomUUID(),id=randomUUID();
 try{
 await sql.transaction([sql`INSERT INTO users(id) VALUES(${a}::uuid),(${b}::uuid),(${outsider}::uuid)`,sql`INSERT INTO care_circles(id,owner_id,state) VALUES(${circle}::uuid,${a}::uuid,'{}'::jsonb)`,sql`INSERT INTO care_circle_members(circle_id,user_id,slot,name) VALUES(${circle}::uuid,${a}::uuid,'vale','Fixture A'),(${circle}::uuid,${b}::uuid,'guille','Fixture B')`]);
 const input=expenseInput.parse({id,circleId:circle,title:'SIMULATED fixture expense',amountMinor:120000,currency:'MXN',shares:[{userId:a,amountMinor:60000},{userId:b,amountMinor:60000}]});
 await Promise.all([createExpense(a,input),createExpense(a,input)]);
 const c=(await sql`SELECT * FROM carepay_contributions WHERE expense_id=${id}::uuid`)[0];assert.equal(c.status,'PROPOSED');assert.equal(c.amount_minor,60000);assert.equal(c.receiving_account_id,null);
 assert.equal((await sql`SELECT count(*)::int AS n FROM carepay_contributions WHERE expense_id=${id}::uuid`)[0].n,1);
 await assert.rejects(createExpense(a,{...input,amountMinor:120001}),{code:'EXPENSE_CONFLICT'});
 await assert.rejects(approveContribution(c.id,outsider),{code:'CONTRIBUTION_NOT_FOUND'});
 await assert.rejects(approveContribution(c.id,a),{code:'CONTRIBUTION_NOT_FOUND'});
 await approveContribution(c.id,b);
 const visible=(await overview(b)).expenses.find(e=>e.id===id)!;assert.equal(visible.contributions[0].status,'APPROVED');assert.equal(visible.contributions[0].canPay,false);assert.equal((await overview(outsider)).expenses.some(e=>e.id===id),false);
 console.log('PASS: no-account expense recording, concurrent idempotency, exact shares, payer-only approval, outsider isolation, blocked payments. All fixtures simulated; no provider calls.');
 }finally{await sql.transaction([sql`DELETE FROM carepay_contributions WHERE expense_id=${id}::uuid`,sql`DELETE FROM carepay_expenses WHERE id=${id}::uuid`,sql`DELETE FROM care_circle_members WHERE circle_id=${circle}::uuid`,sql`DELETE FROM care_circles WHERE id=${circle}::uuid`,sql`DELETE FROM users WHERE id IN(${a}::uuid,${b}::uuid,${outsider}::uuid)`]);}}
main().catch(()=>{console.error('Expense fixture check failed; no provider calls made.');process.exitCode=1;});
