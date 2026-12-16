import { NextResponse } from 'next/server';
import { requireIdentity } from '@/lib/care-agent/auth';
import { fail,limit } from '@/lib/care-agent/http';
import { overview } from '@/lib/pey/expenses';
export const runtime='nodejs';
export async function GET(){try{const user=await requireIdentity();await limit('carepay-overview',user.id,120);return NextResponse.json(await overview(user.id),{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);}}
