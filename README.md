# DiLap-TiSu — Dokumentasi Lapangan Tiap Sudut

Aplikasi web progresif (PWA) offline-first untuk mendokumentasikan kunjungan lapangan satuan pendidikan **PAUD & Nonformal** (**TK, KB, SPS, TPA, PKBM, SKB**).

Rancangan database lintas perangkat tanpa login Google tersedia di [`RANCANGAN_DATABASE.md`](./RANCANGAN_DATABASE.md), dan panduan setup **Google Sheets + Apps Script + Google Drive** siap pakai ada di [`google-apps-script/PANDUAN_SETUP.md`](./google-apps-script/PANDUAN_SETUP.md).

## Fitur Utama

- **Offline-First (IndexedDB)**: Seluruh data satuan, kunjungan, foto terkompresi, tanda tangan digital, dan logo daerah tersimpan lokal di perangkat.
- **Impor Excel Dapodik**: Mengenali otomatis file `.xlsx`, `.xls`, dan `.csv` jenjang TK, KB, SPS, TPA, PKBM, dan SKB.
- **Laporan PDF Format Dinas**: Kop surat resmi dengan logo perangkat daerah, alamat, no. telp, laman & email dalam 1 baris, 1 garis tebal, opsi nomor surat aktif/nonaktif, dan **poin pertama (Bagian A): Dasar Kegiatan / Kunjungan (Sub Kegiatan & Nomor Surat Tugas)**.
- **Input Lapangan Cepat**: Dikte suara Bahasa Indonesia, kamera/galeri dengan kompresi & watermark otomatis, verifikasi GPS, dan tanda tangan digital langsung di layar.
- **Dasbor Visual Oval**: Grafik batang oval vertikal, oval horizontal, dan diagram cincin oval interaktif.
- **Tema Terang & Gelap**: Perpaduan elegan **Biru Royal & Oranye** untuk kenyamanan penggunaan di smartphone maupun desktop.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Aplikasi berjalan di `http://localhost:3000`.

## Build Produksi

```bash
npm run lint
npm run build
npm run preview
```

## Deploy ke GitHub Pages

Aplikasi sudah dilengkapi workflow otomatis `.github/workflows/deploy.yml` dan konfigurasi path relatif (`base: './'`) agar tidak tampil halaman putih di subpath GitHub Pages (`https://<username>.github.io/<repo>/`).

1. **Push ke GitHub** (pastikan branch `main`):
   ```bash
   git add .
   git commit -m "Fix GitHub Pages deploy (relative base & Actions workflow)"
   git push origin main
   ```
2. **Aktifkan GitHub Pages via GitHub Actions**:
   - Buka repository di GitHub → **Settings** → **Pages**.
   - Pada bagian **Build and deployment → Source**, pilih **GitHub Actions** (jangan pilih *Deploy from a branch*, karena browser tidak bisa menjalankan file TypeScript/TSX secara langsung).
   - Buka tab **Actions**, tunggu workflow **Deploy to GitHub Pages** selesai hijau, lalu buka URL GitHub Pages yang muncul.

## Deploy ke Vercel

- Buka [vercel.com](https://vercel.com) → **Add New Project** → pilih repository GitHub Anda.
- Framework preset otomatis terdeteksi sebagai **Vite** (konfigurasi lengkap sudah tersedia di `vercel.json`).
- Tidak ada environment variable wajib yang perlu diisi (seluruh fitur berjalan client-side & offline-first).
- Klik **Deploy**.

