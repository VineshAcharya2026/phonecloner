"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { CheckCircle2 } from "lucide-react";

export default function CompletePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Shell>
      <div className="pc-card p-10 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-electric-soft text-electric">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="mt-6 font-display text-3xl font-bold text-navy-900">Migration completed</h1>
        <p className="mx-auto mt-3 max-w-xl text-navy-800/70">
          Selected data for session {id.slice(0, 8)}… finished transferring. Temporary cloud fallback files expire automatically; you can delete session data anytime from history.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/history" className="pc-btn">View history</Link>
          <Link href="/connect" className="pc-btn-ghost">Start another migration</Link>
        </div>
      </div>
    </Shell>
  );
}
