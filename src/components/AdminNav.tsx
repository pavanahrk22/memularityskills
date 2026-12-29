import Link from "next/link";

export function AdminNav({ active }: { active: string }) {
  const items = [
    { href: "/admin", label: "Overview", key: "overview" },
    { href: "/admin/security-review", label: "Security Review", key: "security" },
    { href: "/admin/moderation", label: "Moderation", key: "moderation" },
    { href: "/admin/reports", label: "Reports", key: "reports" },
    { href: "/admin/submissions", label: "All Submissions", key: "submissions" },
    { href: "/admin/categories", label: "Categories", key: "categories" },
    { href: "/admin/audit-log", label: "Audit Log", key: "audit" },
    { href: "/admin/settings", label: "Settings", key: "settings" },
  ];

  return (
    <nav
      aria-label="Admin navigation"
      className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3"
    >
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            active === item.key
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
