# DokuLap — Dokumentasi Lapangan PAUD & Nonformal

Aplikasi web progresif (PWA) offline-first untuk mendokumentasikan kunjungan lapangan satuan pendidikan **PAUD & Nonformal** (**TK, KB, SPS, TPA, PKBM, SKB**).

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

## Deploy ke GitHub & Vercel

1. **Push ke GitHub**:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: DokuLap PAUD & Nonformal"
   git branch -M main
   git remote add origin https://github.com/<username>/<repo>.git
   git push -u origin main
   ```
2. **Deploy di Vercel**:
   - Buka [vercel.com](https://vercel.com) → **Add New Project** → pilih repository GitHub Anda.
   - Framework preset otomatis terdeteksi sebagai **Vite** (konfigurasi lengkap sudah tersedia di `vercel.json`).
   - Tidak ada environment variable wajib yang perlu diisi (seluruh fitur berjalan client-side & offline-first).
   - Klik **Deploy**.
