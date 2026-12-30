export const instant = false;
import { resolveTenantByHost } from "@/lib/tenant/resolver";
import { headers } from "next/headers";
import { Suspense } from "react";
import { ShieldCheck, PawPrint } from "lucide-react";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const hdrs = await headers();
  const tenant = await resolveTenantByHost(hdrs.get("host") || "");
  return (
    <main className="grid min-h-screen grid-cols-1 bg-slate-50 lg:grid-cols-12">
      {/* Brand Panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-slate-900 p-12 text-white lg:col-span-6 lg:flex xl:col-span-7">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 ring-1 ring-teal-400/40">
            <PawPrint className="h-5 w-5 text-teal-300" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-white">KELLS Pet ERP</p>
            <p className="text-xs text-slate-400">oleh RunDev Indonesia</p>
          </div>
        </div>

        <div className="relative max-w-lg space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-teal-200 ring-1 ring-white/15">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Enterprise Multi-Tenant Platform
          </span>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-white">
            Operasional klinik hewan yang aman, rapi, dan terintegrasi.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Akses terenkripsi end-to-end dengan manajemen sesi server-side, isolasi data antar-tenant,
            dan kontrol keamanan standar industri untuk tim klinik Anda.
          </p>
        </div>

        <div className="relative flex items-center justify-between text-xs text-slate-400">
          <span>&copy; 2026 RunDev Indonesia</span>
          <span>Protected by BFF Session Architecture</span>
        </div>
      </section>

      {/* Form Panel */}
      <section className="flex items-center justify-center px-6 py-12 sm:px-10 lg:col-span-6 xl:col-span-5">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
                <PawPrint className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">KELLS Pet ERP</p>
                <p className="text-[11px] text-slate-500">oleh RunDev Indonesia</p>
              </div>
            </div>
            <h2 className="pt-2 text-2xl font-semibold tracking-tight text-slate-900">
              Selamat datang kembali
            </h2>
            <p className="text-sm text-slate-500">
              Masuk dengan akun yang telah didaftarkan oleh administrator klinik Anda.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <Suspense fallback={<div className="h-52 animate-pulse rounded-xl bg-slate-100" />}>
              {tenant ? (
          <div className="mb-4 rounded-xl border border-teal-100 bg-teal-50/70 px-4 py-2.5 text-center">
            <p className="text-xs font-medium uppercase tracking-wide text-teal-700">Workspace Klinik</p>
            <p className="text-sm font-semibold text-slate-900">{tenant.name}</p>
          </div>
        ) : null}
        <LoginForm />
            </Suspense>
          </div>

          <p className="text-center text-xs text-slate-400">
            Pendaftaran mandiri dinonaktifkan. Hubungi tim administrator untuk akses baru.
          </p>
        </div>
      </section>
    </main>
  );
}
