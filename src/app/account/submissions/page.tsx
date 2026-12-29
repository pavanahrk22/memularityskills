import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { SecurityBadge } from "@/components/SecurityBadge";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Submissions",
};

export default async function AccountSubmissionsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login?callbackUrl=/account/submissions");
  }

  const skills = await prisma.skill.findMany({
    where: { creatorUserId: user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      category: { select: { name: true } },
      versions: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Submission Status
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Private view of your drafts and submitted skills.
          </p>
        </div>
        <Link
          href="/add-skill"
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Add Skill
        </Link>
      </div>

      {skills.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
          You have not submitted any skills yet.
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {skills.map((skill) => {
            const latest = skill.versions[0];
            return (
              <div
                key={skill.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {skill.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {skill.listingType} · {skill.category.name}
                      {latest ? ` · v${latest.versionLabel}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      Publication: {skill.publicationStatus}
                    </span>
                    <SecurityBadge status={skill.securityStatus} />
                  </div>
                </div>
                {latest && (
                  <p className="mt-3 font-mono text-[11px] text-slate-500">
                    Immutable hash: {latest.contentHash}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
