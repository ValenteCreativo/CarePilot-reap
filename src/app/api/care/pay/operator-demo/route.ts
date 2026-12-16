import { NextResponse } from 'next/server';
import { requireIdentity } from '@/lib/care-agent/auth';
import { fail,limit } from '@/lib/care-agent/http';
import { AgentError } from '@/lib/care-agent/types';
import { operatorDemoAllowed,readOperatorDemo } from '@/lib/pey/operator-demo';
export const runtime='nodejs';
export async function GET(){try{const user=await requireIdentity();if(!operatorDemoAllowed(user.id))throw new AgentError('OPERATOR_DEMO_FORBIDDEN','This test request is available only to the configured operator.',403);await limit('pey-operator-status',user.id,120);return NextResponse.json({demo:await readOperatorDemo(user.id)},{headers:{'Cache-Control':'no-store'}});}catch(e){return fail(e);}}
