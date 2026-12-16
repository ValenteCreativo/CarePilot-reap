import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireIdentity } from '@/lib/care-agent/auth';
import { fail,limit } from '@/lib/care-agent/http';
import { authorizedPayment,refreshPayment,paymentView } from '@/lib/pey/service';
export const runtime='nodejs';
export async function GET(_request:Request,context:{params:Promise<{id:string}>}) {try{const user=await requireIdentity();await limit('pey-payment-status',user.id,120);const id=z.uuid().parse((await context.params).id);return NextResponse.json({payment:paymentView(await refreshPayment(await authorizedPayment(id,user.id)))},{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);} }
