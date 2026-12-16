'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { QrCode, ShieldCheck, Wallet } from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Transparansi Kas', shortLabel: 'Kas Publik', icon: Wallet },
  { href: '/setor', label: 'Setor Bendahara', shortLabel: 'Setor QRIS', icon: QrCode },
  { href: '/admin', label: 'Admin Pengurus', shortLabel: 'Admin', icon: ShieldCheck },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-emerald-900/10 bg-white/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5 sm:px-6 sm:py-3">
          <Link href="/" className="group flex items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-700 text-amber-300 shadow-sm ring-1 ring-emerald-950/20 sm:h-10 sm:w-10">
              <svg
                viewBox="0 0 32 32"
                className="h-5 w-5 sm:h-6 sm:w-6"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M16 3L27 8.5V16.5C27 22.8 22.2 27.6 16 29C9.8 27.6 5 22.8 5 16.5V8.5L16 3Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M11.5 14.5C11.5 12.6 13 11 15 11H18.5M11.5 14.5C11.5 16.4 13 18 15 18H17C18.7 18 20 19.3 20 21C20 21 19 22 16 22H12"
                  stroke="#FDE68A"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-extrabold tracking-tight text-emerald-950 sm:text-lg">
                  CWU UNUJA
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Kas 2025–2026
                </span>
              </div>
              <p className="text-[11px] text-slate-500 sm:text-xs">
                Club Wirausaha · Universitas Nurul Jadid
              </p>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden items-center gap-1.5 md:flex" aria-label="Navigasi Utama">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-emerald-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (1-Tap Instant Switch) */}
      <nav
        className="pb-safe fixed inset-x-0 bottom-0 z-50 border-t border-emerald-900/10 bg-white/95 shadow-[0_-4px_20px_-4px_rgba(6,78,59,0.08)] md:hidden"
        aria-label="Navigasi Mobile"
      >
        <div className="grid grid-cols-3">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-bold transition-colors ${
                  active ? 'text-emerald-900' : 'text-slate-500 active:bg-slate-100'
                }`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-emerald-100 text-emerald-900' : 'text-slate-500'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
