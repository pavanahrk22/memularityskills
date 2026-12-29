import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, CsrfError } from "@/lib/csrf";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

const registerSchema = z.object({
  email: z.string().trim().email().max(120),
  displayName: z.string().trim().min(2).max(60),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const rl = checkRateLimit(getClientKey(request, "auth-register"), 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid registration input.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await prisma.user.create({
      data: {
        email,
        displayName: parsed.data.displayName,
        passwordHash,
        role: UserRole.CREATOR,
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
      },
    });

    await recordAuditLog({
      actorUserId: user.id,
      action: "USER_REGISTERED",
      targetType: "User",
      targetId: user.id,
      afterState: { role: user.role },
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    if (err instanceof CsrfError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Unable to register account." },
      { status: 500 }
    );
  }
}
