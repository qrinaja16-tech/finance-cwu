'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Info,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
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

  return (
    <div>
      {/* Hero Banner - Lightweight radial gradient (tanpa blur-3xl agar scroll mobile mulus) */}
      <section
        className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 text-white"
        style={{
          backgroundImage:
            'radial-gradient(circle at 85% 15%, rgba(251, 191, 36, 0.14), transparent 42%), linear-gradient(135deg, #022c22 0%, #064e3b 52%, #042f2e 100%)',
        }}
      >
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pb-14 sm:pt-12">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-semibold text-amber-300 sm:text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Transparansi Keuangan · CWU UNUJA 2025–2026</span>
              </div>
              <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                Transparansi Sisa Kas &amp; Aspirasi Anggota
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-emerald-100/85 sm:text-base">
                Pantau total sisa kas Club Wirausaha Universitas Nurul Jadid yang terkumpul dan
                sampaikan aspirasi Anda untuk pemanfaatan dana organisasi.
              </p>
            </div>

            <button
              type="button"
              onClick={fetchDashboardData}
              disabled={refreshing}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 active:bg-white/25 disabled:opacity-60 md:self-auto"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Memuat Ulang...' : 'Perbarui Saldo'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Ringkasan Dana Publik */}
      <section className="mx-auto -mt-6 max-w-6xl px-4 sm:px-6">
        {dbError && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 shadow-sm">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Koneksi Database Belum Siap</p>
              <p className="mt-0.5 text-xs text-amber-800">{dbError}</p>
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
          {/* Card 1: Dana Kas Tersedia */}
          <div className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-soft sm:p-7">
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
              <p className="font-display text-3xl font-extrabold tracking-tight text-emerald-950 tabular-nums sm:text-4xl">
                {formatRupiah(summary?.collectedTotal ?? 0)}
              </p>
            </div>

            <div className="mt-4 sm:mt-5">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Progres dari Estimasi Target</span>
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
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                Target total sisa kas:{' '}
                <span className="font-semibold text-slate-700">
                  {formatRupiah(summary?.expectedTotal ?? 1200000)}
                </span>
              </p>
            </div>
          </div>

          {/* Card 2: Kekurangan / Selisih Kas */}
          <div className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-soft sm:p-7">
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
                  className={`font-display text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl ${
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

      {/* Form Aspirasi & Daftar Aspirasi */}
      <section className="mx-auto mt-7 max-w-6xl px-4 sm:mt-10 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Kolom Kiri: Form Aspirasi */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-soft sm:p-7">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900 text-amber-300">
                  <MessageSquarePlus className="h-5 w-5" />
                </div>
                <div>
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
                  <p className="font-medium">{ASPIRATION_DISCLAIMER}</p>
                </div>
              </div>

              <form onSubmit={handleSubmitSuggestion} className="mt-4 space-y-4 sm:mt-5">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="member_name"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Nama Lengkap <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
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
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                  />
                </div>

                <div>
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
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                  >
                    {CWU_DIVISIONS.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedDivision === 'Lainnya' && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="custom_division"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                      >
                        Nama Divisi / Bagian <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] text-slate-400 tabular-nums">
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
                      className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                    />
                  </div>
                )}

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="suggestion_text"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Saran Penggunaan Kas <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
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
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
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
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-soft sm:p-7">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-emerald-950 sm:text-lg">
                    Daftar Aspirasi Anggota
                  </h2>
                  <p className="text-xs text-slate-500">
                    {suggestions.length} masukan tercatat dari anggota CWU
                  </p>
                </div>
              </div>

              {/* Filter divisi horizontal scroll di mobile */}
              {suggestions.length > 0 && (
                <div className="no-scrollbar mt-4 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 pr-4 sm:flex-wrap sm:overflow-visible sm:pr-0">
                  {availableDivisions.map((div) => (
                    <button
                      key={div}
                      type="button"
                      onClick={() => setFilterDivision(div)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        filterDivision === div
                          ? 'bg-emerald-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
                      }`}
                    >
                      {div}
                    </button>
                  ))}
                </div>
              )}

              <div className="thin-scrollbar mt-4 max-h-[420px] space-y-3 overflow-y-auto overscroll-contain pr-1.5 sm:mt-5 sm:max-h-[540px]">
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
                      className={`cv-auto rounded-2xl border p-4 transition-colors ${
                        item.is_approved
                          ? 'border-emerald-300 bg-emerald-50/40'
                          : 'border-slate-200/80 bg-slate-50/60 hover:bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-emerald-950">
                            {item.member_name}
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            {item.division}
                          </span>
                          {item.is_approved && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              <CheckCircle2 className="h-3 w-3" />
                              Disetujui Pengurus
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTimeWIB(item.created_at)}
                        </span>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                        {item.suggestion_text}
                      </p>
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
