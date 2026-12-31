import { DashboardBranchBar } from "@/components/dashboard-branch-bar";
import { resolveTenantByHost } from "@/lib/tenant/resolver";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ShieldCheck, CheckCircle2, PawPrint } from "lucide-react";
import { API_BASE_URL, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { LogoutButton } from "./logout-button";

export const instant = false;

interface AuthMeResponse {
  userId: string;
  email: string;
  sessionExpiresAt: string;
}

export default async function DashboardPage() {
  const hdrs = await headers();
  const tenant = await resolveTenantByHost(hdrs.get("host") || "");
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionId) {
    redirect("/login?next=/dashboard");
  }

  let user: AuthMeResponse | null = null;
  try {
    const res = await fetch(`${API_BASE_URL}/v1/auth/me`, {
      method: "GET",
      headers: { "x-kells-session-id": sessionId },
      cache: "no-store",
    });
    if (res.ok) {
      user = (await res.json()) as AuthMeResponse;
    }
  } catch {
    user = null;
  }

  if (!user) {
    redirect("/login?next=/dashboard");
  }

  return (
    <main className="min-h-screen bg-slate-50">
        <div className="mb-4"><DashboardBranchBar branches={[]} /></div>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
              <PawPrint className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">KELLS Pet ERP</p>
              <p className="text-[11px] text-slate-500">oleh RunDev Indonesia</p>
            </div>
          </div>
          <LogoutButton />
        </div>
        {tenant ? (
          <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
            {tenant.name}
          </span>
        ) : null}
      </header>

      <div className="mx-auto max-w-5xl px-6 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-teal-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Autentikasi berhasil (K05.08)</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
            Sesi aktif &amp; terverifikasi
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Halaman placeholder ini memastikan sesi BFF Anda terverifikasi oleh NestJS Core API.
            Akses data tenant &amp; dashboard bisnis akan dibuka pada tahap otorisasi berikutnya.
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-slate-100 bg-slate-50 p-5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Email</dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">User ID (Supabase)</dt>
              <dd className="mt-1 font-mono text-xs text-slate-700">{user.userId}</dd>
            </div>
          </dl>

          <div className="mt-5 flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
            <span>Token disimpan terenkripsi AES-256-GCM di server dan tidak pernah dikirim ke browser.</span>
          </div>
        </div>
      </div>
    </main>
  );
}
