import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Memularity Skills
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Standalone AI-agent skill discovery and publishing directory.
              Skills are not executed or installed by this platform. Security
              scans identify potential risks and do not guarantee safety.
            </p>
          </div>

          <div className="flex flex-wrap gap-5 text-xs font-medium text-slate-600">
            <Link href="/skills" className="hover:text-slate-900">
              Catalogue
            </Link>
            <Link href="/security" className="hover:text-slate-900">
              Security
            </Link>
            <Link href="/guidelines" className="hover:text-slate-900">
              Guidelines
            </Link>
            <Link href="/about" className="hover:text-slate-900">
              About
            </Link>
            <Link href="/terms" className="hover:text-slate-900">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-slate-900">
              Privacy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
