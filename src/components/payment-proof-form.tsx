"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Alert, buttonClass, Input } from "@/components/ui";

export function PaymentProofForm({ paymentId, info }: { paymentId: string; info?: string }) {
  const router = useRouter();
  const [bukti, setBukti] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`/api/payments/${paymentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit", bukti }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal mengirim bukti");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 max-w-md space-y-2">
      <p className="text-xs text-muted">{info ?? "Setelah transfer, isi nama pengirim atau nomor referensi agar admin bisa mengonfirmasi."}</p>
      <div className="flex gap-2">
        <div className="flex-1">
          <Input value={bukti} onChange={(e) => setBukti(e.target.value)} placeholder="Nama pengirim / no. referensi" maxLength={300} required aria-label="Bukti transfer" />
        </div>
        <button type="submit" disabled={loading} className={buttonClass("secondary")}>
          {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
          Kirim
        </button>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
    </form>
  );
}
