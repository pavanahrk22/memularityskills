import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { ProfileSettingsForm } from "@/components/ProfileSettingsForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Account Settings",
};

export default async function AccountSettingsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login?callbackUrl=/account/settings");
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Profile Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your creator attribution details.
        </p>
        <div className="mt-6">
          <ProfileSettingsForm
            initialDisplayName={user.displayName}
            email={user.email}
            role={user.role}
          />
        </div>
      </div>
    </div>
  );
}
