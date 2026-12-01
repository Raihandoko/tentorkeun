"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function MarkNotificationsRead({ hasUnread }: { hasUnread: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!hasUnread) return;
    fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read_all" }),
    })
      .then(() => router.refresh())
      .catch(() => {});
  }, [hasUnread, router]);
  return null;
}
