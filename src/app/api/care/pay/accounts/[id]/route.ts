import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireIdentity } from '@/lib/care-agent/auth';
import { fail,limit } from '@/lib/care-agent/http';
import { ownAccount,refreshAccount,accountView } from '@/lib/pey/service';
export const runtime='nodejs';
export async function GET(_request:Request,context:{params:Promise<{id:string}>}) {try{const user=await requireIdentity();await limit('pey-account-status',user.id,120);const id=z.uuid().parse((await context.params).id);return NextResponse.json({account:accountView(await refreshAccount(await ownAccount(id,user.id)))},{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);} }
