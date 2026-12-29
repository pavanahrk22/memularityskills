import { NextResponse } from "next/server";
import { z } from "zod";
import { ForbiddenError, UnauthorizedError } from "@/lib/rbac";
import { requireAuth } from "@/lib/session";
import { assertSameOrigin, CsrfError } from "@/lib/csrf";
import {
  ModerationError,
  submitModerationDecision,
} from "@/lib/moderation";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireAuth();
    const body = await request.json();
    const result = await submitModerationDecision(user, body);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof CsrfError || err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof z.ZodError || err instanceof ModerationError) {
      return NextResponse.json(
        { error: err instanceof z.ZodError ? "Invalid moderation payload." : err.message },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Unable to record moderation decision." },
      { status: 500 }
    );
  }
}
