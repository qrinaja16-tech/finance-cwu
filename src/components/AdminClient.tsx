'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Database,
  Eye,
  EyeOff,
  FileCheck2,
  Globe,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  MonitorSmartphone,
  Pencil,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  TrendingDown,
  X,
  XCircle,
} from 'lucide-react';
import { PinGate } from '@/components/PinGate';
import {
  CWU_DIVISIONS,
  buildFundSummary,
  formatDateTimeWIB,
  formatRupiah,
} from '@/lib/constants';
import { INPUT_LIMITS, validateSafeText } from '@/lib/input-guard';
import type {
  AdminOverviewData,
  FundSummary,
  SuggestionRecord,
  TransactionRecord,
  TransactionStatus,
  VisitorLogRecord,
  VisitorStats,
} from '@/lib/types';

type AdminTab = 'transactions' | 'suggestions' | 'visitors';

interface AdminClientProps {
  initialAuthenticated: boolean;
  initialOverview: AdminOverviewData | null;
  initialError?: string | null;
}

export function AdminClient({
  initialAuthenticated,
  initialOverview,
  initialError = null,
}: AdminClientProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<FundSummary | null>(initialOverview?.summary ?? null);
  const [transactions, setTransactions] = useState<TransactionRecord[]>(
    initialOverview?.transactions ?? []
  );
  const [suggestions, setSuggestions] = useState<SuggestionRecord[]>(
    initialOverview?.suggestions ?? []
  );
  const [visitors, setVisitors] = useState<VisitorLogRecord[]>(
    initialOverview?.visitors ?? []
  );
  const [visitorStats, setVisitorStats] = useState<VisitorStats>(
    initialOverview?.visitorStats ?? { totalVisits: 0, uniqueIps: 0, visits24h: 0 }
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Settings expected_total
  const [expectedInput, setExpectedInput] = useState(
    String(initialOverview?.expected_total ?? 1200000)
  );
  const [savingExpected, setSavingExpected] = useState(false);
  const [initializingDb, setInitializingDb] = useState(false);

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState<AdminTab>('transactions');
  const [txStatusFilter, setTxStatusFilter] = useState<'ALL' | TransactionStatus>('ALL');
  const [divisionFilter, setDivisionFilter] = useState<string>('Semua');
  const [approvalFilter, setApprovalFilter] = useState<
    'ALL' | 'VISIBLE' | 'HIDDEN' | 'APPROVED' | 'UNAPPROVED'
  >('ALL');
  const [visitorPathFilter, setVisitorPathFilter] = useState<string>('Semua');
  const [visitorSearch, setVisitorSearch] = useState<string>('');
  const [copiedIpId, setCopiedIpId] = useState<number | null>(null);
  const [updatingSuggestionId, setUpdatingSuggestionId] = useState<number | null>(null);
  const [hidingSuggestionId, setHidingSuggestionId] = useState<number | null>(null);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);

  // Modal Edit & Hapus Aspirasi (Khusus Admin)
  const [editingSuggestion, setEditingSuggestion] = useState<SuggestionRecord | null>(null);
  const [editMemberName, setEditMemberName] = useState('');
  const [editDivision, setEditDivision] = useState('');
  const [editSuggestionText, setEditSuggestionText] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingSuggestion, setDeletingSuggestion] = useState<SuggestionRecord | null>(null);
  const [deletingSubmitting, setDeletingSubmitting] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' });

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal memuat data admin.');
        return;
      }

      const overview = data as AdminOverviewData;
      setSummary(overview.summary);
      setTransactions(overview.transactions);
      setSuggestions(overview.suggestions);
      setVisitors(overview.visitors ?? []);
      setVisitorStats(overview.visitorStats ?? { totalVisits: 0, uniqueIps: 0, visits24h: 0 });
      setExpectedInput(String(overview.expected_total));
    } catch {
      setErrorMsg('Gagal memuat data admin. Periksa koneksi server atau TiDB Cloud.');
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleLogout() {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' }),
    });
    setAuthenticated(false);
  }

  async function handleSaveExpectedTotal(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(expectedInput.replace(/[^\d]/g, ''));
    if (
      !Number.isFinite(numeric) ||
      numeric < 0 ||
      numeric > INPUT_LIMITS.MAX_EXPECTED_TOTAL
    ) {
      setErrorMsg(
        `Target total kas harus antara Rp 0 hingga Rp ${INPUT_LIMITS.MAX_EXPECTED_TOTAL.toLocaleString('id-ID')}.`
      );
      return;
    }

    setSavingExpected(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expected_total: numeric }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal menyimpan target kas.');
        return;
      }

      const collected = summary?.collectedTotal ?? 0;
      setSummary(buildFundSummary(collected, numeric));
      showToast(`Target kas diperbarui menjadi ${formatRupiah(numeric)}`);
    } catch {
      setErrorMsg('Gagal menghubungi server saat menyimpan target.');
    } finally {
      setSavingExpected(false);
    }
  }

  async function handleInitDb() {
    setInitializingDb(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/init-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal menginisialisasi database TiDB.');
        return;
      }
      showToast(data.message || 'Database TiDB berhasil diinisialisasi.');
      await loadAdminData();
    } catch {
      setErrorMsg('Gagal terhubung saat inisialisasi database.');
    } finally {
      setInitializingDb(false);
    }
  }

  async function handleToggleSuggestion(suggestion: SuggestionRecord) {
    const nextApproved = !suggestion.is_approved;

    // Optimistic update: langsung responsif 0ms di HP/desktop
    setSuggestions((prev) =>
      prev.map((item) =>
        item.id === suggestion.id ? { ...item, is_approved: nextApproved } : item
      )
    );
    setUpdatingSuggestionId(suggestion.id);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/admin/suggestions/${suggestion.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_approved: nextApproved }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Rollback jika gagal
        setSuggestions((prev) =>
          prev.map((item) =>
            item.id === suggestion.id ? { ...item, is_approved: suggestion.is_approved } : item
          )
        );
        setErrorMsg(data.error || 'Gagal mengubah status persetujuan.');
        return;
      }

      showToast(
        nextApproved
          ? `Aspirasi dari ${suggestion.member_name} ditandai DISETUJUI.`
          : `Persetujuan aspirasi ${suggestion.member_name} dibatalkan.`
      );
    } catch {
      setSuggestions((prev) =>
        prev.map((item) =>
          item.id === suggestion.id ? { ...item, is_approved: suggestion.is_approved } : item
        )
      );
      setErrorMsg('Terjadi gangguan jaringan saat memperbarui aspirasi.');
    } finally {
      setUpdatingSuggestionId(null);
    }
  }

  async function handleToggleHide(suggestion: SuggestionRecord) {
    const nextHidden = !suggestion.is_hidden;

    setSuggestions((prev) =>
      prev.map((item) =>
        item.id === suggestion.id ? { ...item, is_hidden: nextHidden } : item
      )
    );
    setHidingSuggestionId(suggestion.id);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/admin/suggestions/${suggestion.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: nextHidden }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSuggestions((prev) =>
          prev.map((item) =>
            item.id === suggestion.id ? { ...item, is_hidden: suggestion.is_hidden } : item
          )
        );
        setErrorMsg(data.error || 'Gagal mengubah visibilitas aspirasi.');
        return;
      }

      showToast(
        nextHidden
          ? `Aspirasi dari ${suggestion.member_name} disembunyikan dari publik.`
          : `Aspirasi dari ${suggestion.member_name} ditampilkan kembali ke publik.`
      );
    } catch {
      setSuggestions((prev) =>
        prev.map((item) =>
          item.id === suggestion.id ? { ...item, is_hidden: suggestion.is_hidden } : item
        )
      );
      setErrorMsg('Terjadi gangguan jaringan saat mengubah visibilitas aspirasi.');
    } finally {
      setHidingSuggestionId(null);
    }
  }

  function openEditModal(suggestion: SuggestionRecord) {
    setEditingSuggestion(suggestion);
    setEditMemberName(suggestion.member_name);
    setEditDivision(suggestion.division);
    setEditSuggestionText(suggestion.suggestion_text);
    setEditError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSuggestion) return;

    const nameCheck = validateSafeText(editMemberName, {
      label: 'Nama lengkap',
      min: 2,
      max: INPUT_LIMITS.MEMBER_NAME,
      nameOnly: true,
    });
    if (!nameCheck.ok) {
      setEditError(nameCheck.error);
      return;
    }

    const divisionCheck = validateSafeText(editDivision, {
      label: 'Divisi',
      min: 2,
      max: INPUT_LIMITS.DIVISION,
    });
    if (!divisionCheck.ok) {
      setEditError(divisionCheck.error);
      return;
    }

    const textCheck = validateSafeText(editSuggestionText, {
      label: 'Saran penggunaan kas',
      min: 5,
      max: INPUT_LIMITS.SUGGESTION_TEXT,
      allowNewlines: true,
    });
    if (!textCheck.ok) {
      setEditError(textCheck.error);
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/admin/suggestions/${editingSuggestion.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member_name: nameCheck.value,
          division: divisionCheck.value,
          suggestion_text: textCheck.value,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || 'Gagal menyimpan perubahan aspirasi.');
        return;
      }

      if (data.suggestion) {
        const updated = data.suggestion as SuggestionRecord;
        setSuggestions((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      }
      setEditingSuggestion(null);
      showToast('Aspirasi berhasil diperbarui.');
    } catch {
      setEditError('Terjadi gangguan jaringan saat menyimpan editan.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingSuggestion) return;
    setDeletingSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/suggestions/${deletingSuggestion.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal menghapus aspirasi.');
        return;
      }

      setSuggestions((prev) => prev.filter((item) => item.id !== deletingSuggestion.id));
      showToast(`Aspirasi dari ${deletingSuggestion.member_name} dihapus permanen.`);
      setDeletingSuggestion(null);
    } catch {
      setErrorMsg('Gagal menghubungi server saat menghapus aspirasi.');
    } finally {
      setDeletingSubmitting(false);
    }
  }

  async function handleSyncMidtransStatus(orderId: string) {
    setSyncingOrderId(orderId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/payment/status?order_id=${encodeURIComponent(orderId)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal sinkronisasi status ke Midtrans.');
        return;
      }
      showToast(`Status order ${orderId}: ${data.transaction?.status || 'diperbarui'}`);
      await loadAdminData();
    } catch {
      setErrorMsg('Gagal memeriksa status Midtrans.');
    } finally {
      setSyncingOrderId(null);
    }
  }

  const filteredTransactions = useMemo(() => {
    if (txStatusFilter === 'ALL') return transactions;
    return transactions.filter((t) => t.status === txStatusFilter);
  }, [transactions, txStatusFilter]);

  const divisionOptions = useMemo(() => {
    return ['Semua', ...Array.from(new Set(suggestions.map((s) => s.division)))];
  }, [suggestions]);

  const filteredSuggestions = useMemo(() => {
    return suggestions.filter((s) => {
      if (divisionFilter !== 'Semua' && s.division !== divisionFilter) return false;
      if (approvalFilter === 'VISIBLE' && s.is_hidden) return false;
      if (approvalFilter === 'HIDDEN' && !s.is_hidden) return false;
      if (approvalFilter === 'APPROVED' && !s.is_approved) return false;
      if (approvalFilter === 'UNAPPROVED' && s.is_approved) return false;
      return true;
    });
  }, [suggestions, divisionFilter, approvalFilter]);

  const pendingCount = useMemo(
    () => transactions.filter((t) => t.status === 'PENDING').length,
    [transactions]
  );

  const approvedSuggestionCount = useMemo(
    () => suggestions.filter((s) => s.is_approved).length,
    [suggestions]
  );

  const visitorPathOptions = useMemo(() => {
    return ['Semua', ...Array.from(new Set(visitors.map((v) => v.path)))];
  }, [visitors]);

  const filteredVisitors = useMemo(() => {
    const q = visitorSearch.trim().toLowerCase();
    return visitors.filter((v) => {
      if (visitorPathFilter !== 'Semua' && v.path !== visitorPathFilter) return false;
      if (q) {
        const hay = `${v.ip_address} ${v.location || ''} ${v.browser} ${v.device_type} ${v.path}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visitors, visitorPathFilter, visitorSearch]);

  async function handleCopyIp(id: number, ip: string) {
    await navigator.clipboard.writeText(ip);
    setCopiedIpId(id);
    setTimeout(() => setCopiedIpId(null), 1800);
  }

  if (!authenticated) {
    return (
      <PinGate
        role="admin"
        title="Dashboard Admin CWU UNUJA"
        subtitle="Masukkan PIN Admin untuk memantau log setoran bendahara, mengatur target kas, dan memutuskan aspirasi."
        onSuccess={() => {
          setAuthenticated(true);
          loadAdminData();
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      {/* Header */}
      <div
        className="flex flex-col gap-4 rounded-3xl p-5 text-white shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-7"
        style={{
          backgroundImage:
            'radial-gradient(circle at 85% 15%, rgba(251, 191, 36, 0.14), transparent 45%), linear-gradient(135deg, #022c22 0%, #064e3b 55%, #042f2e 100%)',
        }}
      >
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-[11px] font-semibold text-amber-300 sm:text-xs">
            <ShieldCheck className="h-3.5 w-3.5" />
            Panel Kendali Admin &amp; Pengurus Inti
          </span>
          <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Manajemen Kas &amp; Aspirasi CWU
          </h1>
          <p className="mt-1 text-xs text-emerald-100/80 sm:text-sm">
            Audit seluruh penyetoran bendahara, ubah target saldo kas, dan tetapkan keputusan
            aspirasi anggota.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAdminData}
            disabled={loading}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 shadow-sm">
          {toastMsg}
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 shadow-sm">
          {errorMsg}
        </div>
      )}

      {/* KPI Row */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-4 lg:grid-cols-4">
        <div className="min-w-0 rounded-2xl border border-emerald-900/10 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 sm:text-xs">
            <span>Terkumpul</span>
            <Coins className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-1.5 font-display text-base font-extrabold text-emerald-950 tabular-nums min-[400px]:text-lg sm:mt-2 sm:text-2xl">
            {formatRupiah(summary?.collectedTotal ?? 0)}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-emerald-900/10 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 sm:text-xs">
            <span>Kekurangan Kas</span>
            <TrendingDown className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1.5 font-display text-base font-extrabold text-amber-700 tabular-nums min-[400px]:text-lg sm:mt-2 sm:text-2xl">
            {formatRupiah(summary?.shortfall ?? 0)}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-emerald-900/10 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 sm:text-xs">
            <span>Order Pending</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-1.5 font-display text-base font-extrabold text-slate-900 tabular-nums min-[400px]:text-lg sm:mt-2 sm:text-2xl">
            {pendingCount} <span className="text-xs font-medium text-slate-500">order</span>
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-emerald-900/10 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 sm:text-xs">
            <span>Aspirasi Dipilih</span>
            <FileCheck2 className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-1.5 font-display text-base font-extrabold text-slate-900 tabular-nums min-[400px]:text-lg sm:mt-2 sm:text-2xl">
            {approvedSuggestionCount}{' '}
            <span className="text-xs font-medium text-slate-500">/ {suggestions.length}</span>
          </p>
        </div>
      </div>

      {/* Pengaturan Expected Total & TiDB Init */}
      <div className="mt-5 rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:mt-6 sm:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <form
            onSubmit={handleSaveExpectedTotal}
            className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="w-full sm:max-w-xs">
              <label
                htmlFor="expected_total"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Target Total Kas (`expected_total`)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  Rp
                </span>
                <input
                  id="expected_total"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={INPUT_LIMITS.MAX_EXPECTED_TOTAL}
                  step={1000}
                  value={expectedInput}
                  onChange={(e) => setExpectedInput(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3.5 text-base font-bold text-slate-900 tabular-nums outline-none focus:border-emerald-700 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 sm:text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingExpected}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              {savingExpected ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Simpan Target Kas</span>
            </button>
          </form>

          <button
            type="button"
            onClick={handleInitDb}
            disabled={initializingDb}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
          >
            {initializingDb ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Database className="h-4 w-4 text-emerald-700" />
            )}
            <span>Inisialisasi Tabel TiDB</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="no-scrollbar mt-6 flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        <button
          type="button"
          onClick={() => setActiveTab('transactions')}
          className={`inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
            activeTab === 'transactions'
              ? 'bg-emerald-900 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Coins className="h-4 w-4 shrink-0" />
          <span>Transaksi ({transactions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('suggestions')}
          className={`inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
            activeTab === 'suggestions'
              ? 'bg-emerald-900 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <MessageSquare className="h-4 w-4 shrink-0" />
          <span>Aspirasi ({suggestions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('visitors')}
          className={`inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
            activeTab === 'visitors'
              ? 'bg-emerald-900 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Globe className="h-4 w-4 shrink-0" />
          <span>Pengunjung ({visitorStats.totalVisits})</span>
        </button>
      </div>

      {/* Tab Content: Transactions */}
      {activeTab === 'transactions' && (
        <div className="mt-4 min-w-0 max-w-full rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-base font-bold text-emerald-950 sm:text-lg">
              Log Detail Transaksi Bendahara
            </h2>
            <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
              {(['ALL', 'SETTLEMENT', 'PENDING', 'EXPIRED'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setTxStatusFilter(status)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    txStatusFilter === status
                      ? 'bg-emerald-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-emerald-50'
                  }`}
                >
                  {status === 'ALL' ? 'Semua' : status}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="thin-scrollbar mt-4 max-h-[460px] space-y-3 overflow-y-auto overscroll-contain pr-1 md:hidden">
            {filteredTransactions.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Belum ada data transaksi pada filter ini.
              </p>
            ) : (
              filteredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="cv-auto rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-sm font-bold text-slate-900">
                        {tx.treasurer_name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">{tx.order_id}</p>
                    </div>
                    {tx.status === 'SETTLEMENT' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        SETTLEMENT
                      </span>
                    ) : tx.status === 'PENDING' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        <Clock className="h-3 w-3" />
                        PENDING
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                        <XCircle className="h-3 w-3" />
                        EXPIRED
                      </span>
                    )}
                  </div>

                  <p className="mt-2.5 font-display text-xl font-extrabold text-emerald-900 tabular-nums">
                    {formatRupiah(tx.amount)}
                  </p>

                  <div className="mt-2 space-y-0.5 text-[11px] text-slate-500">
                    <p>Dibuat: {formatDateTimeWIB(tx.created_at)}</p>
                    {tx.settled_at && <p>Lunas: {formatDateTimeWIB(tx.settled_at)}</p>}
                  </div>

                  {tx.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handleSyncMidtransStatus(tx.order_id)}
                      disabled={syncingOrderId === tx.order_id}
                      className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 active:bg-amber-100 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          syncingOrderId === tx.order_id ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Cek Status Midtrans</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="thin-scrollbar mt-4 hidden max-h-[540px] overflow-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Order ID</th>
                  <th className="py-3 pr-4">Nama Bendahara</th>
                  <th className="py-3 pr-4">Nominal</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Waktu Dibuat</th>
                  <th className="py-3 pr-4">Waktu Lunas</th>
                  <th className="py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                      Belum ada data transaksi pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-slate-700">
                        {tx.order_id}
                      </td>
                      <td className="py-3.5 pr-4 font-semibold text-slate-900">
                        {tx.treasurer_name}
                      </td>
                      <td className="py-3.5 pr-4 font-bold text-emerald-900 tabular-nums">
                        {formatRupiah(tx.amount)}
                      </td>
                      <td className="py-3.5 pr-4">
                        {tx.status === 'SETTLEMENT' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            SETTLEMENT
                          </span>
                        ) : tx.status === 'PENDING' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            <Clock className="h-3.5 w-3.5" />
                            PENDING
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                            <XCircle className="h-3.5 w-3.5" />
                            EXPIRED
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-500">
                        {formatDateTimeWIB(tx.created_at)}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-500">
                        {formatDateTimeWIB(tx.settled_at)}
                      </td>
                      <td className="py-3.5 text-right">
                        {tx.status === 'PENDING' ? (
                          <button
                            type="button"
                            onClick={() => handleSyncMidtransStatus(tx.order_id)}
                            disabled={syncingOrderId === tx.order_id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${
                                syncingOrderId === tx.order_id ? 'animate-spin' : ''
                              }`}
                            />
                            <span>Cek Midtrans</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Content: Suggestions */}
      {activeTab === 'suggestions' && (
        <div className="mt-4 min-w-0 max-w-full rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-base font-bold text-emerald-950 sm:text-lg">
              Tabel Aspirasi Anggota Berdasarkan Divisi
            </h2>
            <div className="grid min-w-0 grid-cols-1 gap-2 sm:flex sm:flex-wrap">
              <select
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value)}
                aria-label="Filter Divisi"
                className="min-h-[42px] w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-base font-semibold text-slate-700 outline-none focus:border-emerald-700 sm:w-auto sm:text-xs"
              >
                {divisionOptions.map((div) => (
                  <option key={div} value={div}>
                    Divisi: {div}
                  </option>
                ))}
              </select>

              <select
                value={approvalFilter}
                onChange={(e) =>
                  setApprovalFilter(
                    e.target.value as 'ALL' | 'VISIBLE' | 'HIDDEN' | 'APPROVED' | 'UNAPPROVED'
                  )
                }
                aria-label="Filter Status Aspirasi"
                className="min-h-[42px] w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-base font-semibold text-slate-700 outline-none focus:border-emerald-700 sm:w-auto sm:text-xs"
              >
                <option value="ALL">Status: Semua</option>
                <option value="VISIBLE">Tampil di Publik</option>
                <option value="HIDDEN">Disembunyikan (Hide)</option>
                <option value="APPROVED">Disetujui</option>
                <option value="UNAPPROVED">Belum Dipilih</option>
              </select>
            </div>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="thin-scrollbar mt-4 max-h-[460px] space-y-3 overflow-y-auto overscroll-contain pr-1 md:hidden">
            {filteredSuggestions.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Tidak ada saran anggota yang sesuai filter.
              </p>
            ) : (
              filteredSuggestions.map((item) => (
                <article
                  key={item.id}
                  className={`cv-auto rounded-2xl border p-4 ${
                    item.is_hidden
                      ? 'border-slate-300 bg-slate-100/75 opacity-80'
                      : item.is_approved
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="break-words font-display text-sm font-bold text-slate-900">
                      {item.member_name}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.is_hidden && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                          <EyeOff className="h-3 w-3" />
                          Disembunyikan
                        </span>
                      )}
                      {item.is_approved ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Disetujui
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                          Menunggu
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="mt-1.5 inline-block max-w-full break-words rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    {item.division}
                  </span>

                  <p className="mt-2.5 break-words text-sm leading-relaxed text-slate-700">
                    {item.suggestion_text}
                  </p>

                  <p className="mt-2 text-[11px] text-slate-400">
                    {formatDateTimeWIB(item.created_at)}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200/70 pt-3">
                    <button
                      type="button"
                      onClick={() => handleToggleSuggestion(item)}
                      disabled={updatingSuggestionId === item.id}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                        item.is_approved
                          ? 'border border-slate-200 bg-white text-slate-700 active:bg-slate-100'
                          : 'bg-emerald-900 text-white active:bg-emerald-950'
                      }`}
                    >
                      {updatingSuggestionId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : item.is_approved ? (
                        'Batalkan Setuju'
                      ) : (
                        'Setujui Pilihan'
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleHide(item)}
                      disabled={hidingSuggestionId === item.id}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 active:bg-slate-100 disabled:opacity-60"
                    >
                      {hidingSuggestionId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : item.is_hidden ? (
                        <>
                          <Eye className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Tampilkan</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                          <span>Hide</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 active:bg-amber-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeletingSuggestion(item)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 active:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="thin-scrollbar mt-4 hidden max-h-[540px] overflow-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Anggota</th>
                  <th className="py-3 pr-4">Divisi</th>
                  <th className="py-3 pr-4">Saran Penggunaan Kas</th>
                  <th className="py-3 pr-4">Tanggal</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Aksi Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSuggestions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                      Tidak ada saran anggota yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredSuggestions.map((item) => (
                    <tr
                      key={item.id}
                      className={
                        item.is_hidden
                          ? 'bg-slate-100/70 opacity-75'
                          : item.is_approved
                            ? 'bg-emerald-50/40'
                            : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-3.5 pr-4 font-semibold text-slate-900">
                        {item.member_name}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          {item.division}
                        </span>
                      </td>
                      <td className="max-w-md py-3.5 pr-4 text-xs leading-relaxed text-slate-700">
                        {item.suggestion_text}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTimeWIB(item.created_at)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {item.is_hidden && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                              <EyeOff className="h-3 w-3" />
                              Hide
                            </span>
                          )}
                          {item.is_approved ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Disetujui
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                              Menunggu
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleSuggestion(item)}
                            disabled={updatingSuggestionId === item.id}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                              item.is_approved
                                ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                : 'bg-emerald-900 text-white hover:bg-emerald-800'
                            }`}
                          >
                            {updatingSuggestionId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : item.is_approved ? (
                              'Batalkan'
                            ) : (
                              'Setujui'
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleHide(item)}
                            disabled={hidingSuggestionId === item.id}
                            title={item.is_hidden ? 'Tampilkan ke publik' : 'Sembunyikan dari publik'}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                          >
                            {hidingSuggestionId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : item.is_hidden ? (
                              <>
                                <Eye className="h-3.5 w-3.5 text-emerald-700" />
                                <span>Tampilkan</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                                <span>Hide</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit aspirasi"
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeletingSuggestion(item)}
                            title="Hapus permanen"
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Content: Visitors & IP Logs */}
      {activeTab === 'visitors' && (
        <div className="mt-4 min-w-0 max-w-full rounded-3xl border border-emerald-900/10 bg-white p-4 shadow-soft sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-emerald-950 sm:text-lg">
                  Log Kunjungan &amp; Alamat IP
                </h2>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  Retensi Otomatis 7 Hari
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Log kunjungan 7 hari terakhir (data lebih dari 1 minggu dibersihkan otomatis dari
                database)
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 tabular-nums">
                Total: {visitorStats.totalVisits}
              </span>
              <span className="rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 tabular-nums">
                IP Unik: {visitorStats.uniqueIps}
              </span>
              <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 tabular-nums">
                24 Jam: {visitorStats.visits24h}
              </span>
            </div>
          </div>

          {/* Filter & Search IP */}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                maxLength={64}
                value={visitorSearch}
                onChange={(e) => setVisitorSearch(e.target.value)}
                placeholder="Cari IP, kota, browser..."
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-base text-slate-800 outline-none focus:border-emerald-700 focus:bg-white sm:text-xs"
              />
            </div>

            <select
              value={visitorPathFilter}
              onChange={(e) => setVisitorPathFilter(e.target.value)}
              aria-label="Filter Halaman"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-base font-semibold text-slate-700 outline-none focus:border-emerald-700 sm:text-xs"
            >
              {visitorPathOptions.map((p) => (
                <option key={p} value={p}>
                  Halaman: {p}
                </option>
              ))}
            </select>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="thin-scrollbar mt-4 max-h-[460px] space-y-3 overflow-y-auto overscroll-contain pr-1 md:hidden">
            {filteredVisitors.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Belum ada catatan kunjungan yang sesuai filter.
              </p>
            ) : (
              filteredVisitors.map((v) => (
                <div
                  key={v.id}
                  className="cv-auto rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyIp(v.id, v.ip_address)}
                      className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-emerald-950"
                    >
                      <span>{v.ip_address}</span>
                      {copiedIpId === v.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </button>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                      {v.path}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-medium ring-1 ring-slate-200">
                      <MonitorSmartphone className="h-3 w-3 text-emerald-700" />
                      {v.device_type} · {v.browser}
                    </span>
                    {v.location && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                        <MapPin className="h-3 w-3 text-amber-600" />
                        {v.location}
                      </span>
                    )}
                  </div>

                  {v.referer && (
                    <p className="mt-1.5 truncate text-[11px] text-slate-500">
                      Sumber: {v.referer}
                    </p>
                  )}

                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {formatDateTimeWIB(v.visited_at)}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="thin-scrollbar mt-4 hidden max-h-[540px] overflow-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Waktu (WIB)</th>
                  <th className="py-3 pr-4">IP Address</th>
                  <th className="py-3 pr-4">Halaman</th>
                  <th className="py-3 pr-4">Perangkat &amp; Browser</th>
                  <th className="py-3 pr-4">Lokasi</th>
                  <th className="py-3">Sumber / Referer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVisitors.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                      Belum ada catatan kunjungan yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredVisitors.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTimeWIB(v.visited_at)}
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => handleCopyIp(v.id, v.ip_address)}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-emerald-950 hover:text-emerald-700"
                        >
                          <span>{v.ip_address}</span>
                          {copiedIpId === v.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3 text-slate-400" />
                          )}
                        </button>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-800">
                          {v.path}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-700">
                        <span className="font-semibold">{v.device_type}</span> · {v.browser}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {v.location || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="max-w-xs truncate py-3 text-xs text-slate-500">
                        {v.referer || <span className="text-slate-400">Langsung</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* Modal Edit Aspirasi (Khusus Admin) */}
      {editingSuggestion && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-3 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="edit-modal-title"
                className="font-display text-lg font-bold text-emerald-950"
              >
                Edit Aspirasi Anggota
              </h3>
              <button
                type="button"
                onClick={() => setEditingSuggestion(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup modal edit"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="edit-member-name"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Nama Lengkap
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {editMemberName.length}/{INPUT_LIMITS.MEMBER_NAME}
                  </span>
                </div>
                <input
                  id="edit-member-name"
                  type="text"
                  required
                  maxLength={INPUT_LIMITS.MEMBER_NAME}
                  value={editMemberName}
                  onChange={(e) => setEditMemberName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-base text-slate-900 outline-none focus:border-emerald-700 focus:bg-white sm:text-sm"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="edit-division"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Divisi
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {editDivision.length}/{INPUT_LIMITS.DIVISION}
                  </span>
                </div>
                <input
                  id="edit-division"
                  type="text"
                  required
                  list="cwu-division-list"
                  maxLength={INPUT_LIMITS.DIVISION}
                  value={editDivision}
                  onChange={(e) => setEditDivision(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-base text-slate-900 outline-none focus:border-emerald-700 focus:bg-white sm:text-sm"
                />
                <datalist id="cwu-division-list">
                  {CWU_DIVISIONS.filter((d) => d !== 'Lainnya').map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="edit-suggestion-text"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Saran Penggunaan Kas
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {editSuggestionText.length}/{INPUT_LIMITS.SUGGESTION_TEXT}
                  </span>
                </div>
                <textarea
                  id="edit-suggestion-text"
                  rows={4}
                  required
                  maxLength={INPUT_LIMITS.SUGGESTION_TEXT}
                  value={editSuggestionText}
                  onChange={(e) => setEditSuggestionText(e.target.value)}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-base text-slate-900 outline-none focus:border-emerald-700 focus:bg-white sm:text-sm"
                />
              </div>

              {editError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {editError}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditingSuggestion(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {savingEdit ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Aspirasi (Khusus Admin) */}
      {deletingSuggestion && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-3 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-xl sm:p-6">
            <h3
              id="delete-modal-title"
              className="font-display text-lg font-bold text-rose-800"
            >
              Hapus Aspirasi Secara Permanen?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Saran dari <strong>{deletingSuggestion.member_name}</strong> (
              {deletingSuggestion.division}) akan dihapus permanen dari database TiDB Cloud dan
              tidak dapat dikembalikan. Jika hanya ingin menyembunyikan dari halaman publik,
              gunakan tombol <strong>Hide</strong>.
            </p>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              &ldquo;{deletingSuggestion.suggestion_text}&rdquo;
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeletingSuggestion(null)}
                disabled={deletingSubmitting}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingSubmitting}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                <span>Ya, Hapus Permanen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
