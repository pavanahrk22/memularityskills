import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { ExternalSubmissionForm } from "@/components/ExternalSubmissionForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Submit External Skill",
};

export default async function SubmitExternalPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login?callbackUrl=/submit/external");
  }

  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { slug: true, name: true },
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Submit an external skill
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Submissions remain private until scanned with NVIDIA SkillSpector and
          approved through human moderation.
        </p>
        <div className="mt-6">
          <ExternalSubmissionForm categories={categories} />
        </div>
      </div>
    </div>
  );
}
