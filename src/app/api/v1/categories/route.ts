import { NextResponse } from "next/server";
import { listCategoriesWithCounts } from "@/lib/skills";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

export async function GET(request: Request) {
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

  const categories = await listCategoriesWithCounts();
  return NextResponse.json({
    apiVersion: "v1",
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      description: c.description,
      skillCount: c.skillCount,
    })),
  });
}
