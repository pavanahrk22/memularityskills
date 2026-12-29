import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getFilterFacets,
  listCategoriesWithCounts,
  listPublicSkills,
  type SkillSortOption,
} from "@/lib/skills";
import { CatalogueFilters } from "@/components/CatalogueFilters";
import { SkillCard } from "@/components/SkillCard";

export const dynamic = "force-dynamic";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    q?: string;
    type?: string;
    agent?: string;
    licence?: string;
    sort?: string;
  }>;
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  const category = await prisma.category.findUnique({
    where: { slug },
  });

  if (!category) {
    notFound();
  }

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
      categorySlug: slug,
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
      <div className="text-xs font-medium text-slate-500">
        <Link href="/skills" className="hover:text-slate-900">
          Catalogue
        </Link>{" "}
        / <span className="text-slate-900">{category.name}</span>
      </div>

      <div className="mt-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {category.name}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{category.description}</p>
        <p className="mt-1 text-xs text-slate-500">
          {total} {total === 1 ? "skill" : "skills"} available
        </p>
      </div>

      <div className="mt-6">
        <Suspense fallback={<div className="h-24 rounded-xl bg-slate-100 animate-pulse" />}>
          <CatalogueFilters
            categories={categories}
            agents={facets.agents}
            licences={facets.licences}
            basePath={`/categories/${slug}`}
            hideCategoryFilter
          />
        </Suspense>
      </div>

      {skills.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            No skills in this category match your filters
          </h2>
          <Link
            href={`/categories/${slug}`}
            className="mt-4 inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Clear filters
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
