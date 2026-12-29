import { redirect } from "next/navigation";
import { ListingType } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { parseJsonStringArray } from "@/lib/security-gates";
import { NativeSkillEditor } from "@/components/NativeSkillEditor";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Create Native Skill",
};

export default async function CreateNativeSkillPage({
  searchParams,
}: {
  searchParams: Promise<{ skillId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login?callbackUrl=/create");
  }

  const sp = await searchParams;
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { slug: true, name: true },
  });

  let initialSkill;
  if (sp.skillId) {
    const existing = await prisma.skill.findFirst({
      where: {
        id: sp.skillId,
        creatorUserId: user.id,
        listingType: ListingType.NATIVE,
      },
      include: {
        category: { select: { slug: true } },
        versions: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });

    if (existing) {
      const latest = existing.versions[0];
      initialSkill = {
        skillId: existing.id,
        name: existing.name,
        summary: existing.summary,
        description: existing.description,
        categorySlug: existing.category.slug,
        licenceIdentifier: existing.licenceIdentifier ?? "MIT",
        supportedAgents: parseJsonStringArray(existing.supportedAgentsJson),
        declaredPermissions: parseJsonStringArray(
          existing.declaredPermissionsJson
        ),
        tags: parseJsonStringArray(existing.tagsJson),
        suggestedNextVersion: latest ? `${latest.versionLabel}-next` : "1.0.0",
      };
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {initialSkill
            ? `Create new version for ${initialSkill.name}`
            : "Create a native skill"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Native skill versions are immutable and content-hashed. Editing a
          published skill creates a new version that must be rescanned and
          reviewed.
        </p>
        <div className="mt-6">
          <NativeSkillEditor
            categories={categories}
            initialSkill={initialSkill}
          />
        </div>
      </div>
    </div>
  );
}
