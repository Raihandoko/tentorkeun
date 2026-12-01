"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Alert, buttonClass, Field, Input, Textarea } from "@/components/ui";

export type ProfileValues = {
  gelar: string; gender: string; kota: string; bio: string;
  mapel: string[]; jenjang: string[]; hargaPerSesi: number; hargaMin: number; hargaMax: number;
  sesiTersedia: string[]; pengalamanTahun: number; sertifikasiABK: boolean; kondisiKhusus: string[];
  jadwal: string[]; keahlian: string[]; cvUrl: string; portofolioUrl: string;
};

const JENJANG = ["TK", "SD", "SMP", "SMA", "Mahasiswa", "Umum"];
const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

const csv = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-ink">{label}</p>
      {children}
    </div>
  );
}

function Checks({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      {options.map((o) => (
        <label key={o} className="inline-flex items-center gap-1.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={value.includes(o)}
            onChange={(e) => onChange(e.target.checked ? [...value, o] : value.filter((x) => x !== o))}
          />
          {o}
        </label>
      ))}
    </div>
  );
}

export function TutorProfileForm({ initial }: { initial: ProfileValues }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [mapelTxt, setMapelTxt] = useState(initial.mapel.join(", "));
  const [keahlianTxt, setKeahlianTxt] = useState(initial.keahlian.join(", "));
  const [kondisiTxt, setKondisiTxt] = useState(initial.kondisiKhusus.join(", "));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);
  const set = <K extends keyof ProfileValues>(k: K, val: ProfileValues[K]) => setV((p) => ({ ...p, [k]: val }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setOk(false); setLoading(true);
    try {
      const res = await fetch("/api/tutor/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...v, mapel: csv(mapelTxt), keahlian: csv(keahlianTxt), kondisiKhusus: csv(kondisiTxt) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal menyimpan profil");
      setOk(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-xl border border-line bg-card p-6">
      <Field label="Gelar / latar pendidikan">
        <Input value={v.gelar} onChange={(e) => set("gelar", e.target.value)} placeholder="mis. S.Pd. Matematika, UPI" required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kota"><Input value={v.kota} onChange={(e) => set("kota", e.target.value)} required /></Field>
        <Field label="Jenis kelamin">
          <select className="w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink" value={v.gender} onChange={(e) => set("gender", e.target.value)}>
            <option value="P">Perempuan</option>
            <option value="L">Laki-laki</option>
          </select>
        </Field>
      </div>
      <Field label="Bio"><Textarea rows={4} value={v.bio} onChange={(e) => set("bio", e.target.value)} /></Field>
      <Field label="Mata pelajaran (pisahkan dengan koma)">
        <Input value={mapelTxt} onChange={(e) => setMapelTxt(e.target.value)} placeholder="Matematika, Fisika" required />
      </Field>
      <Group label="Jenjang"><Checks options={JENJANG} value={v.jenjang} onChange={(x) => set("jenjang", x)} /></Group>
      <Group label="Jenis sesi"><Checks options={["online", "offline"]} value={v.sesiTersedia} onChange={(x) => set("sesiTersedia", x)} /></Group>
      <Group label="Hari tersedia"><Checks options={HARI} value={v.jadwal} onChange={(x) => set("jadwal", x)} /></Group>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Tarif per 60 menit (Rp)"><Input type="number" min={10000} step={5000} value={v.hargaPerSesi || ""} onChange={(e) => set("hargaPerSesi", Number(e.target.value))} required /></Field>
        <Field label="Tarif minimum (Rp)"><Input type="number" min={0} step={5000} value={v.hargaMin || ""} onChange={(e) => set("hargaMin", Number(e.target.value))} /></Field>
        <Field label="Tarif maksimum (Rp)"><Input type="number" min={0} step={5000} value={v.hargaMax || ""} onChange={(e) => set("hargaMax", Number(e.target.value))} /></Field>
      </div>
      <Field label="Pengalaman mengajar (tahun)">
        <Input type="number" min={0} max={60} value={v.pengalamanTahun} onChange={(e) => set("pengalamanTahun", Number(e.target.value))} />
      </Field>
      <Field label="Keahlian / cara mengajar (pisahkan dengan koma)">
        <Input value={keahlianTxt} onChange={(e) => setKeahlianTxt(e.target.value)} />
      </Field>
      <label className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
        <input type="checkbox" checked={v.sertifikasiABK} onChange={(e) => set("sertifikasiABK", e.target.checked)} />
        Memiliki sertifikasi pendamping ABK
      </label>
      {v.sertifikasiABK && (
        <Field label="Kondisi khusus yang didampingi (koma)">
          <Input value={kondisiTxt} onChange={(e) => setKondisiTxt(e.target.value)} placeholder="ADHD, disleksia, autisme" />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tautan CV"><Input type="url" value={v.cvUrl} onChange={(e) => set("cvUrl", e.target.value)} placeholder="https://" /></Field>
        <Field label="Tautan portofolio"><Input type="url" value={v.portofolioUrl} onChange={(e) => set("portofolioUrl", e.target.value)} placeholder="https://" /></Field>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {ok && <Alert tone="info">Profil tersimpan.</Alert>}
      <button type="submit" disabled={loading} className={buttonClass("primary")}>
        {loading ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Menyimpan…</> : "Simpan profil"}
      </button>
    </form>
  );
}
