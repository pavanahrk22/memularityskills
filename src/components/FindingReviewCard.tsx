"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface FindingReviewCardProps {
  finding: {
    id: string;
    ruleId: string;
    severity: string;
    title: string;
    description: string;
    filePath: string | null;
    lineStart: number | null;
    lineEnd: number | null;
    evidence: string | null;
    analysisType: string | null;
    review: {
      decision: string;
      rationale: string;
      evidenceNotes: string | null;
      reviewedAt: string;
      reviewer: { id: string; displayName: string };
      secondReviewer: { id: string; displayName: string } | null;
      secondReviewDecision: string | null;
    } | null;
  };
  currentUserId: string;
  isCreator: boolean;
}

export function FindingReviewCard({
  finding,
  currentUserId,
  isCreator,
}: FindingReviewCardProps) {
  const router = useRouter();
  const [decision, setDecision] = useState(
    finding.review?.decision ?? "FALSE_POSITIVE"
  );
  const [rationale, setRationale] = useState(finding.review?.rationale ?? "");
  const [evidenceNotes, setEvidenceNotes] = useState(
    finding.review?.evidenceNotes ?? ""
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isCriticalSecondReview =
    finding.severity === "CRITICAL" &&
    finding.review !== null &&
    finding.review.reviewer.id !== currentUserId;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/internal/admin/security-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          findingId: finding.id,
          decision,
          rationale,
          evidenceNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to record review.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while saving review.");
    } finally {
      setSaving(false);
    }
  }

  const severityBadgeClass =
    finding.severity === "CRITICAL"
      ? "bg-rose-100 text-rose-800"
      : finding.severity === "HIGH"
        ? "bg-orange-100 text-orange-800"
        : finding.severity === "MEDIUM"
          ? "bg-amber-100 text-amber-800"
          : "bg-slate-100 text-slate-700";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`rounded px-2 py-0.5 text-xs font-semibold ${severityBadgeClass}`}
          >
            {finding.severity}
          </span>
          <span className="font-mono text-xs font-medium text-slate-700">
            {finding.ruleId}
          </span>
          {finding.analysisType && (
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
              {finding.analysisType}
            </span>
          )}
        </div>

        {finding.filePath && (
          <span className="font-mono text-xs text-slate-500">
            {finding.filePath}
            {finding.lineStart ? `:${finding.lineStart}` : ""}
            {finding.lineEnd ? `-${finding.lineEnd}` : ""}
          </span>
        )}
      </div>

      <h3 className="mt-3 text-base font-semibold text-slate-900">
        {finding.title}
      </h3>
      <p className="mt-1 text-sm text-slate-700">{finding.description}</p>

      {finding.evidence && (
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
          {finding.evidence}
        </pre>
      )}

      {finding.review && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <p>
            <strong>Recorded Decision:</strong>{" "}
            <span className="font-mono">{finding.review.decision}</span> by{" "}
            {finding.review.reviewer.displayName}
          </p>
          <p className="mt-1">
            <strong>Rationale:</strong> {finding.review.rationale}
          </p>
          {finding.review.secondReviewer && (
            <p className="mt-1">
              <strong>Second Review:</strong>{" "}
              <span className="font-mono">
                {finding.review.secondReviewDecision}
              </span>{" "}
              by {finding.review.secondReviewer.displayName}
            </p>
          )}
        </div>
      )}

      {isCreator ? (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          Separation of duties: you cannot review findings on your own skill.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          {isCriticalSecondReview && (
            <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
              Critical finding: submitting this form records your{" "}
              <strong>second-reviewer</strong> sign-off.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Disposition
              </label>
              <select
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              >
                <option value="FALSE_POSITIVE">FALSE_POSITIVE (rationale required)</option>
                <option value="CONFIRMED_RISK">CONFIRMED_RISK (blocks approval)</option>
                <option value="ACCEPTED_RISK">ACCEPTED_RISK (audit only; blocks MVP)</option>
                <option value="UNRESOLVED">UNRESOLVED</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Evidence notes (optional)
              </label>
              <input
                type="text"
                value={evidenceNotes}
                onChange={(e) => setEvidenceNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Written rationale (minimum 10 characters for FALSE_POSITIVE / ACCEPTED_RISK)
            </label>
            <textarea
              rows={2}
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving
              ? "Saving..."
              : isCriticalSecondReview
                ? "Record second-reviewer decision"
                : "Record finding decision"}
          </button>
        </form>
      )}
    </div>
  );
}
