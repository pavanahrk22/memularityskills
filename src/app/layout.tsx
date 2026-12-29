import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: {
    default: "Memularity Skills — AI Agent Skill Directory",
    template: "%s | Memularity Skills",
  },
  description:
    "Discover AI-agent skills from across the ecosystem or publish your own native skills with transparent SkillSpector security review.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <Navbar
          user={
            user
              ? {
                  id: user.id,
                  displayName: user.displayName,
                  role: user.role,
                }
              : null
          }
        />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
