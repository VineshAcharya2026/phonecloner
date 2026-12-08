"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearSession, getStoredUser, type AuthUser } from "@/lib/api";

export function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const u = getStoredUser();
    if (!u || !localStorage.getItem("pc_access_token")) {
      router.replace("/login");
      return;
    }
    setUser(u);
  }, [router]);

  if (!user) {
    return <div className="flex min-h-screen items-center justify-center text-navy-800/60">Loading…</div>;
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-navy-900/5 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="font-display text-lg font-bold text-navy-900">PHONE CLONER</Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/connect" className="text-navy-800/70 hover:text-electric">Migrate</Link>
            <Link href="/history" className="text-navy-800/70 hover:text-electric">History</Link>
            <Link href="/settings" className="text-navy-800/70 hover:text-electric">Settings</Link>
            <button
              className="pc-btn-ghost"
              onClick={() => {
                clearSession();
                router.push("/login");
              }}
            >
              Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
