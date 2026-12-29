export const metadata = {
  title: "Privacy Policy",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Privacy Policy
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-slate-700">
        Visitors can browse and search the public Memularity Skills directory
        without creating an account. Personal account data, internal security
        review notes, and private draft submissions are never exposed via public
        pages or the public read-only API.
      </p>
    </div>
  );
}
