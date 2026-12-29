import { Suspense } from "react";
import Link from "next/link";
import { ListingType } from "@prisma/client";
import {
  getFilterFacets,
  listCategoriesWithCounts,
  listPublicSkills,
  type SkillSortOption,
} from "@/lib/skills";
import { CatalogueFilters } from "@/components/CatalogueFilters";
import { SkillCard } from "@/components/SkillCard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Browse Skills",
  description:
    "Search and filter AI-agent skills across external repositories and Memularity-hosted listings.",
};

interface SkillsPageProps {
  searchParams: Promise<{
    q?: string;
    category?: string;
    type?: string;
    agent?: string;
    licence?: string;
    sort?: string;
  }>;
}

export default async function SkillsPage({ searchParams }: SkillsPageProps) {
  const sp = await searchParams;
  const listingType =
    sp.type === "EXTERNAL"
      ? ListingType.EXTERNAL
      : sp.type === "NATIVE"
        ? ListingType.NATIVE
        : undefined;

  const sort: SkillSortOption =
    sp.sort === "popular" || sp.sort === "newest" ? sp.sort : "relevance";

  const [{ skills, total }, categories, facets] = await Promise.all([
    listPublicSkills({
      query: sp.q,
      categorySlug: sp.category,
      listingType,
      agent: sp.agent,
      licence: sp.licence,
      sort,
    }),
    listCategoriesWithCounts(),
    getFilterFacets(),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Skill Catalogue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Showing {total} {total === 1 ? "skill" : "skills"} that meet
            publication and SkillSpector security review gates.
          </p>
        </div>
        <Link
          href="/add-skill"
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Add Skill
        </Link>
      </div>

      <div className="mt-6">
        <Suspense fallback={<div className="h-24 rounded-xl bg-slate-100 animate-pulse" />}>
          <CatalogueFilters
            categories={categories}
            agents={facets.agents}
            licences={facets.licences}
          />
        </Suspense>
      </div>

      {skills.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            No matching skills found
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Try adjusting your search query or clearing active filters.
          </p>
          <Link
            href="/skills"
            className="mt-4 inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset filters
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((skill) => (
            <SkillCard key={skill.id} skill={skill} />
          ))}
        </div>
      )}
    </div>
  );
}
