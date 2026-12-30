import Link from "next/link";

export default function AccessDeniedPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wider text-rose-600">
          403 Forbidden
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Akses Ditolak
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Anda tidak memiliki izin atau akses cabang yang diperlukan untuk membuka halaman ini.
          Jika hak akses Anda baru saja diubah atau dicabut, silakan muat ulang atau hubungi administrator klinik.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
