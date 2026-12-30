import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE = "kells_sid";
const BASE_DOMAIN = (process.env.TENANT_BASE_DOMAIN || "localhost").trim().toLowerCase();
const RESERVED_SUBDOMAINS = new Set([
  "www",
  "api",
  "admin",
  "app",
  "auth",
  "static",
  "cdn",
  "mail",
  "staging",
  "dev",
]);
const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawHost = (request.headers.get("host") || "").trim().toLowerCase();
  const host = rawHost.replace(/:\d+$/, "").replace(/\.$/, "");

  const isBaseHost = host === BASE_DOMAIN || host === "127.0.0.1";
  if (!isBaseHost && host) {
    const suffix = `.${BASE_DOMAIN}`;
    if (!host.endsWith(suffix)) {
      return NextResponse.rewrite(new URL("/tenant-not-found", request.url), { status: 404 });
    }
    const slug = host.slice(0, -suffix.length);
    if (!slug || slug.includes(".") || !SUBDOMAIN_RE.test(slug) || RESERVED_SUBDOMAINS.has(slug)) {
      return NextResponse.rewrite(new URL("/tenant-not-found", request.url), { status: 404 });
    }
  }

  if (pathname.startsWith("/dashboard")) {
    const sid = request.cookies.get(SESSION_COOKIE)?.value;
    if (!sid) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname + search);
      return NextResponse.redirect(loginUrl);
    }
  }

  const response = NextResponse.next();
  if (pathname.startsWith("/dashboard") || pathname.startsWith("/api/")) {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
