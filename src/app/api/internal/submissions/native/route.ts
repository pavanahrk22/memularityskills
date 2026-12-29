import { NextResponse } from "next/server";
import { z } from "zod";
import { ForbiddenError, UnauthorizedError } from "@/lib/rbac";
import { requireAuth } from "@/lib/session";
import { assertSameOrigin, CsrfError } from "@/lib/csrf";
import { UploadValidationError } from "@/lib/upload-validation";
import { saveOrSubmitNativeSkill } from "@/lib/submissions";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireAuth();
    const body = await request.json();
    const result = await saveOrSubmitNativeSkill(user, body);
    return NextResponse.json(
      {
        skillId: result.skill.id,
        slug: result.skill.slug,
        versionId: result.version.id,
        versionLabel: result.version.versionLabel,
        contentHash: result.version.contentHash,
        publicationStatus: result.skill.publicationStatus,
        securityStatus: result.skill.securityStatus,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof CsrfError || err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed.", details: err.flatten() },
        { status: 400 }
      );
    }
    if (err instanceof UploadValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Submission failed." },
      { status: 400 }
    );
  }
}
