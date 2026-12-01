"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Alert, buttonClass } from "@/components/ui";

export function PaymentActions({ paymentId, mode = "pending" }: { paymentId: string; mode?: "pending" | "refund" }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"confirm" | "reject" | "refund" | null>(null);
  const [error, setError] = useState("");

  async function run(action: "confirm" | "reject" | "refund") {
    const msg = action === "confirm" ? "Tandai pembayaran ini sudah diterima?" : action === "refund" ? "Tandai refund sudah dikirim ke siswa?" : "Tolak pembayaran ini?";
    if (!window.confirm(msg)) return;
    setError("");
    setBusy(action);
    try {
      const res = await fetch(`/api/payments/${paymentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal memperbarui pembayaran");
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
        {mode === "refund" ? (
          <button type="button" disabled={busy !== null} onClick={() => run("refund")} className={buttonClass("primary")}>
            {busy === "refund" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
            Tandai sudah refund
          </button>
        ) : (<>
        <button type="button" disabled={busy !== null} onClick={() => run("confirm")} className={buttonClass("primary")}>
          {busy === "confirm" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
          Konfirmasi bayar
        </button>
        <button type="button" disabled={busy !== null} onClick={() => run("reject")} className={buttonClass("secondary")}>
          {busy === "reject" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
          Tolak
        </button>
        </>)}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
