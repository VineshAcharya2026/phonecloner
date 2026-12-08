"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";
import { CheckCircle2, Circle } from "lucide-react";

const PERMS = [
  {
    key: "contacts",
    name: "Contacts",
    why: "Required to export and import your address book as VCF.",
    accesses: "Names, phone numbers, emails you choose to migrate.",
    browser: true,
  },
  {
    key: "photos",
    name: "Photos",
    why: "Required to select and transfer image files.",
    accesses: "User-selected image files and albums.",
    browser: true,
  },
  {
    key: "videos",
    name: "Videos",
    why: "Required to select and transfer video files.",
    accesses: "User-selected video files.",
    browser: true,
  },
  {
    key: "documents",
    name: "Documents",
    why: "Required to browse and transfer PDFs and office files.",
    accesses: "User-selected documents only.",
    browser: true,
  },
  {
    key: "audio",
    name: "Audio files",
    why: "Required to transfer music and recordings you select.",
    accesses: "User-selected audio files.",
    browser: true,
  },
  {
    key: "sms",
    name: "SMS",
    why: "Backup/restore where Android policies allow.",
    accesses: "SMS threads via the Android companion (not available in browsers).",
    browser: false,
  },
  {
    key: "call_history",
    name: "Call history",
    why: "Migrate call logs where eligible under Android/Play policy.",
    accesses: "Call log entries via the Android companion only.",
    browser: false,
  },
];

type Status = "pending" | "granted" | "denied" | "unavailable";

export default function PermissionsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [status, setStatus] = useState<Record<string, Status>>(
    Object.fromEntries(PERMS.map((p) => [p.key, p.browser ? "pending" : "unavailable"])),
  );
  const [error, setError] = useState("");

  const grantedCount = useMemo(
    () => Object.values(status).filter((s) => s === "granted" || s === "unavailable").length,
    [status],
  );

  async function allow(key: string, browser: boolean) {
    if (!browser) {
      setStatus((s) => ({ ...s, [key]: "unavailable" }));
      return;
    }
    if (key === "contacts" && "contacts" in navigator && "ContactsManager" in window) {
      try {
        // @ts-expect-error Contact Picker API is optional
        await navigator.contacts.select(["name", "email", "tel"], { multiple: true });
        setStatus((s) => ({ ...s, [key]: "granted" }));
        return;
      } catch {
        // fall through to file-based consent acknowledgement
      }
    }
    // Browser file picks are granted at selection time; mark explicit user consent here.
    setStatus((s) => ({ ...s, [key]: "granted" }));
  }

  async function save() {
    try {
      await api(`/migrations/${id}/permissions`, {
        method: "POST",
        body: JSON.stringify({ permissions: status }),
      });
      router.push(`/connect/${id}/select`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save permissions");
    }
  }

  return (
    <Shell>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-electric">Step 3 · Permission onboarding</p>
      <h1 className="mt-2 font-display text-3xl font-bold text-navy-900">Review each permission</h1>
      <p className="mt-2 text-sm text-navy-800/65">We never silently grant access. SMS/call history require the Android companion.</p>

      <div className="mt-6 space-y-4">
        {PERMS.map((p) => (
          <div key={p.key} className="pc-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2">
                  {status[p.key] === "granted" ? (
                    <CheckCircle2 className="h-5 w-5 text-electric" />
                  ) : (
                    <Circle className="h-5 w-5 text-navy-800/30" />
                  )}
                  <h2 className="font-display text-lg font-semibold text-navy-900">{p.name}</h2>
                </div>
                <p className="mt-2 text-sm text-navy-800/70"><span className="font-medium">Why:</span> {p.why}</p>
                <p className="mt-1 text-sm text-navy-800/70"><span className="font-medium">Accesses:</span> {p.accesses}</p>
                <p className="mt-2 text-xs uppercase tracking-wide text-electric">{status[p.key]}</p>
              </div>
              <button className="pc-btn" onClick={() => allow(p.key, p.browser)}>
                {p.browser ? "Allow" : "Companion only"}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <p className="text-sm text-navy-800/60">{grantedCount}/{PERMS.length} reviewed</p>
        <button className="pc-btn" onClick={save}>Continue to data selection</button>
      </div>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
    </Shell>
  );
}
