"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface CategoryOption {
  slug: string;
  name: string;
}

export function ExternalSubmissionForm({
  categories,
}: {
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug ?? "");
  const [canonicalSourceUrl, setCanonicalSourceUrl] = useState("");
  const [sourcePlatform, setSourcePlatform] = useState("GitHub");
  const [maintainerName, setMaintainerName] = useState("");
  const [maintainerUrl, setMaintainerUrl] = useState("");
  const [versionLabel, setVersionLabel] = useState("1.0.0");
  const [sourceCommitOrRelease, setSourceCommitOrRelease] = useState("");
  const [licenceIdentifier, setLicenceIdentifier] = useState("MIT");
  const [supportedAgentsText, setSupportedAgentsText] = useState(
    "Claude Code, Gemini CLI"
  );
  const [tagsText, setTagsText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/internal/submissions/external", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          summary,
          description,
          categorySlug,
          canonicalSourceUrl,
          sourcePlatform,
          maintainerName,
          maintainerUrl,
          versionLabel,
          sourceCommitOrRelease,
          licenceIdentifier,
          supportedAgents: supportedAgentsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          tags: tagsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Submission failed.");
        return;
      }

      router.push("/account/submissions");
      router.refresh();
    } catch {
      setError("Network error while submitting.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="name"
            className="block text-xs font-medium text-slate-700"
          >
            Skill name *
          </label>
          <input
            id="name"
            type="text"
            required
            minLength={3}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="category"
            className="block text-xs font-medium text-slate-700"
          >
            Category *
          </label>
          <select
            id="category"
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          >
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor="canonicalSourceUrl"
          className="block text-xs font-medium text-slate-700"
        >
          Canonical HTTPS source URL *
        </label>
        <input
          id="canonicalSourceUrl"
          type="url"
          required
          placeholder="https://github.com/org/skill-repo"
          value={canonicalSourceUrl}
          onChange={(e) => setCanonicalSourceUrl(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Must be a public HTTPS URL. Localhost, private IPs, and non-HTTPS
          schemes are rejected.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="sourcePlatform"
            className="block text-xs font-medium text-slate-700"
          >
            Platform *
          </label>
          <input
            id="sourcePlatform"
            type="text"
            required
            value={sourcePlatform}
            onChange={(e) => setSourcePlatform(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="versionLabel"
            className="block text-xs font-medium text-slate-700"
          >
            Version label *
          </label>
          <input
            id="versionLabel"
            type="text"
            required
            value={versionLabel}
            onChange={(e) => setVersionLabel(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="sourceCommitOrRelease"
            className="block text-xs font-medium text-slate-700"
          >
            Pinned commit / tag *
          </label>
          <input
            id="sourceCommitOrRelease"
            type="text"
            required
            placeholder="v1.0.0 or commit SHA"
            value={sourceCommitOrRelease}
            onChange={(e) => setSourceCommitOrRelease(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="maintainerName"
            className="block text-xs font-medium text-slate-700"
          >
            Maintainer / author *
          </label>
          <input
            id="maintainerName"
            type="text"
            required
            value={maintainerName}
            onChange={(e) => setMaintainerName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="maintainerUrl"
            className="block text-xs font-medium text-slate-700"
          >
            Maintainer HTTPS URL (optional)
          </label>
          <input
            id="maintainerUrl"
            type="url"
            placeholder="https://github.com/org"
            value={maintainerUrl}
            onChange={(e) => setMaintainerUrl(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="licenceIdentifier"
          className="block text-xs font-medium text-slate-700"
        >
          Licence (SPDX)
        </label>
        <input
          id="licenceIdentifier"
          type="text"
          placeholder="MIT, Apache-2.0, etc."
          value={licenceIdentifier}
          onChange={(e) => setLicenceIdentifier(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
      </div>

      <div>
        <label
          htmlFor="summary"
          className="block text-xs font-medium text-slate-700"
        >
          Short summary (10–240 chars) *
        </label>
        <input
          id="summary"
          type="text"
          required
          minLength={10}
          maxLength={240}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
      </div>

      <div>
        <label
          htmlFor="description"
          className="block text-xs font-medium text-slate-700"
        >
          Description (Markdown) *
        </label>
        <textarea
          id="description"
          required
          rows={6}
          minLength={20}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="supportedAgents"
            className="block text-xs font-medium text-slate-700"
          >
            Supported agents (comma-separated)
          </label>
          <input
            id="supportedAgents"
            type="text"
            value={supportedAgentsText}
            onChange={(e) => setSupportedAgentsText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="tags"
            className="block text-xs font-medium text-slate-700"
          >
            Tags (comma-separated)
          </label>
          <input
            id="tags"
            type="text"
            placeholder="security, code-review"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {submitting ? "Submitting..." : "Submit for scan & moderation"}
        </button>
      </div>
    </form>
  );
}
