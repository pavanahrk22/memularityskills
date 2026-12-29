import { SecurityStatus } from "@prisma/client";
import { ShieldAlert, ShieldCheck, ShieldQuestion, ShieldX } from "lucide-react";
import { getPublicSecurityLabel } from "@/lib/security-gates";

export function SecurityBadge({
  status,
  scanDate,
}: {
  status: SecurityStatus;
  scanDate?: Date | string | null;
}) {
  const info = getPublicSecurityLabel(status);

  const toneClasses: Record<typeof info.tone, string> = {
    approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
    warning: "bg-amber-50 text-amber-800 border-amber-200",
    pending: "bg-slate-100 text-slate-700 border-slate-200",
    rejected: "bg-rose-50 text-rose-800 border-rose-200",
  };

  const Icon =
    info.tone === "approved"
      ? ShieldCheck
      : info.tone === "warning"
        ? ShieldAlert
        : info.tone === "rejected"
          ? ShieldX
          : ShieldQuestion;

  const formattedDate = scanDate
    ? new Date(scanDate).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <span
      title={info.description}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneClasses[info.tone]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{info.label}</span>
      {formattedDate && (
        <span className="text-[11px] opacity-75">· {formattedDate}</span>
      )}
    </span>
  );
}
