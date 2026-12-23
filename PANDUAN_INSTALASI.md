# Panduan Instalasi DiLap-TiSu di Perangkat Lain

**DiLap-TiSu** *(Dokumentasi Lapangan Tiap Sudut)* adalah aplikasi web progresif (**PWA**) yang dapat dipasang langsung di HP Android, iPhone/iPad, tablet, maupun laptop/PC **tanpa Play Store atau App Store**, serta dapat digunakan secara **offline**.

---

## 1. Persiapan
Siapkan tautan (URL) aplikasi DiLap-TiSu yang sudah dipublikasikan (misalnya alamat GitHub Pages atau Vercel Anda).  
Anda juga bisa menyalinnya langsung dari dalam aplikasi melalui menu **Setelan → Panduan Instal**.

---

## 2. Cara Instal di HP / Tablet Android
1. Buka tautan aplikasi menggunakan **Google Chrome** atau **Microsoft Edge**.
   > Pastikan tidak dibuka di browser bawaan WhatsApp/Telegram (ketuk ikon titik tiga → **Buka di Chrome**).
2. Ketuk tombol **Pasang** di kanan atas aplikasi, atau ketuk menu **⋮** (titik tiga) di pojok kanan atas Chrome.
3. Pilih **Instal aplikasi** atau **Tambahkan ke layar utama**.
4. Ketuk **Instal** untuk mengonfirmasi.
5. Ikon **DiLap-TiSu** akan muncul di layar utama HP Anda dan dapat dijalankan tanpa koneksi internet.

---

## 3. Cara Instal di iPhone / iPad (iOS / iPadOS)
1. Buka tautan aplikasi wajib menggunakan browser **Safari**.
2. Ketuk tombol **Bagikan (Share)** *(ikon kotak dengan panah ke atas)* di bilah bawah/atas Safari.
3. Gulir ke bawah lalu pilih **Tambahkan ke Layar Utama (Add to Home Screen)**.
4. Ketuk **Tambah** di pojok kanan atas.
5. Aplikasi **DiLap-TiSu** siap dibuka layar penuh dari layar utama.

---

## 4. Cara Instal di Laptop / PC (Windows / Mac)
1. Buka tautan aplikasi menggunakan **Google Chrome** atau **Microsoft Edge**.
2. Klik ikon **Instal** di sisi kanan bilah alamat browser *(atau buka menu **⋮ → Simpan dan bagikan → Instal halaman sebagai aplikasi** di Chrome / **Apps → Install this site as an app** di Edge)*.
3. Klik **Instal**.
4. Aplikasi akan berjalan di jendela tersendiri dan tersedia di Start Menu / Desktop / Dock.

---

## 5. Menghubungkan Data di Perangkat Baru (Tanpa Login Google)
Agar master data satuan pendidikan langsung muncul dan arsip laporan tersimpan ke Google Drive yang sama:

1. Buka aplikasi **DiLap-TiSu** di perangkat baru.
2. Masuk ke menu **Setelan → Sinkronisasi Cloud (Database & Drive)**.
3. Masukkan:
   - **URL Web App Apps Script** *(yang berakhiran `/exec`, bukan `/dev`)*
   - **Kode Akses / PIN Tim** *(sesuai `ACCESS_CODE`)*
4. Klik **Uji Koneksi**.
5. Setelah berhasil terhubung, klik **Tarik Ulang Semua**.
6. *(Opsional)* Lengkapi **Profil Petugas**, **Kop Surat**, dan **Logo Perangkat Daerah** di menu **Setelan**, lalu klik **Simpan Semua Pengaturan**.

> **Tips Memindahkan Laporan Lama / Kop Surat / Logo:**  
> Di perangkat lama, buka **Setelan → Unduh Cadangan (JSON)** lalu kirim file tersebut ke perangkat baru. Di perangkat baru, buka **Setelan → Pulihkan Cadangan** agar riwayat kunjungan, foto, tanda tangan default, logo, dan format laporan langsung ikut pindah.

---

## 6. Pembaruan Aplikasi & Kendala Umum
- **Halaman masih versi lama?** Tutup aplikasi sepenuhnya lalu buka kembali saat terhubung internet agar pembaruan otomatis terpasang.
- **Data tidak langsung tersinkron?** Pastikan internet aktif, URL berakhiran `/exec`, dan kode akses sama persis (huruf besar/kecil berpengaruh).
- **Kamera / GPS tidak berfungsi?** Pastikan izin **Kamera** dan **Lokasi** disetel **Izinkan** pada pengaturan browser/HP.
- **Catatan penyimpanan lokal:** Jangan menghapus *"Data Situs / Site Data"* di pengaturan browser sebelum melakukan **Cadangan (JSON)** atau mengarsipkan laporan ke Google Drive.
