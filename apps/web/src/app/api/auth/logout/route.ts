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

  if (sessionId) {
    await fetch(`${API_BASE_URL}/v1/auth/logout`, {
      method: "POST",
      headers: { "x-kells-session-id": sessionId },
      cache: "no-store",
    }).catch(() => undefined);
  }

  const res = NextResponse.json({ loggedOut: true }, { status: 200, headers: noStoreHeaders() });
  clearSessionCookie(res);
  return res;
}
