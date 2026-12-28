import { NextResponse } from "next/server";
import { API_BASE_URL, isTrustedOrigin, noStoreHeaders, setSessionCookie } from "@/lib/auth/session";

export async function POST(req: Request) {
  if (!isTrustedOrigin(req)) {
    return NextResponse.json(
      { message: "Permintaan ditolak (Origin tidak dipercaya)." },
      { status: 403, headers: noStoreHeaders() },
    );
  }

  let body: { username?: string; password?: string };
  try {
    body = (await req.json()) as { username?: string; password?: string };
  } catch {
    return NextResponse.json(
      { message: "Payload JSON tidak valid." },
      { status: 400, headers: noStoreHeaders() },
    );
  }

  const apiRes = await fetch(`${API_BASE_URL}/v1/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": req.headers.get("user-agent") || "kells-bff",
    },
    body: JSON.stringify({ username: body.username, password: body.password }),
    cache: "no-store",
  });

  const data = (await apiRes.json().catch(() => ({}))) as {
    sessionId?: string;
    user?: { userId: string; email: string; sessionExpiresAt: string };
    message?: string | string[];
  };

  if (!apiRes.ok || !data.sessionId || !data.user) {
    const msg = Array.isArray(data.message) ? data.message[0] : data.message;
    return NextResponse.json(
      { message: msg || "Username atau password salah." },
      { status: apiRes.status || 401, headers: noStoreHeaders() },
    );
  }

  const res = NextResponse.json(
    { user: data.user },
    { status: 200, headers: noStoreHeaders() },
  );
  setSessionCookie(res, data.sessionId, data.user.sessionExpiresAt);
  return res;
}
