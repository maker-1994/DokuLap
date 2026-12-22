# Panduan Setup Google Sheets & Google Drive (Tanpa Login Google di Aplikasi)

Dengan **Google Apps Script Web App**, petugas lapangan cukup membuka **DiLap-TiSu** di HP/laptop mana pun tanpa perlu login akun Google.

---

## Langkah 1 — Buat Google Sheet Baru
1. Buka [Google Sheets](https://sheets.new) menggunakan akun admin dinas/pribadi Anda.
2. Beri nama spreadsheet, misalnya: **`Database DiLap-TiSu PAUD & Nonformal`**.

## Langkah 2 — Tempel Kode `Code.gs`
1. Di menu Google Sheet, klik **Ekstensi → Apps Script**.
2. Hapus isi `Code.gs` bawaan, lalu salin dan tempel seluruh isi file **`google-apps-script/Code.gs`** dari repository ini.
3. Klik ikon **Simpan (Ctrl+S)**.

## Langkah 3 — Jalankan Setup Awal (Membuat Tab & Folder Drive)
1. Pada dropdown fungsi di toolbar atas Apps Script, pilih **`setupDiLapTiSu`**.
2. Klik **Jalankan (Run)**.
3. Saat diminta izin akses Google Sheets & Google Drive, klik **Tinjau izin → pilih akun Anda → Lanjutan → Buka project → Izinkan**.
4. Otomatis akan terbuat:
   - Tab **`Master_Satuan`** (menyimpan seluruh satuan pendidikan TK/KB/SPS/TPA/PKBM/SKB)
   - Tab **`Log_Arsip_Laporan`** (catatan riwayat arsip + link folder Drive & link PDF)
   - Folder Google Drive **`DiLap-TiSu - Arsip Dokumentasi`**

## Langkah 4 — Ganti Kode Akses / PIN Tim
1. Di Apps Script, klik **Setelan Proyek** (ikon roda gigi di kiri).
2. Gulir ke **Properti skrip → Edit properti skrip**.
3. Ubah nilai **`ACCESS_CODE`** menjadi kode rahasia tim Anda (misalnya: `DISDIK-PAUD-7421`), lalu klik **Simpan properti skrip**.

## Langkah 5 — Deploy sebagai Web App
1. Klik **Terapkan (Deploy) → Deployment baru**.
2. Klik ikon roda gigi di samping *Pilih jenis* → pilih **Aplikasi web (Web app)**.
3. Isi:
   - **Jalankan sebagai:** `Saya (Me)`
   - **Yang memiliki akses:** `Siapa saja (Anyone)` *(wajib agar HP lapangan tidak perlu login akun Google; keamanan tetap dijaga oleh `ACCESS_CODE`)*
4. Klik **Terapkan (Deploy)** dan salin **URL Aplikasi web** (berakhiran `/exec`).

## Langkah 6 — Hubungkan di Aplikasi DiLap-TiSu
1. Buka **DiLap-TiSu → Setelan → Sinkronisasi Cloud (Google Sheets & Drive)**.
2. Masukkan **URL Web App** dan **Kode Akses / PIN Tim**.
3. Klik **Uji Koneksi**, lalu **Sinkronkan Satuan Sekarang**.
4. Setiap perangkat lain yang diisi URL + Kode Akses yang sama akan otomatis menerima seluruh master data satuan pendidikan dan dapat langsung mengarsipkan PDF serta foto bukti ke folder Google Drive yang rapi (`Tahun-Bulan / Tanggal_NamaSekolah_NPSN`).
