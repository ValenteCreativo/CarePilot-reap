import { NextResponse } from 'next/server';
import { requireIdentity,assertSameOrigin } from '@/lib/care-agent/auth';
import { body,fail,limit } from '@/lib/care-agent/http';
import { createExpense,expenseInput,overview } from '@/lib/pey/expenses';
export const runtime='nodejs';
export async function GET(){try{const user=await requireIdentity();return NextResponse.json({expenses:(await overview(user.id)).expenses},{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);}}
export async function POST(request:Request){try{assertSameOrigin(request);const user=await requireIdentity();await limit('carepay-expense',user.id,60);return NextResponse.json(await createExpense(user.id,expenseInput.parse(await body(request))),{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);}}
