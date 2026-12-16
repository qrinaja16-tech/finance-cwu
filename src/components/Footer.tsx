export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="font-display text-sm font-bold text-emerald-950">
            Club Wirausaha (CWU) UNUJA · Periode 2025–2026
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Leadership · Mentoring · Innovation · Networking — Universitas Nurul Jadid
          </p>
        </div>
        <div className="text-xs text-slate-500 sm:text-right">
          <p>Sistem Transparansi &amp; Penyetoran Sisa Kas Berbasis QRIS</p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Data saldo diperbarui otomatis setelah verifikasi pembayaran Midtrans.
          </p>
        </div>
      </div>
    </footer>
  );
}
