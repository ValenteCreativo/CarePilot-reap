import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { sign } from '@/lib/care-agent/security';
import { AgentError } from '@/lib/care-agent/types';
import { requireIdentity, assertSameOrigin } from '@/lib/care-agent/auth';
import { body,fail,limit } from '@/lib/care-agent/http';
import { registrationInput } from '@/lib/pey/validation';
import { pey,assertPeyConfigured } from '@/lib/pey/client';
import { connection,accountView } from '@/lib/pey/service';
export const runtime='nodejs';
export async function GET() { try {const user=await requireIdentity(); const sql=connection();const rows=await sql`SELECT * FROM carepay_receiving_accounts WHERE owner_id=${user.id}::uuid ORDER BY created_at DESC`;return NextResponse.json({accounts:rows.map(accountView)},{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);} }
export async function POST(request:Request) { try {
  assertSameOrigin(request);const user=await requireIdentity();await limit('pey-register',user.id,10); assertPeyConfigured();
  const {ownershipAttested: consent,...input}=registrationInput.parse(await body(request));void consent;
  const sql=connection();const id=randomUUID();const fingerprint=sign({scope:'pey-account',ownerId:user.id,clabe:input.clabe});
  // Reserve locally first. No raw CLABE, legal name or RFC is persisted. Ambiguous requests are never retried automatically.
  const reserved=await sql`INSERT INTO carepay_receiving_accounts(id,owner_id,alias,last4,account_fingerprint) VALUES(${id}::uuid,${user.id}::uuid,${input.alias},${input.clabe.slice(-4)},${fingerprint}) ON CONFLICT(owner_id,account_fingerprint) DO NOTHING RETURNING id`;
  if(!reserved[0]){const existing=await sql`SELECT * FROM carepay_receiving_accounts WHERE owner_id=${user.id}::uuid AND account_fingerprint=${fingerprint}`;if(existing[0]?.provider_bank_account_id)return NextResponse.json({account:accountView(existing[0])},{headers:{'Cache-Control':'no-store'}});throw new AgentError('ACCOUNT_REGISTRATION_REVIEW_REQUIRED','This account registration is in progress or needs manual recovery. Do not register it again.',409);}
  try {const result=await pey.registerAccount(input);const rows=await sql`UPDATE carepay_receiving_accounts SET provider_bank_account_id=${result.id},codi_status=${result.codiStatus} WHERE id=${id}::uuid RETURNING *`;return NextResponse.json({account:accountView(rows[0])},{status:201,headers:{'Cache-Control':'no-store'}});}
  catch(e){await sql`UPDATE carepay_receiving_accounts SET codi_status='ERROR' WHERE id=${id}::uuid`;throw e;}
}catch(e){return fail(e);} }
