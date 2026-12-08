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
