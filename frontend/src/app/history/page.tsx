"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

export default function HistoryPage() {
  const [sessions, setSessions] = useState<Array<{
    id: string;
    status: string;
    createdAt: string;
    selectedCategories: string[];
  }>>([]);

  useEffect(() => {
    api<{ sessions: typeof sessions }>("/migrations").then((r) => setSessions(r.sessions));
  }, []);

  return (
    <Shell>
      <h1 className="font-display text-3xl font-bold text-navy-900">Transfer history</h1>
      <div className="mt-6 space-y-3">
        {sessions.map((s) => (
          <Link key={s.id} href={`/connect/${s.id}/pair`} className="pc-card block p-5 hover:ring-2 hover:ring-electric">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-navy-900">{s.id.slice(0, 8)}…</div>
                <div className="text-xs text-navy-800/50">{new Date(s.createdAt).toLocaleString()}</div>
                <div className="mt-1 text-sm text-navy-800/65">{(s.selectedCategories ?? []).join(", ") || "No categories yet"}</div>
              </div>
              <span className="text-sm text-electric">{s.status}</span>
            </div>
          </Link>
        ))}
        {!sessions.length ? <p className="text-navy-800/50">No migrations yet.</p> : null}
      </div>
    </Shell>
  );
}
