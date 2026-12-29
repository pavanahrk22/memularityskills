import Link from "next/link";
import { redirect } from "next/navigation";
import { ListingType } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Skills",
};

export default async function AccountSkillsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login?callbackUrl=/account/skills");
  }

  const skills = await prisma.skill.findMany({
    where: { creatorUserId: user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      versions: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Your Skills &amp; Versions
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Published versions are immutable. Creating a new version preserves
        previously reviewed snapshots.
      </p>

      {skills.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
          No skills created yet.
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {skills.map((skill) => (
            <div
              key={skill.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {skill.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {skill.listingType} · {skill.versions.length}{" "}
                    {skill.versions.length === 1 ? "version" : "versions"}
                  </p>
                </div>
                {skill.listingType === ListingType.NATIVE && (
                  <Link
                    href={`/create?skillId=${skill.id}`}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Create new version
                  </Link>
                )}
              </div>

              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                {skill.versions.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"
                  >
                    <span className="font-mono font-medium">
                      v{v.versionLabel}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {v.contentHash.slice(0, 16)}…
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
