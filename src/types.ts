export type VisitType =
  | 'Monitoring Pembelajaran'
  | 'Verifikasi Sarana Prasarana'
  | 'Evaluasi Sarana Prasarana'
  | 'Supervisi Kelembagaan'
  | 'Lainnya';

export type JenjangPAUD = 'TK' | 'KB' | 'SPS' | 'TPA' | 'PKBM' | 'SKB';

export const JENJANG_OPTIONS: JenjangPAUD[] = ['TK', 'KB', 'SPS', 'TPA', 'PKBM', 'SKB'];

export type EvaluationStatus = 'Baik' | 'Perlu Perbaikan' | 'Kritis' | 'N/A';

export type VisitRecordStatus = 'draft' | 'selesai';

export interface School {
  id: string;
  npsn: string;
  nama: string;
  bentukPendidikan: JenjangPAUD;
  statusSekolah: string; // Negeri / Swasta
  alamat: string;
  desaKelurahan: string;
  kecamatan: string;
  kabupatenKota: string;
  provinsi: string;
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  akreditasi: string;
  lintang?: number; // latitude Dapodik
  bujur?: number; // longitude Dapodik
  telepon?: string;
  email?: string;
  sumberData: 'dapodik' | 'manual';
  updatedAt: string;
}

export interface EvaluationItem {
  id: string;
  aspek: string;
  status: EvaluationStatus;
  catatan: string;
}

export interface VisitPhoto {
  id: string;
  dataUrl: string;
  caption: string;
  kategori?: string;
  takenAt: string;
  latitude?: number;
  longitude?: number;
}

export interface GPSLocation {
  latitude: number;
  longitude: number;
  accuracy: number; // meter
  capturedAt: string;
  distanceFromSchoolMeters?: number;
  isWithinRadius?: boolean;
}

export interface CloudArchiveInfo {
  folderUrl: string;
  pdfUrl?: string;
  uploadedPhotos: number;
  uploadedAt: string;
}

export interface VisitRecord {
  id: string;
  nomorLaporan: string;
  subKegiatan?: string; // Dasar Kegiatan / Kunjungan: Sub Kegiatan
  nomorSuratTugas?: string; // Dasar Kegiatan / Kunjungan: Nomor Surat Tugas
  tanggalSuratTugas?: string; // Dasar Kegiatan / Kunjungan: Tanggal Surat Tugas (YYYY-MM-DD)
  schoolId: string;
  schoolSnapshot: School;
  jenisKunjungan: VisitType;
  jenisKunjunganLainnya?: string;
  tanggalKunjungan: string; // YYYY-MM-DD
  waktuKunjungan: string; // HH:mm
  namaPetugas: string;
  nipPetugas: string;
  jabatanPetugas: string;
  tujuanKunjungan: string;
  lokasiGPS?: GPSLocation;
  evaluasiItems: EvaluationItem[];
  temuanUtama: string;
  rekomendasi: string;
  rencanaTindakLanjut: string;
  targetTindakLanjut: string;
  photos: VisitPhoto[];
  gunakanTtdKepsek?: boolean; // Aktifkan/nonaktifkan TTD kepala satuan pada laporan kunjungan ini
  kepalaSekolahJabatan?: string; // Jabatan penandatangan pihak sekolah (antisipasi Kepsek berhalangan)
  kepalaSekolahNama: string;
  kepalaSekolahNip: string;
  tandaTanganKepsek?: string; // PNG dataURL
  tandaTanganPetugas?: string; // PNG dataURL
  tandaTanganPetugasScale?: number; // Skala ukuran gambar TTD petugas (50-160%)
  cloudArchive?: CloudArchiveInfo;
  status: VisitRecordStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PDFReportFormat {
  logoDataUrl?: string; // Logo Perangkat Daerah (PNG/JPG base64)
  logoWidthMm: number; // 14 - 30
  warnaAksen: string; // Hex color untuk garis kop & header tabel PDF
  ukuranKertas: 'a4' | 'f4'; // A4 (210x297) atau F4/Folio (215x330)
  perataanKop: 'center' | 'left';
  judulLaporan: string;
  subJudulInstansi: string; // Baris 3 kop (opsional: Bidang PAUD dan PNF)
  tampilkanNomorSurat: boolean; // Toggle tampilkan / sembunyikan nomor surat
  prefixNomorSurat: string; // Contoh: DKL / 421.1 / BID.PAUD
  tampilkanTtdKepsek: boolean; // Toggle tampilkan / sembunyikan TTD kepala sekolah
  labelTtdKiriAtas: string;
  labelTtdKiriJabatan: string;
  labelTtdKananAtas: string;
  tampilkanGPS: boolean;
  tampilkanEvaluasi: boolean;
  tampilkanTindakLanjut: boolean;
  tampilkanFoto: boolean;
  kolomFoto: 2 | 3;
  catatanKaki: string;
  tampilkanTembusan: boolean;
  isiTembusan: string;
}

export interface InspectorSettings {
  id: 'default';
  instansiInduk: string;
  namaInstansi: string;
  alamatInstansi: string;
  telpInstansi: string;
  lamanInstansi: string;
  emailInstansi: string;
  kontakInstansi?: string; // legacy fallback
  namaPetugas: string;
  nipPetugas: string;
  jabatanPetugas: string;
  defaultSubKegiatan?: string;
  defaultNomorSuratTugas?: string;
  defaultTanggalSuratTugas?: string;
  radiusVerifikasiMeter: number;
  watermarkFoto: boolean;
  tandaTanganPetugasDefault?: string;
  tandaTanganPetugasScale?: number; // Skala ukuran gambar TTD default petugas (50-160%)
  pdfFormat: PDFReportFormat;
}

export type ActiveTab = 'beranda' | 'kunjungan' | 'riwayat' | 'sekolah' | 'pengaturan';
