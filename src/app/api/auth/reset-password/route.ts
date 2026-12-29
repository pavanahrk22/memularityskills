import crypto from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, CsrfError } from "@/lib/csrf";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

const requestResetSchema = z.object({
  email: z.string().trim().email(),
});

const confirmResetSchema = z.object({
  email: z.string().trim().email(),
  token: z.string().trim().min(16),
  newPassword: z.string().min(8).max(128),
});

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const rl = checkRateLimit(getClientKey(request, "auth-reset"), 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many reset attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    const body = await request.json();

    if ("token" in body && "newPassword" in body) {
      const parsed = confirmResetSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid password reset payload." },
          { status: 400 }
        );
      }

      const email = parsed.data.email.toLowerCase();
      const hashed = hashToken(parsed.data.token);

      const vt = await prisma.verificationToken.findFirst({
        where: {
          identifier: `reset:${email}`,
          token: hashed,
          expires: { gt: new Date() },
        },
      });

      if (!vt) {
        return NextResponse.json(
          { error: "Invalid or expired reset token." },
          { status: 400 }
        );
      }

      const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
      const user = await prisma.user.update({
        where: { email },
        data: { passwordHash },
        select: { id: true },
      });

      await prisma.verificationToken.deleteMany({
        where: { identifier: `reset:${email}` },
      });

      await recordAuditLog({
        actorUserId: user.id,
        action: "PASSWORD_RESET_COMPLETED",
        targetType: "User",
        targetId: user.id,
      });

      return NextResponse.json({ ok: true });
    }

    const parsed = requestResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid email." }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });

    if (user) {
      const rawToken = crypto.randomBytes(24).toString("hex");
      const hashed = hashToken(rawToken);
      const expires = new Date(Date.now() + 30 * 60 * 1000);

      await prisma.verificationToken.deleteMany({
        where: { identifier: `reset:${email}` },
      });
      await prisma.verificationToken.create({
        data: {
          identifier: `reset:${email}`,
          token: hashed,
          expires,
        },
      });

      if (process.env.NODE_ENV !== "production") {
        console.info(
          `[DEV ONLY] Password reset token for ${email}: ${rawToken}`
        );
      }
    }

    // Always return 200 to prevent account enumeration
    return NextResponse.json({
      ok: true,
      message:
        "If an account exists for that email, reset instructions have been issued.",
    });
  } catch (err) {
    if (err instanceof CsrfError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Unable to process password reset." },
      { status: 500 }
    );
  }
}
