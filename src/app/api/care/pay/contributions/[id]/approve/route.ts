import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireIdentity,assertSameOrigin } from '@/lib/care-agent/auth';
import { body,fail,limit } from '@/lib/care-agent/http';
import { approveContribution } from '@/lib/pey/expenses';
export const runtime='nodejs';
export async function POST(request:Request,context:{params:Promise<{id:string}>}){try{assertSameOrigin(request);const user=await requireIdentity();await limit('carepay-approve',user.id,60);z.object({}).strict().parse(await body(request));const id=z.uuid().parse((await context.params).id);return NextResponse.json({contribution:await approveContribution(id,user.id)},{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);}}
