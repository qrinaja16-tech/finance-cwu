'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { PinGate } from '@/components/PinGate';
import { TREASURER_PRESETS, formatDateTimeWIB, formatRupiah } from '@/lib/constants';
import { INPUT_LIMITS, isSafeMidtransQrUrl, validateSafeText } from '@/lib/input-guard';
import type { TransactionStatus } from '@/lib/types';

interface ActiveQrisPayment {
  order_id: string;
  treasurer_name: string;
  amount: number;
  status: TransactionStatus;
  qr_url: string;
  expiry_time: string;
  created_at: string;
  settled_at?: string | null;
}

interface SetorClientProps {
  initialAuthenticated: boolean;
}

export function SetorClient({ initialAuthenticated }: SetorClientProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);

  // Form state
  const [treasurerName, setTreasurerName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Active QRIS payment state
  const [payment, setPayment] = useState<ActiveQrisPayment | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [copiedOrderId, setCopiedOrderId] = useState(false);

  const qrisCardRef = useRef<HTMLDivElement | null>(null);

  // Countdown timer untuk QRIS
  useEffect(() => {
    if (!payment || payment.status !== 'PENDING') {
      setRemainingSeconds(0);
      return;
    }

    const updateCountdown = () => {
      const target = new Date(payment.expiry_time).getTime();
      const diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
      setRemainingSeconds(diff);
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [payment]);

  const checkPaymentStatus = useCallback(
    async (silent = false) => {
      if (!payment) return;
      if (!silent) {
        setCheckingStatus(true);
        setStatusMessage(null);
      }

      try {
        const res = await fetch(
          `/api/payment/status?order_id=${encodeURIComponent(payment.order_id)}`,
          { cache: 'no-store' }
        );
        const data = await res.json();

        if (!res.ok) {
          if (!silent) {
            setStatusMessage(data.error || 'Gagal memeriksa status pembayaran.');
          }
          return;
        }

        const tx = data.transaction;
        if (tx) {
          setPayment((prev) =>
            prev
              ? {
                  ...prev,
                  status: tx.status,
                  settled_at: tx.settled_at,
                }
              : null
          );

          if (!silent) {
            if (tx.status === 'SETTLEMENT') {
              setStatusMessage('Pembayaran berhasil dikonfirmasi (SETTLEMENT)!');
            } else if (tx.status === 'EXPIRED') {
              setStatusMessage('QRIS telah kedaluwarsa. Silakan buat QRIS baru.');
            } else {
              setStatusMessage('Status masih PENDING. Menunggu pembayaran diselesaikan.');
            }
          }
        }
      } catch {
        if (!silent) {
          setStatusMessage('Gagal terhubung ke server saat mengecek status.');
        }
      } finally {
        if (!silent) {
          setCheckingStatus(false);
        }
      }
    },
    [payment]
  );

  // Auto-poll status setiap 10 detik saat PENDING
  useEffect(() => {
    if (!payment || payment.status !== 'PENDING') return;
    const interval = setInterval(() => {
      checkPaymentStatus(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [payment, checkPaymentStatus]);

  async function handleLogout() {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'treasurer' }),
    });
    setAuthenticated(false);
    setPayment(null);
  }

  function applyPreset(name: string, amount: number) {
    setTreasurerName(name);
    setAmountInput(String(amount));
    setFormError(null);
  }

  async function handleCreateQris(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    const nameCheck = validateSafeText(treasurerName, {
      label: 'Nama bendahara',
      min: 2,
      max: INPUT_LIMITS.TREASURER_NAME,
      nameOnly: true,
    });
    if (!nameCheck.ok) {
      setFormError(nameCheck.error);
      return;
    }

    const numericAmount = Number(amountInput.replace(/[^\d]/g, ''));
    if (
      !Number.isFinite(numericAmount) ||
      numericAmount < INPUT_LIMITS.MIN_AMOUNT ||
      numericAmount > INPUT_LIMITS.MAX_AMOUNT
    ) {
      setFormError(
        `Nominal penyetoran harus antara Rp 1.000 hingga Rp ${INPUT_LIMITS.MAX_AMOUNT.toLocaleString('id-ID')}.`
      );
      return;
    }

    setCreating(true);
    try {
      const res = await fetch('/api/payment/charge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          treasurer_name: nameCheck.value,
          amount: numericAmount,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 401) {
          setAuthenticated(false);
        }
        setFormError(data.error || 'Gagal membuat QRIS pembayaran.');
        return;
      }

      setPayment({
        order_id: data.order_id,
        treasurer_name: data.treasurer_name,
        amount: Number(data.amount),
        status: data.status,
        qr_url: data.qr_url,
        expiry_time: data.expiry_time,
        created_at: data.created_at,
      });

      setTimeout(() => {
        qrisCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch {
      setFormError('Terjadi gangguan jaringan saat membuat QRIS.');
    } finally {
      setCreating(false);
    }
  }

  function formatCountdown(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  async function handleCopyOrderId() {
    if (!payment) return;
    await navigator.clipboard.writeText(payment.order_id);
    setCopiedOrderId(true);
    setTimeout(() => setCopiedOrderId(false), 2000);
  }

  if (!authenticated) {
    return (
      <PinGate
        role="treasurer"
        title="Portal Penyetoran Bendahara"
        subtitle="Masukkan PIN Bendahara CWU UNUJA untuk membuat kode QRIS penyetoran sisa kas."
        onSuccess={() => setAuthenticated(true)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      {/* Header Bar */}
      <div
        className="flex flex-col gap-4 rounded-3xl p-5 text-white shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-7"
        style={{
          backgroundImage:
            'radial-gradient(circle at 85% 15%, rgba(251, 191, 36, 0.14), transparent 45%), linear-gradient(135deg, #022c22 0%, #064e3b 55%, #042f2e 100%)',
        }}
      >
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-[11px] font-semibold text-amber-300 sm:text-xs">
            <QrCode className="h-3.5 w-3.5" />
            Midtrans Core API · QRIS Resmi
          </span>
          <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Penyetoran Sisa Kas Bendahara
          </h1>
          <p className="mt-1 text-xs text-emerald-100/80 sm:text-sm">
            Pilih preset nominal bendahara atau masukkan nominal custom untuk menerbitkan QRIS
            pembayaran instan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 self-start rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:self-auto"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Kunci Halaman</span>
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:mt-8 lg:grid-cols-12 lg:gap-7">
        {/* Form Penyetoran */}
        <div className="min-w-0 lg:col-span-6">
          <div className="min-w-0 rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-7">
            <h2 className="font-display text-base font-bold text-emerald-950 sm:text-lg">
              1. Pilih Preset atau Input Nominal
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Ketuk kartu preset di bawah untuk mengisi otomatis nama &amp; nominal setoran.
            </p>

            {/* Quick Presets */}
            <div className="mt-4 grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
              {TREASURER_PRESETS.map((preset) => {
                const isSelected =
                  treasurerName === preset.treasurerName &&
                  Number(amountInput) === preset.amount;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset.treasurerName, preset.amount)}
                    className={`min-h-[84px] rounded-2xl border p-3.5 text-left transition-colors sm:p-4 ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-700/20'
                        : 'border-slate-200 bg-slate-50/70 hover:border-emerald-300 hover:bg-emerald-50/40 active:bg-emerald-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-emerald-950">
                        {preset.label}
                      </span>
                      <Sparkles className="h-4 w-4 text-amber-500" />
                    </div>
                    <p className="mt-1 font-display text-base font-extrabold text-emerald-800 tabular-nums sm:text-lg">
                      {formatRupiah(preset.amount)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{preset.note}</p>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setTreasurerName('');
                setAmountInput('');
              }}
              className="mt-3 inline-flex min-h-[36px] items-center text-xs font-semibold text-emerald-700 hover:text-emerald-900"
            >
              + Gunakan Nominal Custom Lainnya
            </button>

            <form
              onSubmit={handleCreateQris}
              className="mt-4 space-y-4 border-t border-slate-100 pt-5"
            >
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="treasurer_name"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Nama Bendahara / Penyetor
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {treasurerName.length}/{INPUT_LIMITS.TREASURER_NAME}
                  </span>
                </div>
                <input
                  id="treasurer_name"
                  type="text"
                  required
                  maxLength={INPUT_LIMITS.TREASURER_NAME}
                  value={treasurerName}
                  onChange={(e) => setTreasurerName(e.target.value)}
                  placeholder="Contoh: Hikmah / Rica"
                  className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base font-medium text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="amount"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Nominal Penyetoran (IDR)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    id="amount"
                    type="number"
                    inputMode="numeric"
                    min={INPUT_LIMITS.MIN_AMOUNT}
                    max={INPUT_LIMITS.MAX_AMOUNT}
                    step={500}
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="700000"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-base font-bold text-slate-900 tabular-nums outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                  />
                </div>
                {Number(amountInput) >= 1000 && (
                  <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums">
                    Terbaca: {formatRupiah(Number(amountInput))}
                  </p>
                )}
              </div>

              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={creating}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 active:bg-emerald-950 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menerbitkan QRIS...</span>
                  </>
                ) : (
                  <>
                    <QrCode className="h-4 w-4" />
                    <span>Buat QRIS &amp; Bayar</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Display QRIS */}
        <div ref={qrisCardRef} className="min-w-0 scroll-mt-20 lg:col-span-6">
          <div className="min-w-0 rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-7">
            <h2 className="font-display text-base font-bold text-emerald-950 sm:text-lg">
              2. Scan QRIS &amp; Verifikasi
            </h2>

            {!payment ? (
              <div className="mt-5 flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center sm:min-h-[340px]">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
                  <Wallet className="h-7 w-7" />
                </div>
                <p className="mt-4 font-display text-base font-bold text-slate-800">
                  Belum Ada Tagihan QRIS Aktif
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                  Pilih nominal lalu tekan &ldquo;Buat QRIS &amp; Bayar&rdquo; untuk menampilkan
                  kode QRIS Midtrans secara langsung.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {/* Status Banner */}
                {payment.status === 'SETTLEMENT' ? (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                      <div>
                        <p className="font-display text-sm font-bold">
                          Setoran Berhasil Diterima (SETTLEMENT)
                        </p>
                        <p className="text-xs text-emerald-800">
                          Dana telah masuk ke saldo kas publik CWU UNUJA.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : payment.status === 'EXPIRED' ? (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
                    <div className="flex items-center gap-2.5">
                      <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
                      <div>
                        <p className="font-display text-sm font-bold">Kode QRIS Kedaluwarsa</p>
                        <p className="text-xs text-rose-700">
                          Silakan buat ulang QRIS baru melalui formulir.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Clock className="h-4 w-4 text-amber-600" />
                      <span>Menunggu Pembayaran</span>
                    </div>
                    <span className="rounded-lg bg-amber-200/70 px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-amber-950">
                      {formatCountdown(remainingSeconds)}
                    </span>
                  </div>
                )}

                {/* Info Transaksi */}
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-xs">
                  <div className="flex items-center justify-between gap-2 py-1">
                    <span className="shrink-0 text-slate-500">Order ID</span>
                    <button
                      type="button"
                      onClick={handleCopyOrderId}
                      className="inline-flex min-h-[32px] items-center gap-1.5 truncate font-mono font-semibold text-slate-800 hover:text-emerald-800"
                    >
                      <span className="truncate">{payment.order_id}</span>
                      {copiedOrderId ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-slate-500">Penyetor</span>
                    <span className="font-semibold text-slate-800">{payment.treasurer_name}</span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-slate-500">Nominal</span>
                    <span className="font-display text-sm font-extrabold text-emerald-900 tabular-nums">
                      {formatRupiah(payment.amount)}
                    </span>
                  </div>
                  {payment.settled_at && (
                    <div className="flex items-center justify-between py-1">
                      <span className="text-slate-500">Waktu Lunas</span>
                      <span className="font-semibold text-emerald-800">
                        {formatDateTimeWIB(payment.settled_at)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Gambar QRIS */}
                {payment.status === 'PENDING' && isSafeMidtransQrUrl(payment.qr_url) && (
                  <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="rounded-2xl border border-slate-100 bg-white p-2.5 sm:p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={payment.qr_url}
                        alt={`QRIS Setor Kas ${payment.order_id}`}
                        className="h-56 w-56 object-contain sm:h-60 sm:w-60"
                      />
                    </div>
                    <a
                      href={payment.qr_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Buka Gambar QR (Untuk Bayar dari HP Ini)</span>
                    </a>
                    <ol className="mt-3.5 w-full list-decimal space-y-1 pl-4 text-xs text-slate-600">
                      <li>Buka e-wallet (GoPay, OVO, DANA, ShopeePay) atau m-Banking.</li>
                      <li>
                        Pilih <strong>Scan / Bayar QRIS</strong> (bisa upload gambar QR dari galeri).
                      </li>
                      <li>
                        Pastikan nominal <strong>{formatRupiah(payment.amount)}</strong> lalu
                        konfirmasi PIN pembayaran Anda.
                      </li>
                    </ol>
                  </div>
                )}

                {statusMessage && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700">
                    {statusMessage}
                  </div>
                )}

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => checkPaymentStatus(false)}
                    disabled={checkingStatus}
                    className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-emerald-950 shadow-sm transition-colors hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${checkingStatus ? 'animate-spin' : ''}`} />
                    <span>{checkingStatus ? 'Memeriksa...' : 'Cek Status Pembayaran'}</span>
                  </button>

                  {payment.status !== 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayment(null);
                        setStatusMessage(null);
                      }}
                      className="min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Setor Lagi
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
