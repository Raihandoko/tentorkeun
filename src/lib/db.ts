import { Pool, types, type PoolClient } from "pg";
import type { Row } from "@/lib/types";

/**
 * Lapisan database PostgreSQL (Supabase) dengan antarmuka mirip better-sqlite3 lama,
 * tetapi semuanya async:
 *
 *   await db.prepare("SELECT * FROM users WHERE email = ?").get(email)   // satu baris atau undefined
 *   await db.prepare("SELECT * FROM tutors WHERE status = ?").all("approved")
 *   const { changes } = await db.prepare("UPDATE ... WHERE id = ?").run(id)
 *   await db.transaction(async (tx) => { await tx.prepare("INSERT ...").run(...); })
 *
 * Placeholder `?` diubah otomatis menjadi $1, $2, ... Konfigurasi lewat env DATABASE_URL.
 */

// COUNT(*) dan SUM() bertipe bigint (OID 20) dan secara bawaan dikembalikan sebagai string.
types.setTypeParser(20, (v) => parseInt(v, 10));

type Param = string | number | boolean | null | undefined;

export interface Statement {
  get(...params: Param[]): Promise<Row | undefined>;
  all(...params: Param[]): Promise<Row[]>;
  run(...params: Param[]): Promise<{ changes: number }>;
}

export interface Tx {
  prepare(sql: string): Statement;
}

/** Ubah `?` menjadi `$1..$n`, mengabaikan tanda tanya di dalam literal string '...'. */
export function toPgSql(sql: string): string {
  let out = "";
  let n = 0;
  let inQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      // '' di dalam literal adalah kutip yang di-escape: tetap di dalam literal.
      if (inQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inQuote = !inQuote;
      out += ch;
    } else if (ch === "?" && !inQuote) {
      out += `$${++n}`;
    } else {
      out += ch;
    }
  }
  return out;
}

type Exec = (text: string, params: Param[]) => Promise<{ rows: Row[]; rowCount: number | null }>;

function statement(exec: Exec, sql: string): Statement {
  const text = toPgSql(sql);
  return {
    get: async (...p) => (await exec(text, p)).rows[0],
    all: async (...p) => (await exec(text, p)).rows,
    run: async (...p) => ({ changes: (await exec(text, p)).rowCount ?? 0 }),
  };
}

const globalForPg = globalThis as unknown as { __tentorkeunPool?: Pool };

function getPool(): Pool {
  if (globalForPg.__tentorkeunPool) return globalForPg.__tentorkeunPool;

  const raw = process.env.DATABASE_URL;
  if (!raw) {
    throw new Error(
      "DATABASE_URL belum diisi. Isi dengan connection string Supabase (lihat konteks.md dan README).",
    );
  }

  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", ""].includes(url.hostname) || url.searchParams.has("host");
  // pg menimpa opsi ssl jika ada sslmode di URL, jadi dibuang dan diatur manual.
  url.searchParams.delete("sslmode");

  const pool = new Pool({
    connectionString: url.toString(),
    max: Number(process.env.DB_POOL_MAX) || 5,
    ssl: local ? undefined : { rejectUnauthorized: false },
  });
  pool.on("error", (e) => console.error("[db pool]", e));
  globalForPg.__tentorkeunPool = pool;
  return pool;
}

const poolExec: Exec = async (text, params) => {
  const r = await getPool().query(text, params);
  return { rows: r.rows as Row[], rowCount: r.rowCount };
};

export const db = {
  prepare(sql: string): Statement {
    return statement(poolExec, sql);
  },

  /** Jalankan satu atau beberapa pernyataan SQL tanpa parameter (mis. DDL). */
  async exec(sql: string): Promise<void> {
    await getPool().query(sql);
  },

  /** Semua pernyataan lewat `tx` berjalan dalam satu transaksi; error berarti ROLLBACK. */
  async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const client: PoolClient = await getPool().connect();
    const exec: Exec = async (text, params) => {
      const r = await client.query(text, params);
      return { rows: r.rows as Row[], rowCount: r.rowCount };
    };
    try {
      await client.query("BEGIN");
      const result = await fn({ prepare: (sql) => statement(exec, sql) });
      await client.query("COMMIT");
      return result;
    } catch (e) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* koneksi sudah putus; abaikan */
      }
      throw e;
    } finally {
      client.release();
    }
  },
};
