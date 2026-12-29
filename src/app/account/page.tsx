import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Account",
};

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login?callbackUrl=/account");
  }

  const skillCount = await prisma.skill.count({
    where: { creatorUserId: user.id },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Welcome, {user.displayName}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Role: <span className="font-mono text-xs">{user.role}</span> ·{" "}
        {skillCount} {skillCount === 1 ? "skill" : "skills"} created
      </p>

      <div className="mt-8 grid gap-5 sm:grid-cols-3">
        <Link
          href="/account/submissions"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs hover:border-slate-300"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Submission Status
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Track moderation and SkillSpector scan progress for your
            submissions.
          </p>
        </Link>

        <Link
          href="/account/skills"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs hover:border-slate-300"
        >
          <h2 className="text-sm font-semibold text-slate-900">Your Skills</h2>
          <p className="mt-1 text-xs text-slate-600">
            View immutable versions and create new versions for native skills.
          </p>
        </Link>

        <Link
          href="/account/settings"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs hover:border-slate-300"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Profile Settings
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Update your creator display name and view account details.
          </p>
        </Link>
      </div>
    </div>
  );
}
