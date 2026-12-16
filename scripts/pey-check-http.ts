// Local application HTTP integration check. Temporary database users; no live provider mutations.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { connection } from '../src/lib/pey/service';
import { hashPassword } from '../src/lib/password';
import { sign } from '../src/lib/care-agent/security';
async function main(){const origin=process.env.PEY_CHECK_HTTP_ORIGIN || 'http://localhost:3127';const sql=connection();const id=randomUUID(),email=`pey-check-${id}@example.invalid`,password=randomUUID();
 try{
 await sql`INSERT INTO users(id,email,password_hash,name) VALUES(${id}::uuid,${email},${hashPassword(password)},'SIMULATED HTTP fixture')`;
 const denied=await fetch(`${origin}/api/care/pay/overview`,{headers:{Cookie:`cp_uid=${id}`}});assert.equal(denied.status,401);
 const login=await fetch(`${origin}/api/login`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email,password})});assert.equal(login.status,200);
 const cookie=login.headers.getSetCookie().find(c=>c.startsWith('cp_agent_session='))?.split(';')[0];assert.ok(cookie);
 const authorized=await fetch(`${origin}/api/care/pay/overview`,{headers:{Cookie:cookie}});assert.equal(authorized.status,200);assert.equal((await authorized.json()).currentUserId,id);
 const forgery=await fetch(`${origin}/api/care/pay/overview`,{headers:{Cookie:'cp_agent_session=forged'}});assert.equal(forgery.status,401);
 const badOrigin=await fetch(`${origin}/api/care/pay/expenses`,{method:'POST',headers:{Origin:'https://untrusted.invalid',Cookie:cookie,'Content-Type':'application/json'},body:'{}'});assert.equal(badOrigin.status,403);
 const operator=await fetch(`${origin}/api/care/pay/operator-demo`,{headers:{Cookie:cookie}});assert.equal(operator.status,403);
 const logout=await fetch(`${origin}/api/logout`,{method:'POST',headers:{Origin:origin,Cookie:cookie}});assert.equal(logout.status,200);assert.ok(logout.headers.getSetCookie().some(c=>c.startsWith('cp_agent_session=;')));
 console.log('PASS: login issues signed finance session; cp_uid-only and forged sessions rejected; overview authenticates; cross-origin mutation/operator demo denied; logout clears signed cookie. No cookies or credentials logged.');
 }finally{await sql.transaction([sql`DELETE FROM care_agent_login_limits WHERE key_hash=${sign({scope:'login',key:email})}`,sql`DELETE FROM users WHERE id=${id}::uuid`]);}}
main().catch(()=>{console.error('Local finance HTTP check failed. Verify local server and auth configuration; no credentials logged.');process.exitCode=1;});
