import type { FundSummary } from '@/lib/types';

export const CWU_DIVISIONS = [
  'BPH (Badan Pengurus Harian)',
  'Divisi Kewirausahaan & Bisnis',
  'Divisi PSDM / Leadership & Mentoring',
  'Divisi Inovasi & Pengembangan Produk',
  'Divisi Humas, Networking & Kemitraan',
  'Divisi Media, Kreatif & Publikasi',
  'Anggota Umum CWU',
  'Lainnya',
] as const;

export interface TreasurerPreset {
  label: string;
  treasurerName: string;
  amount: number;
  note: string;
}

export const TREASURER_PRESETS: TreasurerPreset[] = [
  {
    label: 'Hikmah',
    treasurerName: 'Hikmah',
    amount: 700000,
    note: 'Sisa Kas Bendahara 1',
  },
  {
    label: 'Rica',
    treasurerName: 'Rica',
    amount: 150000,
    note: 'Sisa Kas Bendahara 2',
  },
];

export const ASPIRATION_DISCLAIMER =
  'Aspirasi ini bersifat menampung saran anggota. Keputusan akhir penggunaan dana sisa kas sepenuhnya menjadi wewenang Admin/Pengurus CWU.';

export function buildFundSummary(collectedTotal: number, expectedTotal: number): FundSummary {
  const safeCollected = Number.isFinite(collectedTotal) ? collectedTotal : 0;
  const safeExpected = Number.isFinite(expectedTotal) ? expectedTotal : 1200000;
  const shortfall = Math.max(0, safeExpected - safeCollected);
  const surplus = Math.max(0, safeCollected - safeExpected);
  const progressPercent =
    safeExpected > 0
      ? Math.min(100, Math.round((safeCollected / safeExpected) * 100))
      : 100;

  return {
    collectedTotal: safeCollected,
    expectedTotal: safeExpected,
    shortfall,
    surplus,
    progressPercent,
    updatedAt: new Date().toISOString(),
  };
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDateTimeWIB(input: string | Date | null | undefined): string {
  if (!input) return '-';
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date) + ' WIB'
  );
}
