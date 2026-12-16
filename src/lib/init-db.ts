import mysql from 'mysql2/promise';
import { getDatabaseName, getPool, getServerConfigWithoutDb } from '@/lib/db';

const CREATE_TRANSACTIONS_SQL = `
CREATE TABLE IF NOT EXISTS \`transactions\` (
  \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`order_id\` VARCHAR(100) NOT NULL,
  \`treasurer_name\` VARCHAR(120) NOT NULL,
  \`amount\` DECIMAL(15, 2) NOT NULL,
  \`status\` ENUM('PENDING', 'SETTLEMENT', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
  \`qr_url\` TEXT NULL,
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`settled_at\` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uniq_order_id\` (\`order_id\`),
  KEY \`idx_transactions_status\` (\`status\`),
  KEY \`idx_transactions_created_at\` (\`created_at\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

const CREATE_SUGGESTIONS_SQL = `
CREATE TABLE IF NOT EXISTS \`suggestions\` (
  \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`member_name\` VARCHAR(120) NOT NULL,
  \`division\` VARCHAR(100) NOT NULL,
  \`suggestion_text\` TEXT NOT NULL,
  \`is_approved\` BOOLEAN NOT NULL DEFAULT FALSE,
  \`is_hidden\` BOOLEAN NOT NULL DEFAULT FALSE,
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_suggestions_division\` (\`division\`),
  KEY \`idx_suggestions_approved\` (\`is_approved\`),
  KEY \`idx_suggestions_hidden\` (\`is_hidden\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

const CREATE_FUND_SETTINGS_SQL = `
CREATE TABLE IF NOT EXISTS \`fund_settings\` (
  \`id\` INT NOT NULL DEFAULT 1,
  \`expected_total\` DECIMAL(15, 2) NOT NULL DEFAULT 1200000.00,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

const SEED_FUND_SETTINGS_SQL = `
INSERT INTO \`fund_settings\` (\`id\`, \`expected_total\`)
VALUES (1, 1200000.00)
ON DUPLICATE KEY UPDATE \`id\` = \`id\`;
`;

const CREATE_VISITOR_LOGS_SQL = `
CREATE TABLE IF NOT EXISTS \`visitor_logs\` (
  \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`ip_address\` VARCHAR(64) NOT NULL,
  \`path\` VARCHAR(160) NOT NULL,
  \`device_type\` VARCHAR(32) NOT NULL DEFAULT 'Desktop',
  \`browser\` VARCHAR(64) NOT NULL DEFAULT 'Unknown',
  \`user_agent\` VARCHAR(255) NOT NULL DEFAULT '',
  \`location\` VARCHAR(120) NULL DEFAULT NULL,
  \`referer\` VARCHAR(255) NULL DEFAULT NULL,
  \`visited_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_visitor_visited_at\` (\`visited_at\`),
  KEY \`idx_visitor_ip\` (\`ip_address\`),
  KEY \`idx_visitor_path\` (\`path\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

export async function initDatabase(): Promise<{ database: string }> {
  const dbName = getDatabaseName();
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error('Nama database TiDB hanya boleh berisi huruf, angka, dan underscore (_).');
  }

  // Pastikan database/folder finance_cwu tersedia jika user punya hak CREATE DATABASE
  const bootstrapConn = await mysql.createConnection(getServerConfigWithoutDb());
  try {
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } catch {
    // Jika user TiDB hanya memiliki hak pada database eksisting, lanjutkan ke pembuatan tabel
  } finally {
    await bootstrapConn.end();
  }

  const pool = getPool();
  await pool.query(CREATE_TRANSACTIONS_SQL);
  await pool.query(CREATE_SUGGESTIONS_SQL);
  try {
    await pool.query(
      'ALTER TABLE `suggestions` ADD COLUMN IF NOT EXISTS `is_hidden` BOOLEAN NOT NULL DEFAULT FALSE'
    );
  } catch {
    // Abaikan jika kolom sudah ada atau dialect tidak mendukung IF NOT EXISTS
  }
  await pool.query(CREATE_FUND_SETTINGS_SQL);
  await pool.query(SEED_FUND_SETTINGS_SQL);
  await pool.query(CREATE_VISITOR_LOGS_SQL);

  return { database: dbName };
}

let initPromise: Promise<void> | null = null;

export async function ensureDbInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = initDatabase()
      .then(() => undefined)
      .catch((err) => {
        initPromise = null;
        throw err;
      });
  }
  return initPromise;
}
