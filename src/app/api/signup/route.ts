import { assertSameOrigin, setIdentitySession } from "@/lib/care-agent/auth";
import { fail, limit } from "@/lib/care-agent/http";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { db, users } from "@/db";
import { setUserCookie } from "@/lib/auth";
import { eq } from "drizzle-orm";
import { hashPassword } from "@/lib/password";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await request.json();
    const { email, password, name, phone } = body as {
      email?: string;
      password?: string;
      name?: string;
      phone?: string;
    };

    if (!email || !password || !name || !phone) {
      return NextResponse.json({ message: "Missing required fields" }, { status: 400 });
    }

    z.object({email:z.email().max(254),password:z.string().min(8).max(256),name:z.string().trim().min(1).max(80),phone:z.string().trim().min(7).max(30)}).parse({email,password,name,phone});
    const normalizedEmail = email.trim().toLowerCase();
    await limit("signup",normalizedEmail,5);
    const normalizedPhone = phone.trim();

    const existing = await db.query.users.findFirst({
      where: eq(users.email, normalizedEmail),
    });

    if (existing) {
      return NextResponse.json({ message: "Email already in use" }, { status: 409 });
    }

    const passwordHash = hashPassword(password);

    const [newUser] = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        passwordHash,
        name: name.trim(),
        phoneNumber: normalizedPhone,
      })
      .returning();

    await setIdentitySession({id:newUser.id,email:newUser.email!,name:newUser.name || "Caregiver"});
    await setUserCookie(newUser.id);

    return NextResponse.json({ ok: true, userId: newUser.id });
  } catch (error) {
    return fail(error);
  }
}
