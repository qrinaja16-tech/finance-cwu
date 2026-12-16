-- Skema Database TiDB Cloud untuk CWU (Club Wirausaha UNUJA)
-- Folder / Database: finance_cwu

CREATE DATABASE IF NOT EXISTS `finance_cwu`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `finance_cwu`;

-- 1. Tabel transaksi penyetoran sisa kas via Midtrans Core API (QRIS)
CREATE TABLE IF NOT EXISTS `transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` VARCHAR(100) NOT NULL,
  `treasurer_name` VARCHAR(120) NOT NULL,
  `amount` DECIMAL(15, 2) NOT NULL,
  `status` ENUM('PENDING', 'SETTLEMENT', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
  `qr_url` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `settled_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_order_id` (`order_id`),
  KEY `idx_transactions_status` (`status`),
  KEY `idx_transactions_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel aspirasi / saran penggunaan sisa kas dari anggota CWU
CREATE TABLE IF NOT EXISTS `suggestions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `member_name` VARCHAR(120) NOT NULL,
  `division` VARCHAR(100) NOT NULL,
  `suggestion_text` TEXT NOT NULL,
  `is_approved` BOOLEAN NOT NULL DEFAULT FALSE,
  `is_hidden` BOOLEAN NOT NULL DEFAULT FALSE,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_suggestions_division` (`division`),
  KEY `idx_suggestions_approved` (`is_approved`),
  KEY `idx_suggestions_hidden` (`is_hidden`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `suggestions`
  ADD COLUMN IF NOT EXISTS `is_hidden` BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Tabel pengaturan target sisa kas
CREATE TABLE IF NOT EXISTS `fund_settings` (
  `id` INT NOT NULL DEFAULT 1,
  `expected_total` DECIMAL(15, 2) NOT NULL DEFAULT 1200000.00,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Inisialisasi nilai default expected_total = Rp 1.200.000
INSERT INTO `fund_settings` (`id`, `expected_total`)
VALUES (1, 1200000.00)
ON DUPLICATE KEY UPDATE `id` = `id`;

-- 4. Tabel log kunjungan & alamat IP pengunjung
CREATE TABLE IF NOT EXISTS `visitor_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ip_address` VARCHAR(64) NOT NULL,
  `path` VARCHAR(160) NOT NULL,
  `device_type` VARCHAR(32) NOT NULL DEFAULT 'Desktop',
  `browser` VARCHAR(64) NOT NULL DEFAULT 'Unknown',
  `user_agent` VARCHAR(255) NOT NULL DEFAULT '',
  `location` VARCHAR(120) NULL DEFAULT NULL,
  `referer` VARCHAR(255) NULL DEFAULT NULL,
  `visited_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_visitor_visited_at` (`visited_at`),
  KEY `idx_visitor_ip` (`ip_address`),
  KEY `idx_visitor_path` (`path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
