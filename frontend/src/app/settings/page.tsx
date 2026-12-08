"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, getStoredUser } from "@/lib/api";

export default function SettingsPage() {
  const [profile, setProfile] = useState<{ email: string; fullName: string } | null>(getStoredUser());

  useEffect(() => {
    api<{ email: string; fullName: string }>("/auth/me").then(setProfile).catch(() => undefined);
  }, []);

  return (
    <Shell>
      <h1 className="font-display text-3xl font-bold text-navy-900">Account settings</h1>
      <div className="pc-card mt-6 max-w-xl space-y-3 p-6">
        <div>
          <div className="text-xs uppercase tracking-wide text-navy-800/50">Name</div>
          <div className="text-navy-900">{profile?.fullName}</div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wide text-navy-800/50">Email</div>
          <div className="text-navy-900">{profile?.email}</div>
        </div>
        <p className="text-sm text-navy-800/65">
          Phone Cloner stores only account credentials, migration metadata, and short-lived encrypted temp files when cloud fallback is used. Pairing tokens expire automatically.
        </p>
      </div>
    </Shell>
  );
}
