import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200/80 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-600" />
              <p className="font-display text-sm font-extrabold tracking-tight text-emerald-950">
                Club Wirausaha (CWU) UNUJA · Periode 2025–2026
              </p>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Leadership · Mentoring · Innovation · Networking — Universitas Nurul Jadid
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600">
            <Link href="/" className="hover:text-emerald-900">
              Transparansi Kas
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/setor" className="hover:text-emerald-900">
              Portal Bendahara
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/admin" className="hover:text-emerald-900">
              Panel Admin
            </Link>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 border-t border-slate-100 pt-5 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>Sistem Transparansi &amp; Penyetoran Sisa Kas Berbasis QRIS Midtrans</p>
          <p>Data saldo agregat diperbarui otomatis setelah verifikasi pembayaran SETTLEMENT.</p>
        </div>
      </div>
    </footer>
  );
}
