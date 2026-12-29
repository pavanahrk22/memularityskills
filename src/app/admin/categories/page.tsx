import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "@/components/AdminNav";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Categories Admin",
};

export default async function AdminCategoriesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin/categories");
  if (
    user.role !== UserRole.ADMIN &&
    user.role !== UserRole.CONTENT_MODERATOR &&
    user.role !== UserRole.SECURITY_REVIEWER
  ) {
    redirect("/");
  }

  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { skills: true } } },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Categories
      </h1>
      <div className="mt-5">
        <AdminNav active="categories" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Slug</th>
              <th className="px-4 py-3 font-semibold">Description</th>
              <th className="px-4 py-3 font-semibold">Total Skills</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {categories.map((cat) => (
              <tr key={cat.id}>
                <td className="px-4 py-3 font-medium text-slate-900">
                  {cat.name}
                </td>
                <td className="px-4 py-3 font-mono text-slate-600">
                  {cat.slug}
                </td>
                <td className="px-4 py-3 text-slate-600">{cat.description}</td>
                <td className="px-4 py-3 font-mono text-slate-700">
                  {cat._count.skills}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
