// Operator-only: do not expose as an HTTP endpoint. This does not initiate payments.
import { neon } from '@neondatabase/serverless';
import { z } from 'zod';
import { createPeyClient } from '../src/lib/pey/client';
async function main(){
  const [ownerId,providerId,confirmation]=process.argv.slice(2);
  z.uuid().parse(ownerId);z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/).parse(providerId);
  if(confirmation!=='--ownership-and-pey-permissions-verified')throw new Error('Verify ownership/consent and Pey third-party permissions before using confirmation flag.');
  if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL missing');
  const sql=neon(process.env.DATABASE_URL);
  const users=await sql`SELECT id FROM users WHERE id=${ownerId}::uuid`;
  if(!users[0])throw new Error('User not found');
  const a=await createPeyClient().getAccount(providerId);
  const rows=await sql`INSERT INTO carepay_receiving_accounts(owner_id,provider_bank_account_id,alias,last4,codi_status,ownership_verified_at) VALUES(${ownerId}::uuid,${a.id},${a.alias},${a.clabe.slice(-4)},${a.codiStatus},now()) ON CONFLICT(provider_bank_account_id) DO UPDATE SET ownership_verified_at=now(),codi_status=EXCLUDED.codi_status WHERE carepay_receiving_accounts.owner_id=EXCLUDED.owner_id RETURNING id,codi_status`;
  if(!rows[0])throw new Error('Account already linked to a different owner');
  console.log(JSON.stringify({accountId:rows[0].id,codiStatus:rows[0].codi_status,ownershipVerified:true}));
}
main().catch(()=>{console.error('Account authorization failed; verify owner, provider account, credentials and explicit authorization.');process.exitCode=1;});
