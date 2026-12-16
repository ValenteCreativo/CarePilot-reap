import { NextResponse } from 'next/server';
import { requireIdentity,assertSameOrigin } from '@/lib/care-agent/auth';
import { body,fail,limit } from '@/lib/care-agent/http';
import { paymentInput } from '@/lib/pey/validation';
import { createPayment,paymentView } from '@/lib/pey/service';
export const runtime='nodejs';
export async function POST(request:Request) {try{assertSameOrigin(request);const user=await requireIdentity();await limit('pey-create-payment',user.id,30);const input=paymentInput.parse(await body(request));return NextResponse.json({payment:paymentView(await createPayment(input.contributionId,user.id))},{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);} }
