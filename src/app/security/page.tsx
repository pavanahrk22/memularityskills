export const metadata = {
  title: "Security & Review",
  description:
    "How Memularity Skills uses NVIDIA SkillSpector and mandatory human review.",
};

export default function SecurityPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Security &amp; Review Model
      </h1>
      <div className="mt-6 space-y-6 text-sm leading-relaxed text-slate-700">
        <section>
          <h2 className="text-lg font-semibold text-slate-900">
            1. Scanning with NVIDIA SkillSpector
          </h2>
          <p className="mt-2">
            Every submitted external revision or native skill version is scanned
            using NVIDIA SkillSpector in an isolated environment. Uploaded or
            fetched skill scripts are treated as inert data and are never
            executed.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-slate-900">
            2. Mandatory human review &amp; fail-closed gating
          </h2>
          <p className="mt-2">
            Any finding produced by SkillSpector—regardless of severity—triggers
            a human security review. Incomplete scans, timeouts, or scanner
            errors never count as a pass.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Original scanner reports are retained immutably and never erased.
            </li>
            <li>
              False-positive dispositions require a written rationale from an
              authorised reviewer.
            </li>
            <li>
              Critical findings require a second authorised reviewer before any
              exception can be considered.
            </li>
            <li>
              Confirmed genuine risks result in rejection or required changes.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-slate-900">
            3. Honest limitations
          </h2>
          <p className="mt-2">
            Automated scanning and human review identify potential risks; they
            do <strong>not</strong> guarantee that a skill is 100% safe.
            Runtime permissions belong to the agent or environment where you
            choose to use a skill.
          </p>
        </section>
      </div>
    </div>
  );
}
