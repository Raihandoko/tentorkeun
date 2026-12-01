import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

// Next.js 16 memakai "proxy.ts" (pengganti middleware.ts).

// Halaman yang wajib login.
const PROTECTED_PAGES = ["/lapor", "/rencana", "/verifikasi"];

// API: SEMUA /api wajib login, kecuali yang di bawah ini.
const PUBLIC_ALWAYS = ["/api/auth"]; // login & registrasi
const PUBLIC_GET = ["/api/tutors"]; // katalog tentor (baca saja)
// Fitur AI yang memang dipakai pengunjung tanpa akun; dibatasi laju per IP agar kuota LLM aman.
const PUBLIC_RATE_LIMITED = ["/api/match", "/api/simplify"];
const RATE_LIMIT = { max: 20, windowMs: 10 * 60_000 };

const hits = new Map<string, { n: number; reset: number }>();
function limited(key: string): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + RATE_LIMIT.windowMs });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    return false;
  }
  h.n += 1;
  return h.n > RATE_LIMIT.max;
}

const under = (path: string, prefixes: string[]) =>
  prefixes.some((p) => path === p || path.startsWith(p + "/"));

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const loggedIn = !!req.auth?.user;

  if (pathname.startsWith("/api")) {
    if (under(pathname, PUBLIC_ALWAYS)) return NextResponse.next();
    if (req.method === "GET" && under(pathname, PUBLIC_GET)) return NextResponse.next();
    if (loggedIn) return NextResponse.next();
    if (under(pathname, PUBLIC_RATE_LIMITED)) {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
      if (limited(`${pathname}:${ip}`)) {
        return NextResponse.json({ error: "Terlalu banyak permintaan. Coba lagi beberapa menit lagi." }, { status: 429 });
      }
      return NextResponse.next();
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!loggedIn && under(pathname, PROTECTED_PAGES)) {
    const url = new URL("/auth/login", req.nextUrl.origin);
    url.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
