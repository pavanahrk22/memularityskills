"use client";

import Link from "next/link";
import { useState } from "react";
import { Flag } from "lucide-react";

export function ReportListingForm({
  skillId,
  isAuthenticated,
}: {
  skillId: string;
  isAuthenticated: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("BROKEN_LINK");
  const [details, setDetails] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isAuthenticated) {
    return (
      <Link
        href="/auth/login"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
        Sign in to report this listing
      </Link>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/internal/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skillId, reason, details }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to submit report.");
        return;
      }
      setMessage("Report submitted for moderator and security review.");
      setDetails("");
      setOpen(false);
    } catch {
      setError("Network error while submitting report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      {message && (
        <p className="mb-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">
          {message}
        </p>
      )}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
        Report this listing
      </button>

      {open && (
        <form onSubmit={handleSubmit} className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
          {error && (
            <p className="rounded bg-rose-50 p-2 text-xs text-rose-800">
              {error}
            </p>
          )}
          <select
            aria-label="Report reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
          >
            <option value="MALICIOUS">Suspected malicious behaviour</option>
            <option value="BROKEN_LINK">Broken canonical link</option>
            <option value="MISATTRIBUTED">Misattributed / licence issue</option>
            <option value="OUTDATED">Outdated listing</option>
            <option value="OTHER">Other</option>
          </select>
          <textarea
            rows={3}
            required
            minLength={10}
            placeholder="Describe the issue (min 10 characters)..."
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit report"}
          </button>
        </form>
      )}
    </div>
  );
}
