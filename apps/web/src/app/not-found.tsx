import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-teal-600">404</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">
          Workspace tidak ditemukan
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Subdomain klinik yang Anda akses tidak terdaftar, tidak aktif, atau dicadangkan oleh sistem.
        </p>
        <div className="mt-6">
          <Link
            href="http://localhost:3000"
            className="inline-flex items-center justify-center rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
          >
            Kembali ke halaman utama
          </Link>
        </div>
      </div>
    </main>
  );
}
