import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import {
  ForbiddenError,
  requireRole,
  UnauthorizedError,
} from "@/lib/rbac";
import { requireAuth } from "@/lib/session";
import { assertSameOrigin, CsrfError } from "@/lib/csrf";
import {
  SecurityReviewError,
  submitFindingReview,
} from "@/lib/security-review";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireAuth();
    requireRole(user, [UserRole.SECURITY_REVIEWER, UserRole.ADMIN]);

    const body = await request.json();
    const result = await submitFindingReview(user, body);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof CsrfError || err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof z.ZodError || err instanceof SecurityReviewError) {
      return NextResponse.json(
        { error: err instanceof z.ZodError ? "Invalid review payload." : err.message },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Unable to record finding review." },
      { status: 500 }
    );
  }
}
