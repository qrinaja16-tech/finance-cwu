# finance-cwu

Sistem Transparansi, Aspirasi Anggota, dan Penyetoran Sisa Kas Organisasi **CWU (Club Wirausaha UNUJA — Universitas Nurul Jadid)**.

## Fitur Utama

- **Halaman Publik (`/`)**: Menampilkan agregat **Dana Kas Tersedia (Terkumpul)** & **Kekurangan / Selisih Kas** secara transparan tanpa mengekspos rincian per individu, dilengkapi **Form Aspirasi Penggunaan Kas** dan daftar masukan anggota.
- **Portal Bendahara (`/setor`)**: Terproteksi PIN dengan pilihan nominal preset/custom dan integrasi **Midtrans Core API (QRIS)** secara langsung beserta countdown dan verifikasi status.
- **Dashboard Admin (`/admin`)**: Terproteksi PIN Admin untuk audit log transaksi penyetoran, pengaturan `expected_total`, dan penetapan persetujuan aspirasi anggota.

## Tech Stack

- **Framework:** Next.js (App Router), TypeScript, Tailwind CSS
- **Database:** TiDB Cloud (MySQL compatible via `mysql2` dengan SSL/TLS `TLSv1.2+`)
- **Payment Gateway:** Midtrans Core API (`/v2/charge` QRIS + HTTP Notification Webhook `SHA-512`)

## Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env.local` dan lengkapi kredensial TiDB Cloud, Midtrans, PIN, serta `SESSION_SECRET`:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependensi dan inisialisasi database `finance_cwu`:
   ```bash
   npm install
   npm run db:init
   ```
3. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
4. Arahkan **Payment Notification URL** di Midtrans Dashboard ke:
   `https://finance-cwu.vercel.app/api/payment/webhook`
