# Rancangan Database Lintas Perangkat — DiLap-TiSu

Dokumen ini merancang arsitektur penyimpanan data **satuan pendidikan** (dan laporan kunjungan) pada **DiLap-TiSu (Dokumentasi Lapangan Tiap Sudut)** agar dapat diakses dari perangkat mana pun **tanpa wajib login akun Google**, sambil tetap mempertahankan mode **offline-first**.

---

## 1. Gambaran Arsitektur (Offline-First + Sinkronisasi Cloud)

```
┌──────────────────────────────────────────┐
│  Perangkat Lapangan (HP / Tablet / PC)   │
│  DiLap-TiSu PWA                          │
│  ┌────────────────────────────────────┐  │
│  │ IndexedDB Lokal (Sumber Kerja)     │  │  ← Tetap cepat & bisa dipakai tanpa sinyal
│  │ • schools   • visits   • settings  │  │
│  │ • sync_queue (antrean perubahan)   │  │
│  └───────────────┬────────────────────┘  │
└──────────────────┼───────────────────────┘
                   │ HTTPS + Header Kode Akses / Token Tim
                   ▼
┌──────────────────────────────────────────┐
│  API Lapisan Tengah (Serverless / Node)  │
│  • Validasi Kode Ruang / PIN Dinas       │
│  • Rate limit & sanitasi input           │
│  • Endpoint CRUD / Sync inkremental      │
└──────────────────┬───────────────────────┘
                   ▼
┌──────────────────────────────────────────┐
│  Database Cloud (Terpusat)               │
│  • Tabel: satuan_pendidikan              │
│  • Tabel: kunjungan & evaluasi           │
│  • Tabel: pengaturan_kop                 │
│  • Penyimpanan File (opsional): Foto     │
└──────────────────────────────────────────┘
```

---

## 2. Pilihan Teknologi Backend (Tanpa Login Google)

| Opsi | Cocok Untuk | Kelebihan | Hal yang Perlu Disiapkan |
| :--- | :--- | :--- | :--- |
| **A. Supabase (PostgreSQL + Storage)** *(Direkomendasikan)* | Deploy di **GitHub + Vercel** | Gratis mulai dari skala dinas, mendukung REST API langsung, tabel relasional untuk NPSN unik, penyimpanan foto terpisah (Storage), dan autentikasi ringan (PIN/email/kode ruang via Edge Function). | Buat project Supabase + simpan URL & key di environment variable server/Vercel. |
| **B. Cloudflare D1 (SQLite) + Workers** | Deploy statis **GitHub Pages / Cloudflare** | Sangat cepat, kuota gratis besar, tanpa login Google, cukup 1 Worker REST API dengan header `X-Access-Code`. | Deploy 1 file Cloudflare Worker + database D1. |
| **C. Express (`server.ts`) + PostgreSQL** | Hosting VPS / Cloud SQL / Railway | Kontrol penuh 100%, tidak tergantung vendor, mudah ditambah RBAC admin dinas. | Server Node.js + database PostgreSQL aktif. |
| **D. Google Sheets + Apps Script Web App** | Dinas kecil tanpa server | Tidak perlu bayar hosting, data satuan pendidikan langsung bisa diedit di spreadsheet seperti Excel Dapodik. | Deploy Web App Apps Script (batas ukuran foto; cocok khusus master **data satuan pendidikan**). |

---

## 3. Rancangan Skema Database Minimal

### A. `workspaces` (Ruang Kerja / Unit Dinas)
Digunakan sebagai pengganti login Google. Cukup masukkan **Kode Instansi + PIN** satu kali per perangkat.
- `id` (UUID, PK)
- `kode_ruang` (string, unik, mis. `DISDIK-PAUD-2026`)
- `pin_hash` (string, hash bcrypt/argon2 — **jangan** simpan PIN polos)
- `nama_instansi` (string)
- `updated_at` (timestamp)

### B. `schools` (Data Satuan Pendidikan — TK/KB/SPS/TPA/PKBM/SKB)
- `id` (UUID, PK)
- `workspace_id` (UUID, FK → `workspaces.id`)
- `npsn` (string, indeks unik per `workspace_id`)
- `nama` (string)
- `bentuk_pendidikan` (`TK` | `KB` | `SPS` | `TPA` | `PKBM` | `SKB`)
- `status_sekolah` (string)
- `alamat`, `desa_kelurahan`, `kecamatan`, `kabupaten_kota`, `provinsi` (string)
- `kepala_sekolah`, `nip_kepala_sekolah`, `akreditasi`, `telepon`, `email` (string)
- `lintang`, `bujur` (double, opsional untuk validasi radius GPS)
- `sumber_data` (`dapodik` | `manual`)
- `is_deleted` (boolean — *soft delete* agar penghapusan ikut tersinkron ke perangkat lain)
- `updated_at` (timestamp server)

### C. `visits` (Opsional tahap 2 — Laporan Kunjungan)
- `id` (UUID, PK)
- `workspace_id` (UUID, FK)
- `school_id` (UUID, FK → `schools.id`)
- `nomor_laporan`, `sub_kegiatan`, `nomor_surat_tugas` (string)
- `jenis_kunjungan`, `tanggal_kunjungan`, `waktu_kunjungan`
- `petugas_nama`, `petugas_nip`, `petugas_jabatan`
- `lokasi_gps` (JSON: lat, lng, accuracy, distance)
- `evaluasi_items` (JSON array)
- `temuan_utama`, `rekomendasi`, `rencana_tindak_lanjut`, `target_tindak_lanjut`
- `photo_urls` (array URL object storage — **jangan** simpan base64 besar di database)
- `ttd_kepsek_url`, `ttd_petugas_url` (URL/PNG terkompresi)
- `status` (`draft` | `selesai`)
- `is_deleted` (boolean)
- `updated_at` (timestamp server)

---

## 4. Alur Sinkronisasi Offline-First

1. **Aktivasi Perangkat (Sekali Saja)**:
   - Pengguna membuka menu **Setelan → Sinkronisasi Tim**.
   - Memasukkan **Kode Instansi** dan **PIN** → server memvalidasi lalu mengembalikan token sesi perangkat yang disimpan aman di perangkat (bukan login Google).
2. **Saat Ada Perubahan Offline**:
   - Aplikasi tetap menulis langsung ke **IndexedDB** lokal sehingga input cepat di lokasi tanpa sinyal.
   - Setiap tambah/ubah/impor Excel/hapus ikut dicatat ke tabel antrean lokal `sync_queue` (`entity`, `record_id`, `action`, `updated_at`).
3. **Saat Koneksi Online Kembali (Push → Pull)**:
   - **Push**: Kirim perubahan dari `sync_queue` ke API server secara batch (khusus `schools` bisa *upsert* massal berdasarkan `workspace_id + npsn`).
   - **Pull**: Ambil seluruh data dari server yang memiliki `updated_at > last_synced_at` (sinkronisasi inkremental sehingga hemat kuota).
   - **Resolusi Konflik**: Gunakan **Last-Write-Wins** berbasis `updated_at` dari jam server agar perubahan terbaru di perangkat mana pun menang konsisten.
   - Simpan `last_synced_at` baru dan perbarui tampilan otomatis.

---

## 5. Endpoint API Minimal

- `POST /api/workspace/join` — Validasi `kode_ruang` + `pin`, terbitkan token perangkat.
- `GET  /api/sync?since=<ISO_TIMESTAMP>` — Tarik perubahan `schools` (dan `visits`/`settings`) sejak sinkronisasi terakhir.
- `POST /api/schools/batch` — Simpan/update massal hasil impor Excel Dapodik (kunci unik: `npsn`).
- `DELETE /api/schools/:id` — Tandai `is_deleted = true` agar sinkron ke perangkat lain.
- `POST /api/visits/batch` *(tahap 2)* — Sinkronisasi laporan kunjungan.

---

## 6. Prinsip Keamanan Tanpa Login Google

- **Jangan membuka database langsung ke publik tanpa kredensial.** Selalu lindungi dengan minimal **Kode Instansi + PIN** yang diverifikasi di sisi server (hash PIN, bukan teks biasa).
- **Token di Header (`Authorization: Bearer <token>`):** API menolak permintaan tanpa token valid atau lintas `workspace_id`.
- **Rate Limiting:** Batasi percobaan salah PIN (mis. maks. 5 kali/menit) untuk mencegah tebakan brute-force.
- **Kunci Rahasia Server:** Koneksi database dan API key privat disimpan di environment variable server (`process.env`), tidak pernah ditulis di kode frontend React.
- **Soft Delete:** Gunakan `is_deleted = true` daripada `DELETE` fisik langsung agar perangkat yang sedang offline tidak mengunggah ulang data yang sudah dihapus.

---

## 7. Tahapan Implementasi yang Disarankan

1. **Tahap 1 (Database Master Satuan Pendidikan)**: Fokus sinkronisasi tabel `schools` + impor Excel Dapodik bersama menggunakan **Kode Instansi + PIN** (sangat ringan, cepat, hemat kuota).
2. **Tahap 2 (Laporan Kunjungan & Teks Evaluasi)**: Tambahkan sinkronisasi `visits` dan `pengaturan_kop`.
3. **Tahap 3 (Foto Bukti)**: Simpan foto terkompresi ke Object Storage (Supabase Storage / Cloudflare R2) dan simpan URL-nya di database.
