export default function SkillsLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="h-8 w-48 rounded-lg bg-slate-200 animate-pulse" />
      <div className="mt-2 h-4 w-80 rounded bg-slate-200 animate-pulse" />
      <div className="mt-6 h-24 rounded-xl bg-slate-200 animate-pulse" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="h-56 rounded-xl border border-slate-200 bg-white p-5 animate-pulse"
          >
            <div className="h-4 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-5 w-48 rounded bg-slate-200" />
            <div className="mt-3 h-4 w-full rounded bg-slate-100" />
            <div className="mt-2 h-4 w-3/4 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}
