"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function AdminReportActionForm({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("RESOLVED");
  const [skillAction, setSkillAction] = useState("NONE");
  const [rationale, setRationale] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/internal/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId, status, skillAction, rationale }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to process report.");
        return;
      }
      setRationale("");
      router.refresh();
    } catch {
      setError("Network error while updating report.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
      {error && (
        <div className="rounded bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
        >
          <option value="UNDER_REVIEW">UNDER_REVIEW</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="DISMISSED">DISMISSED</option>
        </select>

        <select
          value={skillAction}
          onChange={(e) => setSkillAction(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
        >
          <option value="NONE">No listing change</option>
          <option value="SUSPEND">Suspend listing (security)</option>
          <option value="UNPUBLISH">Unpublish listing</option>
        </select>

        <input
          type="text"
          required
          minLength={5}
          placeholder="Action rationale..."
          value={rationale}
          onChange={(e) => setRationale(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
        />
      </div>
      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {saving ? "Saving..." : "Update report"}
      </button>
    </form>
  );
}
