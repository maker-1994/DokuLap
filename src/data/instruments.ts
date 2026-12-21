import type { EvaluationItem, VisitType } from '../types';

export const VISIT_TYPES: {
  id: VisitType;
  label: string;
  ringkasan: string;
}[] = [
  {
    id: 'Monitoring Pembelajaran',
    label: 'Monitoring Pembelajaran',
    ringkasan: 'Perencanaan ajar, pelaksanaan pembelajaran/kesetaraan, asesmen, dan iklim kelas.',
  },
  {
    id: 'Verifikasi Sarana Prasarana',
    label: 'Verifikasi Sarana Prasarana',
    ringkasan: 'Pemeriksaan ruang belajar/bermain, APE/media ajar, sanitasi, dan keamanan.',
  },
  {
    id: 'Evaluasi Sarana Prasarana',
    label: 'Evaluasi Sarana Prasarana',
    ringkasan: 'Kelayakan bangunan, pemanfaatan ruang, inventaris sarana, dan prioritas perbaikan.',
  },
  {
    id: 'Supervisi Kelembagaan',
    label: 'Supervisi Kelembagaan',
    ringkasan: 'Dokumen KOSP/kurikulum, RKAS/BOP, administrasi Dapodik, kinerja PTK, dan kemitraan.',
  },
  {
    id: 'Lainnya',
    label: 'Lainnya',
    ringkasan: 'Kunjungan khusus, pendampingan, koordinasi, atau verifikasi izin operasional.',
  },
];

const TEMPLATES: Record<VisitType, string[]> = {
  'Monitoring Pembelajaran': [
    'Ketersediaan dokumen perencanaan pembelajaran (KOSP / Modul Ajar / Silabus)',
    'Keterlaksanaan pembelajaran aktif yang berpusat pada peserta didik / warga belajar',
    'Ketersediaan dan pemanfaatan media ajar / Alat Permainan Edukatif (APE)',
    'Pelaksanaan asesmen perkembangan / evaluasi hasil belajar peserta didik',
    'Iklim belajar yang ramah, inklusif, aman, dan menyenangkan',
    'Pendokumentasian kehadiran, kemajuan belajar, atau tumbuh kembang peserta didik',
  ],
  'Verifikasi Sarana Prasarana': [
    'Kesesuaian luas dan kondisi fisik ruang kelas / area bermain dengan standar satuan',
    'Kondisi dan keamanan sarana belajar / APE dalam ruang & luar ruang',
    'Ketersediaan fasilitas sanitasi / jamban layak & tempat cuci tangan',
    'Ketersediaan sumber air bersih, pencahayaan, dan ventilasi ruang belajar',
    'Keamanan lingkungan satuan (pagar, lantai tidak licin, sudut aman, instalasi listrik)',
    'Ketersediaan sudut baca / perpustakaan, perlengkapan P3K/UKS, serta ruang pendidik',
  ],
  'Evaluasi Sarana Prasarana': [
    'Kelayakan struktur bangunan (atap, plafon, dinding, lantai, pintu, jendela)',
    'Optimalisasi pemanfaatan ruang kelas, ruang praktik, dan halaman satuan',
    'Kondisi saluran drainase, kebersihan halaman, dan pengelolaan sampah',
    'Ketertiban buku inventaris sarana prasarana serta jadwal perawatan',
    'Identifikasi kebutuhan mendesak rehabilitasi atau pengadaan sarana baru',
    'Kesesuaian usulan bantuan sarana prasarana dengan prioritas layanan PAUD & Nonformal',
  ],
  'Supervisi Kelembagaan': [
    'Ketersediaan dokumen perencanaan lembaga (RKS/RKT, KOSP, dan RKAS)',
    'Validitas dan keterkinian pemutakhiran data Dapodik satuan pendidikan',
    'Kelengkapan izin operasional, struktur organisasi, dan pembagian tugas PTK',
    'Tertib administrasi persuratan, buku induk, kehadiran pendidik, dan kegiatan',
    'Transparansi pengelolaan dan pelaporan dana BOP PAUD / Kesetaraan',
    'Pelaksanaan kemitraan orang tua / masyarakat dan peran komite satuan',
  ],
  'Lainnya': [
    'Kesiapan dan keterlaksanaan agenda utama kunjungan lapangan',
    'Koordinasi bersama kepala satuan / pengelola dan tim pendidik',
    'Kelengkapan dokumen pendukung yang diverifikasi',
    'Catatan khusus dan hal yang memerlukan tindak lanjut',
  ],
};

export function createEvaluationItemsForType(type: VisitType): EvaluationItem[] {
  const aspects = TEMPLATES[type] || TEMPLATES['Lainnya'];
  return aspects.map((aspek, idx) => ({
    id: `ev-${Date.now()}-${idx}`,
    aspek,
    status: 'N/A',
    catatan: '',
  }));
}

export const PHOTO_CATEGORIES = [
  'Tampak Depan Satuan',
  'Kegiatan Bermain-Belajar',
  'Ruang Kelas / Sentra',
  'APE Dalam & Luar Ruang',
  'Sanitasi Ramah Anak',
  'Dokumen / Administrasi',
  'Pertemuan / Koordinasi',
  'Lainnya',
];
