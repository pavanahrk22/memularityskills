import { NextResponse } from "next/server";
import { z } from "zod";
import { UnauthorizedError } from "@/lib/rbac";
import { requireAuth } from "@/lib/session";
import { assertSameOrigin, CsrfError } from "@/lib/csrf";
import { submitSkillReport } from "@/lib/operations";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const rl = checkRateLimit(getClientKey(request, "report-submit"), 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many reports submitted. Please try again later." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    const user = await requireAuth();
    const body = await request.json();
    const report = await submitSkillReport(user, body);
    return NextResponse.json({ reportId: report.id }, { status: 201 });
  } catch (err) {
    if (err instanceof CsrfError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid report details (minimum 10 characters)." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to submit report." },
      { status: 400 }
    );
  }
}
