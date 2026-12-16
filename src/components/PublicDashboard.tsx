'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  CheckCircle2,
  Coins,
  Info,
  Loader2,
  Lock,
  MessageSquarePlus,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingDown,
  Users,
} from 'lucide-react';
import {
  ASPIRATION_DISCLAIMER,
  CWU_DIVISIONS,
  formatDateTimeWIB,
  formatRupiah,
} from '@/lib/constants';
import { INPUT_LIMITS, validateSafeText } from '@/lib/input-guard';
import type { FundSummary, SuggestionRecord } from '@/lib/types';

interface PublicDashboardProps {
  initialSummary: FundSummary | null;
  initialSuggestions: SuggestionRecord[];
  initialError?: string | null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function PublicDashboard({
  initialSummary,
  initialSuggestions,
  initialError = null,
}: PublicDashboardProps) {
  const [summary, setSummary] = useState<FundSummary | null>(initialSummary);
  const [suggestions, setSuggestions] = useState<SuggestionRecord[]>(initialSuggestions);
  const [refreshing, setRefreshing] = useState(false);
  const [dbError, setDbError] = useState<string | null>(initialError);

  // Form Aspirasi
  const [memberName, setMemberName] = useState('');
  const [selectedDivision, setSelectedDivision] = useState<string>(CWU_DIVISIONS[0]);
  const [customDivision, setCustomDivision] = useState('');
  const [suggestionText, setSuggestionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Filter daftar aspirasi
  const [filterDivision, setFilterDivision] = useState<string>('Semua');

  const fetchDashboardData = useCallback(async () => {
    setRefreshing(true);
    setDbError(null);

    try {
      const [summaryRes, suggestionsRes] = await Promise.all([
        fetch('/api/fund-summary', { cache: 'no-store' }),
        fetch('/api/suggestions', { cache: 'no-store' }),
      ]);

      const [summaryJson, suggestionsJson] = await Promise.all([
        summaryRes.json(),
        suggestionsRes.json(),
      ]);

      if (!summaryRes.ok) {
        setDbError(summaryJson.error || 'Gagal memuat ringkasan dana kas.');
      } else {
        setSummary(summaryJson as FundSummary);
      }

      if (suggestionsRes.ok) {
        setSuggestions(suggestionsJson.suggestions || []);
      }
    } catch {
      setDbError('Tidak dapat terhubung ke server. Periksa koneksi Anda.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  async function handleSubmitSuggestion(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const effectiveDivision =
      selectedDivision === 'Lainnya' ? customDivision.trim() : selectedDivision;

    const nameCheck = validateSafeText(memberName, {
      label: 'Nama lengkap',
      min: 2,
      max: INPUT_LIMITS.MEMBER_NAME,
      nameOnly: true,
    });
    if (!nameCheck.ok) {
      setFormError(nameCheck.error);
      return;
    }

    const divisionCheck = validateSafeText(effectiveDivision, {
      label: 'Divisi',
      min: 2,
      max: INPUT_LIMITS.DIVISION,
    });
    if (!divisionCheck.ok) {
      setFormError(divisionCheck.error);
      return;
    }

    const textCheck = validateSafeText(suggestionText, {
      label: 'Saran penggunaan kas',
      min: 5,
      max: INPUT_LIMITS.SUGGESTION_TEXT,
      allowNewlines: true,
    });
    if (!textCheck.ok) {
      setFormError(textCheck.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member_name: nameCheck.value,
          division: divisionCheck.value,
          suggestion_text: textCheck.value,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setFormError(data.error || 'Gagal mengirim aspirasi.');
        return;
      }

      if (data.suggestion) {
        setSuggestions((prev) => [data.suggestion as SuggestionRecord, ...prev]);
      }
      setMemberName('');
      setCustomDivision('');
      setSuggestionText('');
      setFilterDivision('Semua');
      setFormSuccess('Aspirasi Anda berhasil dikirim dan langsung tercatat.');
    } catch {
      setFormError('Gagal mengirim aspirasi karena kendala jaringan.');
    } finally {
      setSubmitting(false);
    }
  }

  const availableDivisions = useMemo(
    () => ['Semua', ...Array.from(new Set(suggestions.map((item) => item.division)))],
    [suggestions]
  );

  const filteredSuggestions = useMemo(
    () =>
      filterDivision === 'Semua'
        ? suggestions
        : suggestions.filter((item) => item.division === filterDivision),
    [suggestions, filterDivision]
  );

  const approvedCount = useMemo(
    () => suggestions.filter((item) => item.is_approved).length,
    [suggestions]
  );

  return (
    <div>
      {/* Executive Hero Banner - Ultra-lightweight radial + subtle grid (tanpa blur-3xl agar anti-lag) */}
      <section
        className="relative overflow-hidden bg-emerald-950 text-white"
        style={{
          backgroundImage:
            'radial-gradient(circle at 82% 18%, rgba(251, 191, 36, 0.16), transparent 44%), radial-gradient(circle at 12% 85%, rgba(16, 185, 129, 0.18), transparent 45%), linear-gradient(135deg, #022c22 0%, #064e3b 54%, #042f2e 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-8 sm:px-6 sm:pb-16 sm:pt-12">
          <div className="grid items-center gap-7 lg:grid-cols-12 lg:gap-10">
            {/* Hero Left */}
            <div className="min-w-0 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-amber-300 sm:text-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span>CWU UNUJA · Transparansi Sisa Kas 2025–2026</span>
              </div>

              <h1 className="mt-4 font-display text-2xl font-extrabold leading-[1.15] tracking-tight text-white min-[400px]:text-3xl sm:text-4xl lg:text-[42px]">
                Kelola &amp; Pantau Sisa Kas Organisasi Secara{' '}
                <span className="text-amber-300">Terbuka &amp; Akuntabel</span>
              </h1>

              <p className="mt-3 max-w-xl text-xs leading-relaxed text-emerald-100/85 sm:text-base">
                Portal resmi Club Wirausaha Universitas Nurul Jadid untuk memantau akumulasi
                saldo sisa kas secara real-time sekaligus menyalurkan aspirasi pemanfaatan dana
                oleh anggota.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:items-center">
                <a
                  href="#aspirasi"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-emerald-950 shadow-sm transition-colors hover:bg-amber-300 active:bg-amber-500 sm:text-sm"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  <span>Sampaikan Aspirasi</span>
                  <ArrowDownRight className="h-4 w-4" />
                </a>

                <button
                  type="button"
                  onClick={fetchDashboardData}
                  disabled={refreshing}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 active:bg-white/25 disabled:opacity-60 sm:text-sm"
                >
                  <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{refreshing ? 'Menyegarkan...' : 'Perbarui Saldo'}</span>
                </button>
              </div>
            </div>

            {/* Hero Right: Executive Status Snapshot */}
            <div className="min-w-0 lg:col-span-5">
              <div className="rounded-3xl border border-white/15 bg-white/[0.07] p-5 shadow-soft sm:p-6">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                    Status Target Kas
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    <Lock className="h-3 w-3" />
                    Privasi Terjaga
                  </span>
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <p className="font-display text-3xl font-extrabold tracking-tight text-white tabular-nums sm:text-4xl">
                    {summary?.progressPercent ?? 0}%
                  </p>
                  <p className="text-xs font-medium text-emerald-100/80 tabular-nums">
                    dari {formatRupiah(summary?.expectedTotal ?? 1200000)}
                  </p>
                </div>

                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-[width] duration-300"
                    style={{ width: `${summary?.progressPercent ?? 0}%` }}
                  />
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs">
                  <div>
                    <p className="text-emerald-200/75">Aspirasi Masuk</p>
                    <p className="mt-0.5 font-display text-base font-bold text-white tabular-nums">
                      {suggestions.length} saran
                    </p>
                  </div>
                  <div>
                    <p className="text-emerald-200/75">Disetujui Pengurus</p>
                    <p className="mt-0.5 font-display text-base font-bold text-amber-300 tabular-nums">
                      {approvedCount} pilihan
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ringkasan Dana Publik */}
      <section className="relative z-10 mx-auto -mt-7 max-w-6xl px-4 sm:px-6">
        {dbError && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 shadow-sm">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Koneksi Database Belum Siap</p>
              <p className="mt-0.5 text-xs text-amber-800">{dbError}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
          {/* Card 1: Dana Kas Tersedia */}
          <div className="min-w-0 rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 sm:text-xs">
                  Dana Kas Tersedia (Terkumpul)
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Akumulasi setoran terverifikasi (SETTLEMENT)
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 sm:h-11 sm:w-11">
                <Coins className="h-5 w-5" />
              </div>
            </div>

            <div className="mt-4 sm:mt-5">
              <p className="font-display text-2xl font-extrabold tracking-tight text-emerald-950 tabular-nums min-[400px]:text-3xl sm:text-4xl">
                {formatRupiah(summary?.collectedTotal ?? 0)}
              </p>
            </div>

            <div className="mt-4 sm:mt-5">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Progres Pengumpulan</span>
                <span className="font-bold text-emerald-800 tabular-nums">
                  {summary?.progressPercent ?? 0}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500 transition-[width] duration-300"
                  style={{ width: `${summary?.progressPercent ?? 0}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                <span>0%</span>
                <span>
                  Target:{' '}
                  <strong className="text-slate-600">
                    {formatRupiah(summary?.expectedTotal ?? 1200000)}
                  </strong>
                </span>
                <span>100%</span>
              </div>
            </div>
          </div>

          {/* Card 2: Kekurangan / Selisih Kas */}
          <div className="min-w-0 rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 sm:text-xs">
                  Kekurangan / Selisih Kas
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Target kas dikurangi dana terkumpul saat ini
                </p>
              </div>
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl sm:h-11 sm:w-11 ${
                  (summary?.shortfall ?? 0) === 0
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {(summary?.shortfall ?? 0) === 0 ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <TrendingDown className="h-5 w-5" />
                )}
              </div>
            </div>

            <div className="mt-4 sm:mt-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <p
                  className={`font-display text-2xl font-extrabold tracking-tight tabular-nums min-[400px]:text-3xl sm:text-4xl ${
                    (summary?.shortfall ?? 0) === 0 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {formatRupiah(summary?.shortfall ?? 0)}
                </p>
                {(summary?.shortfall ?? 0) === 0 && (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    Target Terpenuhi
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 sm:mt-5">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Demi privasi pengurus, halaman publik hanya menampilkan total agregat kas tanpa
                  rincian nama penyetor atau status per individu.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Strip Pilar Transparansi 3 Langkah */}
      <section className="mx-auto mt-6 max-w-6xl px-4 sm:mt-8 sm:px-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
              <QrCode className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xs font-bold text-emerald-950 sm:text-sm">
                01 · Setoran QRIS Resmi
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 sm:text-xs">
                Penyetoran kas diproses via QRIS Midtrans dengan verifikasi signature otomatis.
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xs font-bold text-emerald-950 sm:text-sm">
                02 · Saldo Teraudit Real-Time
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 sm:text-xs">
                Hanya transaksi berstatus lunas (SETTLEMENT) yang otomatis dihitung ke kas publik.
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
              <Users className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xs font-bold text-emerald-950 sm:text-sm">
                03 · Aspirasi Partisipatif
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 sm:text-xs">
                Seluruh anggota lintas divisi dapat mengusulkan program pemanfaatan sisa kas.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Form Aspirasi & Daftar Aspirasi */}
      <section id="aspirasi" className="mx-auto mt-7 max-w-6xl scroll-mt-20 px-4 sm:mt-9 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Kolom Kiri: Form Aspirasi */}
          <div className="w-full min-w-0 lg:col-span-5 lg:sticky lg:top-24 lg:self-start">
            <div className="w-full min-w-0 rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-7">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900 text-amber-300">
                  <MessageSquarePlus className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-base font-bold text-emerald-950 sm:text-lg">
                    Form Aspirasi Penggunaan Kas
                  </h2>
                  <p className="text-xs text-slate-500">Khusus anggota &amp; pengurus CWU UNUJA</p>
                </div>
              </div>

              {/* Disclaimer wajib */}
              <div className="mt-4 rounded-2xl border border-amber-300/70 bg-amber-50/90 p-3.5 text-xs leading-relaxed text-amber-950 sm:mt-5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p className="min-w-0 flex-1 break-words font-medium">{ASPIRATION_DISCLAIMER}</p>
                </div>
              </div>

              <form onSubmit={handleSubmitSuggestion} className="mt-4 space-y-4 sm:mt-5">
                <div className="min-w-0">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="member_name"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Nama Lengkap <span className="text-rose-500">*</span>
                    </label>
                    <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                      {memberName.length}/{INPUT_LIMITS.MEMBER_NAME}
                    </span>
                  </div>
                  <input
                    id="member_name"
                    type="text"
                    required
                    maxLength={INPUT_LIMITS.MEMBER_NAME}
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Contoh: Ahmad Fauzi"
                    className="min-h-[46px] w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                  />
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor="division"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Divisi di CWU <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="division"
                    value={selectedDivision}
                    onChange={(e) => setSelectedDivision(e.target.value)}
                    className="min-h-[46px] w-full min-w-0 max-w-full truncate rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                  >
                    {CWU_DIVISIONS.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedDivision === 'Lainnya' && (
                  <div className="min-w-0">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="custom_division"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                      >
                        Nama Divisi / Bagian <span className="text-rose-500">*</span>
                      </label>
                      <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                        {customDivision.length}/{INPUT_LIMITS.DIVISION}
                      </span>
                    </div>
                    <input
                      id="custom_division"
                      type="text"
                      required
                      maxLength={INPUT_LIMITS.DIVISION}
                      value={customDivision}
                      onChange={(e) => setCustomDivision(e.target.value)}
                      placeholder="Tuliskan divisi Anda di CWU..."
                      className="min-h-[46px] w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                    />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="suggestion_text"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Saran Penggunaan Kas <span className="text-rose-500">*</span>
                    </label>
                    <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                      {suggestionText.length}/{INPUT_LIMITS.SUGGESTION_TEXT}
                    </span>
                  </div>
                  <textarea
                    id="suggestion_text"
                    rows={4}
                    required
                    maxLength={INPUT_LIMITS.SUGGESTION_TEXT}
                    value={suggestionText}
                    onChange={(e) => setSuggestionText(e.target.value)}
                    placeholder="Contoh: Dialokasikan untuk modal inkubasi produk anggota baru atau acara mentoring bisnis..."
                    className="w-full min-w-0 max-w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                  />
                </div>

                {formError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {formError}
                  </div>
                )}

                {formSuccess && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                    {formSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 active:bg-emerald-950 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Mengirim Aspirasi...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>Kirim Aspirasi</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Kolom Kanan: Daftar Aspirasi Masuk */}
          <div className="w-full min-w-0 lg:col-span-7">
            <div className="w-full min-w-0 rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-7">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                    <Users className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-base font-bold text-emerald-950 sm:text-lg">
                      Daftar Aspirasi Anggota
                    </h2>
                    <p className="text-xs text-slate-500">
                      {suggestions.length} masukan tercatat dari anggota CWU
                    </p>
                  </div>
                </div>

                {suggestions.length > 0 && (
                  <select
                    value={filterDivision}
                    onChange={(e) => setFilterDivision(e.target.value)}
                    aria-label="Filter berdasarkan divisi"
                    className="min-h-[42px] w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base font-semibold text-slate-700 outline-none transition-colors focus:border-emerald-700 focus:bg-white sm:w-56 sm:text-xs"
                  >
                    {availableDivisions.map((div) => {
                      const count =
                        div === 'Semua'
                          ? suggestions.length
                          : suggestions.filter((s) => s.division === div).length;
                      return (
                        <option key={div} value={div}>
                          {div === 'Semua' ? `Semua Divisi (${count})` : `${div} (${count})`}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div className="thin-scrollbar mt-4 max-h-[420px] space-y-3 overflow-y-auto overscroll-contain pr-1 sm:mt-5 sm:max-h-[540px]">
                {filteredSuggestions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-10 text-center">
                    <p className="text-sm font-semibold text-slate-700">
                      Belum ada aspirasi yang masuk.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Jadilah anggota pertama yang memberikan saran penggunaan sisa kas CWU!
                    </p>
                  </div>
                ) : (
                  filteredSuggestions.map((item) => (
                    <article
                      key={item.id}
                      className={`cv-auto min-w-0 rounded-2xl border p-3.5 transition-colors sm:p-4 ${
                        item.is_approved
                          ? 'border-emerald-300 bg-emerald-50/40'
                          : 'border-slate-200/80 bg-slate-50/60 hover:bg-white'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-900/10 font-display text-[11px] font-extrabold text-emerald-900 sm:h-9 sm:w-9 sm:text-xs">
                          {getInitials(item.member_name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                            <span className="break-words font-display text-sm font-bold text-emerald-950">
                              {item.member_name}
                            </span>
                            <span className="shrink-0 text-[11px] text-slate-400">
                              {formatDateTimeWIB(item.created_at)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="max-w-full break-words rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              {item.division}
                            </span>
                            {item.is_approved && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                                <CheckCircle2 className="h-3 w-3" />
                                Disetujui Pengurus
                              </span>
                            )}
                          </div>
                          <p className="mt-2 break-words text-sm leading-relaxed text-slate-700">
                            {item.suggestion_text}
                          </p>
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </div>

              {filteredSuggestions.length > 3 && (
                <p className="mt-3 text-center text-[11px] font-medium text-slate-400">
                  Menampilkan {filteredSuggestions.length} aspirasi · Gulir kotak di atas untuk
                  melihat lainnya
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
