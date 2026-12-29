export const metadata = {
  title: "About",
  description: "About the standalone Memularity Skills directory.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        About Memularity Skills
      </h1>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-700">
        <p>
          <strong>Memularity Skills</strong> is a standalone public directory
          for discovering AI-agent skills from across the ecosystem and
          publishing native skills with transparent version history.
        </p>
        <p>
          The platform supports two listing types: <strong>external skills</strong>{" "}
          (which remain hosted at their canonical public repository and open via
          verified source links) and <strong>native skills</strong> (authored
          directly on Memularity Skills with immutable, content-hashed
          versions).
        </p>
        <p>
          Memularity Skills is strictly a discovery and publishing directory. It
          does not execute uploaded or indexed skills, install them into your
          local agent, or act as an agent runtime.
        </p>
      </div>
    </div>
  );
}
