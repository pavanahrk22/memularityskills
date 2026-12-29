import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  Layers,
  Search,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { listCategoriesWithCounts, listPublicSkills } from "@/lib/skills";
import { SkillCard } from "@/components/SkillCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [categories, featuredResult, popularResult, recentResult] =
    await Promise.all([
      listCategoriesWithCounts(),
      listPublicSkills({ featuredOnly: true, sort: "relevance", limit: 3 }),
      listPublicSkills({ sort: "popular", limit: 3 }),
      listPublicSkills({ sort: "newest", limit: 3 }),
    ]);

  return (
    <div>
      {/* Hero & Search */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              Scanned with NVIDIA SkillSpector &amp; human-reviewed
            </span>

            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Discover skills for your AI agents.
            </h1>

            <p className="mt-4 text-base text-slate-600 sm:text-lg">
              Explore skills from across the AI ecosystem, or publish your own
              for others to discover.
            </p>

            <form
              action="/skills"
              method="get"
              className="mx-auto mt-8 flex max-w-xl flex-col gap-2.5 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  name="q"
                  placeholder="Search skills, tags, or supported agents..."
                  aria-label="Search skills"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-4 pl-10 text-sm text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white shadow-xs hover:bg-slate-800 transition-colors"
              >
                Search catalogue
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-sm">
              <Link
                href="/skills"
                className="font-medium text-slate-700 hover:text-slate-900"
              >
                Browse all skills &rarr;
              </Link>
              <Link
                href="/add-skill"
                className="font-medium text-blue-700 hover:text-blue-800"
              >
                Add a skill &rarr;
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-slate-900">
            Browse by category
          </h2>
          <Link
            href="/skills"
            className="text-sm font-medium text-blue-700 hover:text-blue-800"
          >
            View all
          </Link>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="group rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-all hover:border-slate-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-700">
                  {cat.name}
                </h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {cat.skillCount}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                {cat.description}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Skills */}
      {featuredResult.skills.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-slate-900">
              Featured skills
            </h2>
            <Link
              href="/skills?sort=relevance"
              className="text-sm font-medium text-blue-700 hover:text-blue-800"
            >
              Explore featured
            </Link>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredResult.skills.map((skill) => (
              <SkillCard key={skill.id} skill={skill} />
            ))}
          </div>
        </section>
      )}

      {/* Popular & Recently Added */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-slate-900">
                Popular skills
              </h2>
              <Link
                href="/skills?sort=popular"
                className="text-sm font-medium text-blue-700 hover:text-blue-800"
              >
                See more
              </Link>
            </div>
            <div className="mt-4 space-y-4">
              {popularResult.skills.map((skill) => (
                <SkillCard key={skill.id} skill={skill} />
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-slate-900">
                Recently added
              </h2>
              <Link
                href="/skills?sort=newest"
                className="text-sm font-medium text-blue-700 hover:text-blue-800"
              >
                See more
              </Link>
            </div>
            <div className="mt-4 space-y-4">
              {recentResult.skills.map((skill) => (
                <SkillCard key={skill.id} skill={skill} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* External vs Memularity-hosted + Security explanation */}
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                <ExternalLink className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                External skills
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Skills hosted on GitHub or other supported public sources. We
                index metadata, scan the exact pinned revision, and send you to
                the canonical source.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                Memularity-hosted skills
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Native skills authored directly on Memularity Skills with
                immutable, content-hashed versions. Files are stored inertly and
                never executed on our servers.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <UserCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                Honest security review
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Every published version is scanned with NVIDIA SkillSpector. Any
                finding requires human review and rationale before listing.
                Scanning does not guarantee safety.
              </p>
              <Link
                href="/security"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline"
              >
                Read our security model
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Add Skill CTA */}
          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl bg-slate-900 p-8 text-white sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-semibold">
                Share a skill with the ecosystem
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                Submit an external repository link or author a native skill with
                immutable versioning.
              </p>
            </div>
            <Link
              href="/add-skill"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            >
              Add Skill
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
