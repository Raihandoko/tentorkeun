import Database from "better-sqlite3";
import path from "path";

const dbPath = path.join(process.cwd(), "tentorkeun.db");
const db = new Database(dbPath);

// Migrasi ringan yang aman dijalankan berulang (tidak perlu setup-db ulang).
function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT,
      href TEXT,
      read INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
  `);
  const cols = db.prepare("PRAGMA table_info(payments)").all() as { name: string }[];
  if (cols.length && !cols.some((c) => c.name === "bukti")) {
    db.exec("ALTER TABLE payments ADD COLUMN bukti TEXT");
  }
}
try {
  migrate();
} catch (e) {
  console.error("[db migrate]", e);
}

export { db };
