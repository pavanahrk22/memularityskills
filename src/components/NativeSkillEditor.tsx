"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";

interface CategoryOption {
  slug: string;
  name: string;
}

interface InitialSkillData {
  skillId: string;
  name: string;
  summary: string;
  description: string;
  categorySlug: string;
  licenceIdentifier: string;
  supportedAgents: string[];
  declaredPermissions: string[];
  tags: string[];
  suggestedNextVersion: string;
}

interface FileEntry {
  relativePath: string;
  content: string;
}

const DEFAULT_SKILL_MD = `---
name: my-skill
description: Brief description of what this skill does.
---

# My Skill

## Instructions
Provide clear, bounded instructions for the AI agent.
`;

export function NativeSkillEditor({
  categories,
  initialSkill,
}: {
  categories: CategoryOption[];
  initialSkill?: InitialSkillData;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialSkill?.name ?? "");
  const [summary, setSummary] = useState(initialSkill?.summary ?? "");
  const [description, setDescription] = useState(
    initialSkill?.description ?? ""
  );
  const [categorySlug, setCategorySlug] = useState(
    initialSkill?.categorySlug ?? categories[0]?.slug ?? ""
  );
  const [versionLabel, setVersionLabel] = useState(
    initialSkill?.suggestedNextVersion ?? "1.0.0"
  );
  const [licenceIdentifier, setLicenceIdentifier] = useState(
    initialSkill?.licenceIdentifier ?? "MIT"
  );
  const [supportedAgentsText, setSupportedAgentsText] = useState(
    initialSkill?.supportedAgents.join(", ") ?? "Claude Code, Gemini CLI"
  );
  const [permissionsText, setPermissionsText] = useState(
    initialSkill?.declaredPermissions.join(", ") ?? "read:workspace"
  );
  const [tagsText, setTagsText] = useState(initialSkill?.tags.join(", ") ?? "");

  const [files, setFiles] = useState<FileEntry[]>([
    { relativePath: "SKILL.md", content: DEFAULT_SKILL_MD },
  ]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [newFilePath, setNewFilePath] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleAddFile() {
    const trimmed = newFilePath.trim();
    if (!trimmed) return;
    if (files.some((f) => f.relativePath === trimmed)) {
      setError(`File "${trimmed}" already exists.`);
      return;
    }
    setError(null);
    setFiles((prev) => [...prev, { relativePath: trimmed, content: "" }]);
    setActiveIndex(files.length);
    setNewFilePath("");
  }

  function handleRemoveFile(idx: number) {
    if (files[idx]?.relativePath === "SKILL.md") return;
    const next = files.filter((_, i) => i !== idx);
    setFiles(next);
    setActiveIndex(Math.max(0, idx - 1));
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList) return;
    setError(null);
    const additions: FileEntry[] = [];
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      additions.push({ relativePath: file.name, content: text });
    }
    setFiles((prev) => {
      const merged = [...prev];
      for (const add of additions) {
        const idx = merged.findIndex((f) => f.relativePath === add.relativePath);
        if (idx >= 0) {
          merged[idx] = add;
        } else {
          merged.push(add);
        }
      }
      return merged;
    });
    e.target.value = "";
  }

  async function handleSave(submitForReview: boolean) {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/internal/submissions/native", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skillId: initialSkill?.skillId,
          name,
          summary,
          description,
          categorySlug,
          versionLabel,
          licenceIdentifier,
          supportedAgents: supportedAgentsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          declaredPermissions: permissionsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          tags: tagsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          submitForReview,
          files,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to save skill.");
        return;
      }
      router.push("/account/submissions");
      router.refresh();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeFile = files[activeIndex] ?? files[0];

  return (
    <div className="space-y-6">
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="versionLabel"
            className="block text-xs font-medium text-slate-700"
          >
            Version label (immutable once saved) *
          </label>
          <input
            id="versionLabel"
            type="text"
            required
            value={versionLabel}
            onChange={(e) => setVersionLabel(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="licence"
            className="block text-xs font-medium text-slate-700"
          >
            Licence (SPDX) *
          </label>
          <input
            id="licence"
            type="text"
            required
            value={licenceIdentifier}
            onChange={(e) => setLicenceIdentifier(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>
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
          Listing description (Markdown) *
        </label>
        <textarea
          id="description"
          rows={4}
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="agents"
            className="block text-xs font-medium text-slate-700"
          >
            Supported agents
          </label>
          <input
            id="agents"
            type="text"
            value={supportedAgentsText}
            onChange={(e) => setSupportedAgentsText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="permissions"
            className="block text-xs font-medium text-slate-700"
          >
            Declared permissions
          </label>
          <input
            id="permissions"
            type="text"
            value={permissionsText}
            onChange={(e) => setPermissionsText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="tags"
            className="block text-xs font-medium text-slate-700"
          >
            Tags
          </label>
          <input
            id="tags"
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Inert Skill Files Editor */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Skill files (stored inertly, never executed)
            </h2>
            <p className="text-[11px] text-slate-500">
              Allowed: SKILL.md, .md, .txt, .json, .yaml, .yml, .py, .js, .ts,
              .sh, .bash (max 512 KB/file, 2 MB total).
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload files
            <input
              type="file"
              multiple
              accept=".md,.txt,.json,.yaml,.yml,.py,.js,.ts,.sh,.bash"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {files.map((f, idx) => (
            <div
              key={f.relativePath}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono ${
                idx === activeIndex
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveIndex(idx)}
                className="focus:outline-none"
              >
                {f.relativePath}
              </button>
              {f.relativePath !== "SKILL.md" && (
                <button
                  type="button"
                  onClick={() => handleRemoveFile(idx)}
                  aria-label={`Remove ${f.relativePath}`}
                  className="opacity-70 hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="mt-3 flex gap-2">
          <input
            type="text"
            value={newFilePath}
            onChange={(e) => setNewFilePath(e.target.value)}
            placeholder="e.g. scripts/helper.py or references/guide.md"
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900"
          />
          <button
            type="button"
            onClick={handleAddFile}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add file
          </button>
        </div>

        {activeFile && (
          <textarea
            aria-label={`Contents of ${activeFile.relativePath}`}
            rows={10}
            value={activeFile.content}
            onChange={(e) => {
              const val = e.target.value;
              setFiles((prev) =>
                prev.map((f, i) =>
                  i === activeIndex ? { ...f, content: val } : f
                )
              );
            }}
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900"
          />
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSave(false)}
          className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          Save as draft
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSave(true)}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {submitting ? "Submitting..." : "Submit for scan & moderation"}
        </button>
      </div>
    </div>
  );
}
