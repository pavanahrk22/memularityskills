import { NextResponse } from "next/server";
import { getPublicApiSkill } from "@/lib/public-api";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

export async function GET(
  request: Request,
  context: { params: Promise<{ idOrSlug: string }> }
) {
  if (process.env.FEATURE_PUBLIC_API === "false") {
    return NextResponse.json({ error: "Public API is disabled." }, { status: 404 });
  }

  const rl = checkRateLimit(getClientKey(request, "api-v1"), 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { idOrSlug } = await context.params;
  const skill = await getPublicApiSkill(idOrSlug);
  if (!skill) {
    return NextResponse.json({ error: "Skill not found." }, { status: 404 });
  }

  return NextResponse.json({
    apiVersion: "v1",
    skillId: skill.id,
    slug: skill.slug,
    listingType: skill.listingType,
    canonicalSourceUrl: skill.canonicalSourceUrl,
    sourcePlatform: skill.sourcePlatform,
    version: skill.version,
    security: skill.security,
  });
}
