import { NextResponse } from "next/server";
import { assertSameOrigin,sessionCookie } from "@/lib/care-agent/auth";
import { fail } from "@/lib/care-agent/http";
export async function POST(request:Request) {
 try{assertSameOrigin(request);const response=NextResponse.json({ok:true});
 response.cookies.set("cp_uid","",{maxAge:0,path:"/"});response.cookies.set(sessionCookie,"",{maxAge:0,path:"/"});return response;
 }catch(e){return fail(e);}
}
