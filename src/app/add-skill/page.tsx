import Link from "next/link";
import { ArrowRight, ExternalLink, Layers, ShieldAlert } from "lucide-react";

export const metadata = {
  title: "Add Skill",
  description:
    "Submit an external AI-agent skill or create a native skill on Memularity Skills.",
};

export default function AddSkillPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Add a Skill to Memularity Skills
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Choose whether to index a skill hosted in an external public
          repository or author and host a native skill directly here.
        </p>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <ExternalLink className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              Submit an external skill
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Add a link to a skill hosted on GitHub or another supported public
              source. Your skill remains at its canonical URL while we index
              metadata and scan the pinned revision.
            </p>
          </div>
          <div className="mt-6">
            <Link
              href="/submit/external"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              Submit external skill
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              Create a skill here
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Author and host a native skill on Memularity Skills with{" "}
              <code>SKILL.md</code> and supporting inert files, immutable
              versions, and content hashes.
            </p>
          </div>
          <div className="mt-6">
            <Link
              href="/create"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              Create native skill
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Mandatory scanning &amp; review</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              All submissions are scanned with NVIDIA SkillSpector before
              publication. Any finding requires human security review and
              documented rationale. Incomplete scans never pass, and
              confirmation of genuine risk blocks publication.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 text-center">
        <Link
          href="/guidelines"
          className="text-sm font-medium text-blue-700 hover:underline"
        >
          Read submission &amp; content guidelines &rarr;
        </Link>
      </div>
    </div>
  );
}
