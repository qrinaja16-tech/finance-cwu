import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined || process.env[key] === '') {
      process.env[key] = value;
    }
  }
}

async function main() {
  const rootDir = process.cwd();
  loadEnvFile(path.join(rootDir, '.env.local'));
  loadEnvFile(path.join(rootDir, '.env'));

  const host = process.env.TIDB_HOST?.trim();
  const port = Number(process.env.TIDB_PORT || 4000);
  const user = process.env.TIDB_USER?.trim();
  const password = process.env.TIDB_PASSWORD;
  const database = (process.env.TIDB_DATABASE || 'finance_cwu').trim();

  if (!host || !user || password === undefined || password === '') {
    console.error(
      'Error: TIDB_HOST, TIDB_USER, dan TIDB_PASSWORD wajib diisi di .env.local sebelum menjalankan db:init.'
    );
    process.exit(1);
  }

  if (!/^[a-zA-Z0-9_]+$/.test(database)) {
    console.error('Error: TIDB_DATABASE hanya boleh berisi huruf, angka, dan underscore (_).');
    process.exit(1);
  }

  const tlsConfig = {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
  };

  console.log(`Menghubungkan ke TiDB Cloud (${host}:${port})...`);
  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    ssl: tlsConfig,
    multipleStatements: true,
  });

  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await conn.query(`USE \`${database}\`;`);

    const schemaPath = path.join(rootDir, 'schema.sql');
    const rawSql = fs.readFileSync(schemaPath, 'utf8');
    // Jalankan tabel & seed pada database target dari env
    const sanitizedSql = rawSql
      .replace(/CREATE DATABASE IF NOT EXISTS[\s\S]*?;/i, '')
      .replace(/USE\s+`?finance_cwu`?\s*;/i, '');

    await conn.query(sanitizedSql);
    console.log(`Sukses! Database '${database}' dan seluruh tabel CWU berhasil diinisialisasi.`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Gagal menginisialisasi TiDB Cloud:', err.message);
  process.exit(1);
});
