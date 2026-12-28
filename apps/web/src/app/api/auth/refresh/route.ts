import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  API_BASE_URL,
  clearSessionCookie,
  isTrustedOrigin,
  noStoreHeaders,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";

export async function POST(req: Request) {
  if (!isTrustedOrigin(req)) {
    return NextResponse.json(
      { message: "Permintaan ditolak (Origin tidak dipercaya)." },
      { status: 403, headers: noStoreHeaders() },
    );
  }

  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionId) {
    return NextResponse.json({ message: "Sesi tidak ditemukan." }, { status: 401, headers: noStoreHeaders() });
  }

  const apiRes = await fetch(`${API_BASE_URL}/v1/auth/refresh`, {
    method: "POST",
    headers: { "x-kells-session-id": sessionId },
    cache: "no-store",
  });

  if (!apiRes.ok) {
    const res = NextResponse.json(
      { message: "Sesi telah berakhir. Silakan login kembali." },
      { status: apiRes.status, headers: noStoreHeaders() },
    );
    clearSessionCookie(res);
    return res;
  }

  const data = await apiRes.json();
  return NextResponse.json(data, { status: 200, headers: noStoreHeaders() });
}
