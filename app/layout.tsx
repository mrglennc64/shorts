import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shorts Maker",
  description: "Scripts first — b-roll after approval",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-screen">
        <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--bg)]/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
            <Link href="/" className="flex items-baseline gap-3">
              <span className="text-lg font-black tracking-tight uppercase">
                Shorts Maker
              </span>
              <span className="hidden text-[11px] font-semibold uppercase tracking-widest text-[var(--muted)] sm:block">
                Scripts first · B-roll after approval
              </span>
            </Link>
            <nav className="flex items-center gap-2">
              <Link href="/" className="btn">
                Library
              </Link>
              <Link href="/new" className="btn btn-dark">
                ✦ New Short
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
