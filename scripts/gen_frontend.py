#!/usr/bin/env python3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def w(rel: str, content: str) -> None:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.lstrip("\n"), encoding="utf-8")
    print("wrote", rel)


# Remove CyberGuard pages
for rel in [
    "frontend/src/app/alerts/page.tsx",
    "frontend/src/app/dashboard/page.tsx",
    "frontend/src/app/devices/page.tsx",
    "frontend/src/app/lab/page.tsx",
    "frontend/src/app/network/page.tsx",
    "frontend/src/app/reports/page.tsx",
    "frontend/src/app/social/page.tsx",
    "frontend/src/components/Sidebar.tsx",
    "frontend/src/components/StatCard.tsx",
    "frontend/src/components/AppShell.tsx",
]:
    p = ROOT / rel
    if p.exists():
        p.unlink()
        print("removed", rel)

w(
    "frontend/tailwind.config.ts",
    r'''
import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#071428",
          900: "#0B1F3A",
          800: "#123056",
          700: "#1B3F6E",
        },
        electric: {
          DEFAULT: "#2F6BFF",
          soft: "#E8F0FF",
          dark: "#1E4FD6",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Segoe UI", "sans-serif"],
        body: ["var(--font-body)", "Segoe UI", "sans-serif"],
      },
      boxShadow: {
        card: "0 10px 30px rgba(11, 31, 58, 0.08)",
      },
    },
  },
  plugins: [],
} satisfies Config;
''',
)

w(
    "frontend/src/app/globals.css",
    r'''
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --background: #ffffff;
  --foreground: #0b1f3a;
}

body {
  color: var(--foreground);
  background:
    radial-gradient(circle at top right, rgba(47, 107, 255, 0.08), transparent 35%),
    radial-gradient(circle at bottom left, rgba(11, 31, 58, 0.05), transparent 40%),
    #ffffff;
}

@layer components {
  .pc-card {
    @apply rounded-2xl border border-navy-900/5 bg-white shadow-card;
  }
  .pc-input {
    @apply w-full rounded-xl border border-navy-900/10 bg-white px-3 py-2.5 text-sm text-navy-900 outline-none transition focus:border-electric;
  }
  .pc-btn {
    @apply inline-flex items-center justify-center gap-2 rounded-xl bg-electric px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-electric-dark disabled:opacity-50;
  }
  .pc-btn-ghost {
    @apply inline-flex items-center justify-center gap-2 rounded-xl border border-navy-900/10 bg-white px-5 py-2.5 text-sm font-medium text-navy-900 transition hover:border-electric hover:text-electric;
  }
}
''',
)

w(
    "frontend/src/lib/api.ts",
    r'''
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
};

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("pc_access_token");
}

export function setSession(accessToken: string, refreshToken?: string, user?: AuthUser) {
  localStorage.setItem("pc_access_token", accessToken);
  if (refreshToken) localStorage.setItem("pc_refresh_token", refreshToken);
  if (user) localStorage.setItem("pc_user", JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem("pc_access_token");
  localStorage.removeItem("pc_refresh_token");
  localStorage.removeItem("pc_user");
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("pc_user");
  return raw ? (JSON.parse(raw) as AuthUser) : null;
}

export function getAccessToken() {
  return getToken();
}

export async function api<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (options.auth !== false) {
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const WS_URL = (process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4000/ws");
''',
)

w(
    "frontend/src/app/layout.tsx",
    r'''
import type { Metadata } from "next";
import { Manrope, Sora } from "next/font/google";
import "./globals.css";

const display = Sora({ variable: "--font-display", subsets: ["latin"] });
const body = Manrope({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "PHONE CLONER – Secure Phone Migration",
  description: "Move contacts, photos, videos, and documents to your new Android phone with explicit consent.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable} font-body antialiased`}>{children}</body>
    </html>
  );
}
''',
)

w(
    "frontend/src/app/page.tsx",
    r'''
import Link from "next/link";
import { Smartphone, ShieldCheck, ArrowRightLeft } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="font-display text-xl font-bold tracking-tight text-navy-900">PHONE CLONER</div>
        <div className="flex gap-3">
          <Link href="/login" className="pc-btn-ghost">Sign in</Link>
          <Link href="/register" className="pc-btn">Get started</Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-10">
        <div className="pc-card overflow-hidden p-8 md:p-14">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-electric">Authorized migration</p>
          <h1 className="mt-4 max-w-3xl font-display text-4xl font-bold leading-tight text-navy-900 md:text-6xl">
            Your Phone. Everything Moved. One Simple Process.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-navy-800/70">
            Move your contacts, photos, videos, documents and supported phone data securely to your new device.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/connect" className="pc-btn text-base">START PHONE MIGRATION</Link>
            <Link href="/history" className="pc-btn-ghost">Transfer history</Link>
          </div>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { icon: Smartphone, title: "Pair both phones", text: "QR or secure link — no private device IDs in public URLs." },
            { icon: ShieldCheck, title: "Permission-first", text: "Clear consent for each category. Never silent grants." },
            { icon: ArrowRightLeft, title: "Direct transfer", text: "WebRTC device-to-device with live progress over WebSockets." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="pc-card p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-electric-soft text-electric">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-lg font-semibold text-navy-900">{title}</h2>
              <p className="mt-2 text-sm text-navy-800/65">{text}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
''',
)

print("frontend base written")
