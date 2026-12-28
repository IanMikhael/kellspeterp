import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  API_BASE_URL,
  clearSessionCookie,
  noStoreHeaders,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";

export async function GET() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionId) {
    return NextResponse.json({ message: "Belum login." }, { status: 401, headers: noStoreHeaders() });
  }

  const apiRes = await fetch(`${API_BASE_URL}/v1/auth/me`, {
    method: "GET",
    headers: { "x-kells-session-id": sessionId },
    cache: "no-store",
  });

  if (!apiRes.ok) {
    const res = NextResponse.json(
      { message: "Sesi tidak valid atau telah dicabut." },
      { status: apiRes.status, headers: noStoreHeaders() },
    );
    clearSessionCookie(res);
    return res;
  }

  const user = await apiRes.json();
  return NextResponse.json({ user }, { status: 200, headers: noStoreHeaders() });
}
