import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { listModerationQueue } from "@/lib/moderation";
import { PUBLIC_ELIGIBLE_SECURITY_STATUSES } from "@/lib/security-gates";
import { AdminNav } from "@/components/AdminNav";
import { SecurityBadge } from "@/components/SecurityBadge";
import { ModerationActionForm } from "@/components/ModerationActionForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Content Moderation Queue",
};

export default async function ModerationQueuePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin/moderation");
  if (
    user.role !== UserRole.CONTENT_MODERATOR &&
    user.role !== UserRole.ADMIN
  ) {
    redirect("/");
  }

  const skills = await listModerationQueue();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Content Moderation Queue
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Review listing quality, attribution, source legitimacy, and licence
        metadata. Content moderation cannot bypass security gates.
      </p>

      <div className="mt-5">
        <AdminNav active="moderation" />
      </div>

      {skills.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
          No submissions currently pending content moderation.
        </div>
      ) : (
        <div className="space-y-4">
          {skills.map((skill) => {
            const latest = skill.versions[0];
            const canPublish = PUBLIC_ELIGIBLE_SECURITY_STATUSES.includes(
              skill.securityStatus
            );

            return (
              <div
                key={skill.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {skill.name}{" "}
                      {latest && (
                        <span className="font-mono text-xs text-slate-500">
                          v{latest.versionLabel}
                        </span>
                      )}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      {skill.summary}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {skill.listingType} · {skill.category.name} · Licence:{" "}
                      {skill.licenceIdentifier ?? "Unspecified"} · Creator:{" "}
                      {skill.creator.displayName}
                    </p>
                    {skill.canonicalSourceUrl && (
                      <p className="mt-1 font-mono text-[11px] text-blue-700 break-all">
                        {skill.canonicalSourceUrl}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {skill.publicationStatus}
                    </span>
                    <SecurityBadge status={skill.securityStatus} />
                  </div>
                </div>

                {latest && (
                  <ModerationActionForm
                    skillVersionId={latest.id}
                    canPublish={canPublish}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
