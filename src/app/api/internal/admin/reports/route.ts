import { NextResponse } from "next/server";
import { z } from "zod";
import { ForbiddenError, UnauthorizedError } from "@/lib/rbac";
import { requireAuth } from "@/lib/session";
import { assertSameOrigin, CsrfError } from "@/lib/csrf";
import { resolveSkillReport } from "@/lib/operations";

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireAuth();
    const body = await request.json();
    const updated = await resolveSkillReport(user, body);
    return NextResponse.json({ report: updated });
  } catch (err) {
    if (err instanceof CsrfError || err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid report action payload." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to update report." },
      { status: 400 }
    );
  }
}
