import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { buildFundSummary } from '@/lib/constants';
import { getPool } from '@/lib/db';
import { ensureDbInitialized } from '@/lib/init-db';
import type {
  AdminOverviewData,
  FundSummary,
  SuggestionRecord,
  TransactionRecord,
  TransactionStatus,
  VisitorLogRecord,
} from '@/lib/types';

interface SumRow extends RowDataPacket {
  collected_total: number | string;
}

interface SettingRow extends RowDataPacket {
  expected_total: number | string;
}

interface SuggestionRow extends RowDataPacket {
  id: number;
  member_name: string;
  division: string;
  suggestion_text: string;
  is_approved: number | boolean;
  is_hidden?: number | boolean;
  created_at: string | Date;
}

interface TransactionRow extends RowDataPacket {
  id: number;
  order_id: string;
  treasurer_name: string;
  amount: number | string;
  status: TransactionStatus;
  qr_url: string | null;
  created_at: string | Date;
  settled_at: string | Date | null;
}

interface VisitorRow extends RowDataPacket {
  id: number;
  ip_address: string;
  path: string;
  device_type: string;
  browser: string;
  user_agent: string;
  location: string | null;
  referer: string | null;
  visited_at: string | Date;
}

interface VisitorStatsRow extends RowDataPacket {
  total_visits: number | string;
  unique_ips: number | string;
  visits_24h: number | string;
}

function isMissingSchemaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  const errno = (err as { errno?: number }).errno;
  return (
    code === 'ER_NO_SUCH_TABLE' ||
    code === 'ER_BAD_DB_ERROR' ||
    code === 'ER_BAD_FIELD_ERROR' ||
    errno === 1146 ||
    errno === 1049 ||
    errno === 1054
  );
}

/**
 * Jalankan query langsung ke TiDB pool tanpa round-trip inisialisasi berulang.
 * Hanya memanggil ensureDbInitialized() bila tabel/database belum ada.
 */
export async function withAutoInit<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (isMissingSchemaError(err)) {
      await ensureDbInitialized();
      return await operation();
    }
    throw err;
  }
}

export function serializeSuggestion(row: SuggestionRow): SuggestionRecord {
  return {
    id: Number(row.id),
    member_name: row.member_name,
    division: row.division,
    suggestion_text: row.suggestion_text,
    is_approved: Boolean(row.is_approved),
    is_hidden: Boolean(row.is_hidden),
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

export function serializeTransaction(row: TransactionRow): TransactionRecord {
  return {
    id: Number(row.id),
    order_id: row.order_id,
    treasurer_name: row.treasurer_name,
    amount: Number(row.amount),
    status: row.status,
    qr_url: row.qr_url,
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    settled_at: row.settled_at
      ? row.settled_at instanceof Date
        ? row.settled_at.toISOString()
        : String(row.settled_at)
      : null,
  };
}

export async function getFundSummary(): Promise<FundSummary> {
  return withAutoInit(async () => {
    const pool = getPool();
    const [[sumRows], [settingRows]] = await Promise.all([
      pool.query<SumRow[]>(
        "SELECT COALESCE(SUM(amount), 0) AS collected_total FROM transactions WHERE status = 'SETTLEMENT'"
      ),
      pool.query<SettingRow[]>('SELECT expected_total FROM fund_settings WHERE id = 1 LIMIT 1'),
    ]);

    const collectedTotal = Number(sumRows[0]?.collected_total ?? 0);
    const expectedTotal = Number(settingRows[0]?.expected_total ?? 1200000);
    return buildFundSummary(collectedTotal, expectedTotal);
  });
}

export async function getSuggestions(division?: string): Promise<SuggestionRecord[]> {
  return withAutoInit(async () => {
    const pool = getPool();
    const trimmed = division?.trim();

    if (trimmed && trimmed !== 'Semua') {
      const [rows] = await pool.query<SuggestionRow[]>(
        'SELECT id, member_name, division, suggestion_text, is_approved, is_hidden, created_at FROM suggestions WHERE is_hidden = FALSE AND division = ? ORDER BY created_at DESC, id DESC',
        [trimmed]
      );
      return rows.map(serializeSuggestion);
    }

    const [rows] = await pool.query<SuggestionRow[]>(
      'SELECT id, member_name, division, suggestion_text, is_approved, is_hidden, created_at FROM suggestions WHERE is_hidden = FALSE ORDER BY created_at DESC, id DESC'
    );
    return rows.map(serializeSuggestion);
  });
}

export function serializeVisitorLog(row: VisitorRow): VisitorLogRecord {
  return {
    id: Number(row.id),
    ip_address: row.ip_address,
    path: row.path,
    device_type: row.device_type,
    browser: row.browser,
    user_agent: row.user_agent,
    location: row.location,
    referer: row.referer,
    visited_at:
      row.visited_at instanceof Date ? row.visited_at.toISOString() : String(row.visited_at),
  };
}

const VISITOR_PURGE_INTERVAL_MS = 30 * 60 * 1000; // 30 menit
const globalForVisitorPurge = globalThis as typeof globalThis & {
  __cwuLastVisitorPurgeAt?: number;
};

/**
 * Menghapus log kunjungan yang lebih lama dari 7 hari (1 minggu) secara otomatis dari TiDB Cloud.
 */
export async function purgeExpiredVisitorLogs(force = false): Promise<number> {
  const now = Date.now();
  const lastPurge = globalForVisitorPurge.__cwuLastVisitorPurgeAt ?? 0;

  if (!force && now - lastPurge < VISITOR_PURGE_INTERVAL_MS) {
    return 0;
  }

  globalForVisitorPurge.__cwuLastVisitorPurgeAt = now;
  return withAutoInit(async () => {
    const pool = getPool();
    const [res] = await pool.query<ResultSetHeader>(
      'DELETE FROM visitor_logs WHERE visited_at < NOW() - INTERVAL 7 DAY'
    );
    return Number(res.affectedRows ?? 0);
  });
}

export async function getAdminOverview(): Promise<AdminOverviewData> {
  await purgeExpiredVisitorLogs(true).catch(() => 0);

  return withAutoInit(async () => {
    const pool = getPool();
    const [[txRows], [sugRows], [settingRows], [visitorRows], [visitorStatsRows]] =
      await Promise.all([
        pool.query<TransactionRow[]>(
          'SELECT id, order_id, treasurer_name, amount, status, qr_url, created_at, settled_at FROM transactions ORDER BY created_at DESC, id DESC'
        ),
        pool.query<SuggestionRow[]>(
          'SELECT id, member_name, division, suggestion_text, is_approved, is_hidden, created_at FROM suggestions ORDER BY is_approved DESC, created_at DESC, id DESC'
        ),
        pool.query<SettingRow[]>('SELECT expected_total FROM fund_settings WHERE id = 1 LIMIT 1'),
        pool.query<VisitorRow[]>(
          'SELECT id, ip_address, path, device_type, browser, user_agent, location, referer, visited_at FROM visitor_logs WHERE visited_at >= NOW() - INTERVAL 7 DAY ORDER BY visited_at DESC, id DESC LIMIT 100'
        ),
        pool.query<VisitorStatsRow[]>(
          'SELECT COUNT(*) AS total_visits, COUNT(DISTINCT ip_address) AS unique_ips, COALESCE(SUM(CASE WHEN visited_at >= NOW() - INTERVAL 1 DAY THEN 1 ELSE 0 END), 0) AS visits_24h FROM visitor_logs WHERE visited_at >= NOW() - INTERVAL 7 DAY'
        ),
      ]);

    const transactions = txRows.map(serializeTransaction);
    const suggestions = sugRows.map(serializeSuggestion);
    const visitors = visitorRows.map(serializeVisitorLog);
    const statsRow = visitorStatsRows[0];
    const expectedTotal = Number(settingRows[0]?.expected_total ?? 1200000);
    const collectedTotal = transactions.reduce(
      (acc, tx) => (tx.status === 'SETTLEMENT' ? acc + tx.amount : acc),
      0
    );

    return {
      summary: buildFundSummary(collectedTotal, expectedTotal),
      transactions,
      suggestions,
      expected_total: expectedTotal,
      visitors,
      visitorStats: {
        totalVisits: Number(statsRow?.total_visits ?? 0),
        uniqueIps: Number(statsRow?.unique_ips ?? 0),
        visits24h: Number(statsRow?.visits_24h ?? 0),
      },
    };
  });
}
