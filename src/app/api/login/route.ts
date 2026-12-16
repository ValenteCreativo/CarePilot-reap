import { assertSameOrigin, setIdentitySession } from "@/lib/care-agent/auth";
import { fail, limit } from "@/lib/care-agent/http";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { db, users } from "@/db";
import { setUserCookie } from "@/lib/auth";
import { eq } from "drizzle-orm";
import { verifyPassword } from "@/lib/password";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await request.json();
    const { email, password } = body as { email?: string; password?: string };

    if (!email || !password) {
      return NextResponse.json({ message: "Missing credentials" }, { status: 400 });
    }

    z.object({email:z.email().max(254),password:z.string().min(1).max(256)}).parse({email,password});
    const normalizedEmail = email.trim().toLowerCase();
    await limit("login", normalizedEmail, 5);

    const existing = await db.query.users.findFirst({
      where: eq(users.email, normalizedEmail),
    });

    if (!existing || !existing.passwordHash) {
      return NextResponse.json({ message: "Invalid email or password" }, { status: 401 });
    }

    const ok = verifyPassword(password, existing.passwordHash);
    if (!ok) {
      return NextResponse.json({ message: "Invalid email or password" }, { status: 401 });
    }

    await setIdentitySession({id:existing.id,email:existing.email!,name:existing.name || "Caregiver"});
    await setUserCookie(existing.id);

    return NextResponse.json({ ok: true, userId: existing.id });
  } catch (error) {
    return fail(error);
  }
}
