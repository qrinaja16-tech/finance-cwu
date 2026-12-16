'use client';

import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, Lock } from 'lucide-react';
import { INPUT_LIMITS, findDangerousPayloadReason } from '@/lib/input-guard';
import type { AuthRole } from '@/lib/types';

interface PinGateProps {
  role: AuthRole;
  title: string;
  subtitle: string;
  onSuccess: () => void;
}

export function PinGate({ role, title, subtitle, onSuccess }: PinGateProps) {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedPin = pin.trim();
    if (!trimmedPin) {
      setError('PIN atau password wajib diisi.');
      return;
    }
    if (trimmedPin.length > INPUT_LIMITS.PIN) {
      setError(`PIN/Password maksimal ${INPUT_LIMITS.PIN} karakter.`);
      return;
    }
    const danger = findDangerousPayloadReason(trimmedPin);
    if (danger) {
      setError(`Input ditolak: ${danger}`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, pin: pin.trim() }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'PIN salah. Silakan coba lagi.');
        return;
      }

      setPin('');
      onSuccess();
    } catch {
      setError('Terjadi gangguan koneksi saat memverifikasi PIN.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-20">
      <div className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-soft sm:p-8">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-900 to-emerald-700 text-amber-300 shadow-sm">
          <Lock className="h-7 w-7" />
        </div>

        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            <KeyRound className="h-3.5 w-3.5" />
            Akses Terproteksi
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold text-emerald-950">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="access-pin"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              PIN / Password Akses
            </label>
            <div className="relative">
              <input
                id="access-pin"
                type={showPin ? 'text' : 'password'}
                maxLength={INPUT_LIMITS.PIN}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN..."
                autoComplete="current-password"
                autoFocus
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pr-12 text-base font-medium text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
                aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
              >
                {showPin ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 active:bg-emerald-950 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Memverifikasi...
              </>
            ) : (
              'Buka Halaman'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
