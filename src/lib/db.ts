import mysql, { type Pool, type PoolOptions } from 'mysql2/promise';

export class DbNotConfiguredError extends Error {
  constructor(
    message = process.env.NODE_ENV === 'production'
      ? 'Layanan database sedang tidak tersedia. Hubungi pengurus CWU.'
      : 'Konfigurasi TiDB Cloud belum lengkap. Isi variabel koneksi TiDB di .env.local.'
  ) {
    super(message);
    this.name = 'DbNotConfiguredError';
  }
}

export function getDatabaseName(): string {
  return (process.env.TIDB_DATABASE || 'finance_cwu').trim();
}

export function isDbConfigured(): boolean {
  return Boolean(
    process.env.TIDB_HOST?.trim() &&
      process.env.TIDB_USER?.trim() &&
      process.env.TIDB_PASSWORD !== undefined &&
      process.env.TIDB_PASSWORD !== '' &&
      getDatabaseName()
  );
}

export function getServerConfigWithoutDb(): PoolOptions {
  if (!isDbConfigured()) {
    throw new DbNotConfiguredError();
  }

  return {
    host: process.env.TIDB_HOST!.trim(),
    port: Number(process.env.TIDB_PORT || 4000),
    user: process.env.TIDB_USER!.trim(),
    password: process.env.TIDB_PASSWORD!,
    ssl: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
    },
    decimalNumbers: true,
    timezone: '+00:00',
  };
}

const globalForDb = globalThis as typeof globalThis & {
  __cwuTidbPool?: Pool;
};

export function getPool(): Pool {
  if (!isDbConfigured()) {
    throw new DbNotConfiguredError();
  }

  if (!globalForDb.__cwuTidbPool) {
    globalForDb.__cwuTidbPool = mysql.createPool({
      ...getServerConfigWithoutDb(),
      database: getDatabaseName(),
      waitForConnections: true,
      connectionLimit: 10,
      maxIdle: 5,
      idleTimeout: 60000,
      enableKeepAlive: true,
    });
  }

  return globalForDb.__cwuTidbPool;
}
