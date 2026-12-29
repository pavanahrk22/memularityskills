import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { UnauthorizedError } from "@/lib/rbac";
import { requireAuth } from "@/lib/session";
import { assertSameOrigin, CsrfError } from "@/lib/csrf";
import { recordAuditLog } from "@/lib/audit";

const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(60),
});

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireAuth();
    const body = await request.json();
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Display name must be 2–60 characters." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { displayName: parsed.data.displayName },
      select: { id: true, email: true, displayName: true, role: true },
    });

    await recordAuditLog({
      actorUserId: user.id,
      action: "USER_PROFILE_UPDATED",
      targetType: "User",
      targetId: user.id,
      beforeState: { displayName: user.displayName },
      afterState: { displayName: updated.displayName },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    if (err instanceof CsrfError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to update profile." },
      { status: 500 }
    );
  }
}
