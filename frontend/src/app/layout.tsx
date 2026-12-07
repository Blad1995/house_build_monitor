import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "House build monitor",
  description: "Overview and management for house build expenses",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="mx-auto flex max-w-3xl items-center gap-6 px-4 py-4">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              House build monitor
            </Link>
            <nav className="flex gap-4 text-sm">
              <Link href="/" className="text-[var(--muted)] hover:text-[var(--foreground)]">
                Home
              </Link>
              <Link
                href="/invoices"
                className="text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                Invoices
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}