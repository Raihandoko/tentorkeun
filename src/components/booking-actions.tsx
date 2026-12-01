"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Alert, buttonClass } from "@/components/ui";

type Props = {
  bookingId: string;
  /** Aksi yang ditampilkan: tentor bisa terima/tolak, siswa hanya batalkan. */
  actions: ("confirm" | "cancel")[];
  cancelLabel?: string;
};

export function BookingActions({ bookingId, actions, cancelLabel = "Tolak" }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<"confirm" | "cancel" | null>(null);
  const [error, setError] = useState("");

  async function run(action: "confirm" | "cancel") {
    if (action === "cancel" && !window.confirm("Yakin ingin membatalkan booking ini?")) return;
    setError("");
    setBusy(action);
    try {
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal memperbarui booking");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        {actions.includes("confirm") && (
          <button type="button" disabled={busy !== null} onClick={() => run("confirm")} className={buttonClass("primary")}>
            {busy === "confirm" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
            Terima
          </button>
        )}
        {actions.includes("cancel") && (
          <button type="button" disabled={busy !== null} onClick={() => run("cancel")} className={buttonClass("secondary")}>
            {busy === "cancel" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
            {cancelLabel}
          </button>
        )}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
