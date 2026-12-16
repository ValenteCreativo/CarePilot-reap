import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireIdentity,assertSameOrigin } from '@/lib/care-agent/auth';
import { body,fail,limit } from '@/lib/care-agent/http';
import { attachExpenseAccount } from '@/lib/pey/expenses';
export const runtime='nodejs';
export async function POST(request:Request,context:{params:Promise<{id:string}>}){try{assertSameOrigin(request);const user=await requireIdentity();await limit('carepay-account-attach',user.id,30);const input=z.object({receivingAccountId:z.uuid()}).strict().parse(await body(request));return NextResponse.json(await attachExpenseAccount(z.uuid().parse((await context.params).id),user.id,input.receivingAccountId),{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);}}
