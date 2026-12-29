"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ModerationActionForm({
  skillVersionId,
  canPublish,
}: {
  skillVersionId: string;
  canPublish: boolean;
}) {
  const router = useRouter();
  const [decision, setDecision] = useState(
    canPublish ? "APPROVE_PUBLISH" : "REQUEST_CHANGES"
  );
  const [rationale, setRationale] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/internal/admin/moderation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skillVersionId, decision, rationale }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Moderation action failed.");
        return;
      }
      setRationale("");
      router.refresh();
    } catch {
      setError("Network error while recording moderation decision.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      {!canPublish && (
        <p className="text-xs text-amber-800">
          Security gate has not passed yet; publishing is blocked until security
          review is approved.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Moderation Decision
          </label>
          <select
            value={decision}
            onChange={(e) => setDecision(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          >
            <option value="APPROVE_PUBLISH" disabled={!canPublish}>
              APPROVE_PUBLISH {!canPublish ? "(Blocked by security gate)" : ""}
            </option>
            <option value="REQUEST_CHANGES">REQUEST_CHANGES</option>
            <option value="REJECT">REJECT</option>
            <option value="UNPUBLISH">UNPUBLISH</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Rationale (required)
          </label>
          <input
            type="text"
            required
            minLength={5}
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            placeholder="Metadata, attribution, and licence verified..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {saving ? "Saving..." : "Submit moderation decision"}
      </button>
    </form>
  );
}
