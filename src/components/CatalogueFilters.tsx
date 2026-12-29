"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";

interface CatalogueFiltersProps {
  categories: { slug: string; name: string; skillCount: number }[];
  agents: string[];
  licences: string[];
  basePath?: string;
  hideCategoryFilter?: boolean;
}

export function CatalogueFilters({
  categories,
  agents,
  licences,
  basePath = "/skills",
  hideCategoryFilter = false,
}: CatalogueFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState(searchParams.get("q") ?? "");

  const currentCategory = searchParams.get("category") ?? "";
  const currentType = searchParams.get("type") ?? "";
  const currentAgent = searchParams.get("agent") ?? "";
  const currentLicence = searchParams.get("licence") ?? "";
  const currentSort = searchParams.get("sort") ?? "relevance";

  function updateParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `${basePath}?${qs}` : basePath);
    });
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    updateParams({ q: query.trim() });
  }

  function handleClearAll() {
    setQuery("");
    startTransition(() => {
      router.push(basePath);
    });
  }

  const hasActiveFilters = Boolean(
    searchParams.get("q") ||
      (!hideCategoryFilter && currentCategory) ||
      currentType ||
      currentAgent ||
      currentLicence ||
      (currentSort && currentSort !== "relevance")
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search skills by name, capability, tag, or category..."
            aria-label="Search skills"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {isPending ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Filters:
        </span>

        {!hideCategoryFilter && (
          <select
            aria-label="Filter by category"
            value={currentCategory}
            onChange={(e) => updateParams({ category: e.target.value })}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.name} ({cat.skillCount})
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by source type"
          value={currentType}
          onChange={(e) => updateParams({ type: e.target.value })}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All source types</option>
          <option value="EXTERNAL">External source</option>
          <option value="NATIVE">Memularity-hosted</option>
        </select>

        <select
          aria-label="Filter by supported agent"
          value={currentAgent}
          onChange={(e) => updateParams({ agent: e.target.value })}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All agents</option>
          {agents.map((agent) => (
            <option key={agent} value={agent}>
              {agent}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by licence"
          value={currentLicence}
          onChange={(e) => updateParams({ licence: e.target.value })}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All licences</option>
          {licences.map((lic) => (
            <option key={lic} value={lic}>
              {lic}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort results"
          value={currentSort}
          onChange={(e) => updateParams({ sort: e.target.value })}
          className="ml-auto rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="relevance">Sort: Featured &amp; relevance</option>
          <option value="popular">Sort: Most popular</option>
          <option value="newest">Sort: Recently added</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearAll}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
