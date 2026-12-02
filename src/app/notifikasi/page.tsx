import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { Container } from "@/components/ui";
import { MarkNotificationsRead } from "@/components/mark-notifications-read";

export const metadata: Metadata = { title: "Notifikasi" };
export const dynamic = "force-dynamic";

type N = { id: string; title: string; body: string | null; href: string | null; read: number; created_at: string };

export default async function NotificationsPage() {
  const session = await auth();
  if (!session) redirect("/auth/login?callbackUrl=/notifikasi");

  const items = await db
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50")
    .all(session.user.id) as N[];

  return (
    <section className="py-12">
      <Container>
        <h1 className="font-display text-3xl font-semibold text-ink mb-8">Notifikasi</h1>
        <MarkNotificationsRead hasUnread={items.some((i) => !i.read)} />
        {items.length === 0 ? (
          <p className="text-muted">Belum ada notifikasi.</p>
        ) : (
          <ul className="max-w-2xl space-y-3">
            {items.map((n) => {
              const inner = (
                <div className={`rounded-xl border p-4 ${n.read ? "border-line bg-card" : "border-accent bg-card"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-ink">{n.title}</p>
                    <time className="shrink-0 text-xs text-muted" dateTime={n.created_at}>
                      {new Date(n.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </div>
                  {n.body ? <p className="mt-1 text-sm text-muted">{n.body}</p> : null}
                </div>
              );
              return <li key={n.id}>{n.href ? <Link href={n.href}>{inner}</Link> : inner}</li>;
            })}
          </ul>
        )}
      </Container>
    </section>
  );
}
