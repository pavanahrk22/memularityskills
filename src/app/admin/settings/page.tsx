import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { AdminNav } from "@/components/AdminNav";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Settings",
};

export default async function AdminSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin/settings");
  if (user.role !== UserRole.ADMIN) {
    redirect("/admin");
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Platform Security &amp; Policy Settings
      </h1>
      <div className="mt-5">
        <AdminNav active="settings" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-700 space-y-3 shadow-2xs">
        <div className="flex justify-between border-b border-slate-100 pb-2">
          <span className="font-medium text-slate-900">MVP Accepted-Risk Policy</span>
          <span className="font-mono">BLOCKED (False positives only)</span>
        </div>
        <div className="flex justify-between border-b border-slate-100 pb-2">
          <span className="font-medium text-slate-900">SkillSpector LLM Scanning</span>
          <span className="font-mono">
            {process.env.SKILLSPECTOR_ENABLE_LLM === "true" ? "ENABLED" : "DISABLED (--no-llm)"}
          </span>
        </div>
        <div className="flex justify-between border-b border-slate-100 pb-2">
          <span className="font-medium text-slate-900">Scanner Sandbox Mode</span>
          <span className="font-mono">
            {process.env.SKILLSPECTOR_SANDBOX_MODE || "local"}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="font-medium text-slate-900">Public Read-Only API</span>
          <span className="font-mono">
            {process.env.FEATURE_PUBLIC_API !== "false" ? "ENABLED" : "DISABLED"}
          </span>
        </div>
      </div>
    </div>
  );
}
