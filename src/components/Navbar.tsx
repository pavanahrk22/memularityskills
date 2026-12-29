"use client";

import Link from "next/link";
import { useState } from "react";
import { signOut } from "next-auth/react";
import { Menu, ShieldCheck, X, PlusCircle, User, LogOut } from "lucide-react";

export interface NavbarUser {
  id: string;
  displayName: string;
  role: string;
}

export function Navbar({ user }: { user: NavbarUser | null }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Memularity Skills</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex"
          >
            <Link
              href="/skills"
              className="hover:text-slate-900 transition-colors"
            >
              Browse Skills
            </Link>
            <Link
              href="/security"
              className="hover:text-slate-900 transition-colors"
            >
              Security &amp; Review
            </Link>
            <Link
              href="/guidelines"
              className="hover:text-slate-900 transition-colors"
            >
              Guidelines
            </Link>
            <Link
              href="/about"
              className="hover:text-slate-900 transition-colors"
            >
              About
            </Link>
          </nav>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              {(user.role === "ADMIN" ||
                user.role === "SECURITY_REVIEWER" ||
                user.role === "CONTENT_MODERATOR") && (
                <Link
                  href="/admin"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Admin
                </Link>
              )}
              <Link
                href="/account"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <User className="h-4 w-4" aria-hidden="true" />
                {user.displayName}
              </Link>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/" })}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/auth/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign in
            </Link>
          )}
          <Link
            href="/add-skill"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white shadow-xs hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Add Skill
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 md:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            <Link
              href="/skills"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-3 py-2 hover:bg-slate-100"
            >
              Browse Skills
            </Link>
            <Link
              href="/security"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-3 py-2 hover:bg-slate-100"
            >
              Security &amp; Review
            </Link>
            <Link
              href="/guidelines"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-3 py-2 hover:bg-slate-100"
            >
              Guidelines
            </Link>
            <Link
              href="/about"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-3 py-2 hover:bg-slate-100"
            >
              About
            </Link>
            {user ? (
              <>
                <Link
                  href="/account"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md px-3 py-2 hover:bg-slate-100"
                >
                  Account ({user.displayName})
                </Link>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  className="rounded-md px-3 py-2 text-left text-slate-600 hover:bg-slate-100"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/auth/login"
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2 hover:bg-slate-100"
              >
                Sign in
              </Link>
            )}
            <Link
              href="/add-skill"
              onClick={() => setMobileOpen(false)}
              className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-white"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Add Skill
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
