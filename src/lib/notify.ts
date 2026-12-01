import { db } from "@/lib/db";

export function notify(userId: string | null | undefined, title: string, body = "", href = "") {
  if (!userId) return;
  try {
    db.prepare(
      "INSERT INTO notifications (id, user_id, title, body, href, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
    ).run(`n${Date.now()}${Math.random().toString(36).slice(2, 7)}`, userId, title, body, href, new Date().toISOString());
  } catch (e) {
    console.error("[notify]", e);
  }
}

export function notifyAdmins(title: string, body = "", href = "") {
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all() as { id: string }[];
  admins.forEach((a) => notify(a.id, title, body, href));
}

export function tutorUserId(tutorId: string): string | undefined {
  const r = db.prepare("SELECT user_id FROM tutors WHERE id = ?").get(tutorId) as { user_id: string } | undefined;
  return r?.user_id;
}

export function unreadCount(userId: string): number {
  try {
    const r = db.prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read = 0").get(userId) as { c: number };
    return r.c;
  } catch {
    return 0;
  }
}
