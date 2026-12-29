export const metadata = {
  title: "Submission & Content Guidelines",
  description: "Rules for submitting external and native skills.",
};

export default function GuidelinesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Submission &amp; Content Guidelines
      </h1>
      <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700">
        <section>
          <h2 className="text-lg font-semibold text-slate-900">
            Allowed native skill files
          </h2>
          <p className="mt-2">
            Native skills support <code>SKILL.md</code> and supporting inert
            files in the following formats: Markdown (<code>.md</code>), plain
            text (<code>.txt</code>), JSON (<code>.json</code>), YAML (
            <code>.yaml</code>, <code>.yml</code>), Python (<code>.py</code>),
            JavaScript (<code>.js</code>), TypeScript (<code>.ts</code>), and
            Shell/Bash (<code>.sh</code>, <code>.bash</code>). All files are
            stored outside public web roots as inert artefacts.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-slate-900">
            Attribution &amp; licensing
          </h2>
          <p className="mt-2">
            External submissions must point to a canonical HTTPS public source
            and accurately attribute the maintainer and licence. Do not submit
            rehosted copies of someone else&apos;s work as a native skill.
          </p>
        </section>

        <section id="reporting">
          <h2 className="text-lg font-semibold text-slate-900">
            Reporting listings
          </h2>
          <p className="mt-2">
            Listings suspected of malicious behaviour, broken canonical links,
            or misattribution may be reported for moderator and security review.
          </p>
        </section>
      </div>
    </div>
  );
}
