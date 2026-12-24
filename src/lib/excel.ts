import * as XLSX from 'xlsx';
import type { JenjangPAUD, School, VisitRecord } from '../types';
import { formatIndonesianDate } from './image';

function normalizeKey(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  const cleaned = String(val).trim().replace(/\s+/g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

function pickField(row: Record<string, unknown>, aliases: string[]): unknown {
  const normalizedEntries = Object.entries(row).map(([k, v]) => [normalizeKey(k), v] as const);
  for (const alias of aliases) {
    const target = normalizeKey(alias);
    const exact = normalizedEntries.find(([k]) => k === target);
    if (exact && exact[1] !== '' && exact[1] !== null && exact[1] !== undefined) {
      return exact[1];
    }
  }
  for (const alias of aliases) {
    const target = normalizeKey(alias);
    const partial = normalizedEntries.find(([k]) => k.includes(target));
    if (partial && partial[1] !== '' && partial[1] !== null && partial[1] !== undefined) {
      return partial[1];
    }
  }
  return undefined;
}

function cleanStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function normalizeJenjangPAUD(raw: string, namaSekolah = ''): JenjangPAUD | null {
  const check = (val: string): JenjangPAUD | null => {
    const u = val.toUpperCase().trim();
    if (!u) return null;
    if (u === 'PKBM' || u.startsWith('PKBM ') || u.includes('PUSAT KEGIATAN BELAJAR') || u === 'PKBM/SKB') return 'PKBM';
    if (u === 'SKB' || u.startsWith('SKB ') || u.includes('SANGGAR KEGIATAN BELAJAR')) return 'SKB';
    if (u === 'TK' || u.startsWith('TK ') || u.includes('TAMAN KANAK')) return 'TK';
    if (u === 'KB' || u.startsWith('KB ') || u.includes('KELOMPOK BERMAIN')) return 'KB';
    if (u === 'SPS' || u.startsWith('SPS ') || u.includes('SATUAN PAUD SEJENIS') || u.includes('PAUD')) {
      return 'SPS';
    }
    if (u === 'TPA' || u.startsWith('TPA ') || u.includes('TAMAN PENITIPAN')) return 'TPA';
    return null;
  };
  return check(raw) || check(namaSekolah);
}

export interface DapodikImportResult {
  schools: School[];
  skippedRows: number;
  nonPaudSkipped: number;
  sheetName: string;
  totalRowsRead: number;
}

export async function parseDapodikExcel(file: File): Promise<DapodikImportResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel tidak memiliki lembar kerja.');
  }

  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (matrix.length === 0) {
    throw new Error('Lembar kerja Excel kosong.');
  }

  let headerRowIndex = 0;
  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const rowText = (matrix[i] || []).map((cell) => normalizeKey(String(cell || ''))).join(' ');
    if (
      rowText.includes('npsn') ||
      (rowText.includes('namasekolah') && (rowText.includes('alamat') || rowText.includes('kecamatan'))) ||
      rowText.includes('namasatuanpendidikan')
    ) {
      headerRowIndex = i;
      break;
    }
  }

  const headers = (matrix[headerRowIndex] || []).map((h, idx) => {
    const val = cleanStr(h);
    return val || `Kolom_${idx + 1}`;
  });

  const dataRows = matrix.slice(headerRowIndex + 1);
  const schools: School[] = [];
  let skippedRows = 0;
  let nonPaudSkipped = 0;
  const now = new Date().toISOString();

  for (let i = 0; i < dataRows.length; i++) {
    const arr = dataRows[i] || [];
    const hasAnyValue = arr.some((c) => cleanStr(c) !== '');
    if (!hasAnyValue) continue;

    const row: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      row[h] = arr[idx];
    });

    const nama = cleanStr(
      pickField(row, [
        'Nama Satuan Pendidikan',
        'Nama Sekolah',
        'Nama',
        'Satuan Pendidikan',
        'Sekolah',
      ])
    );
    const npsn = cleanStr(pickField(row, ['NPSN', 'No NPSN', 'Kode NPSN'])).replace(/\.0$/, '');

    if (!nama || (!npsn && nama.toLowerCase().includes('jumlah'))) {
      skippedRows += 1;
      continue;
    }

    const rawJenjang = cleanStr(
      pickField(row, ['Bentuk Pendidikan', 'Bentuk', 'Jenjang Pendidikan', 'Jenjang', 'BP'])
    );
    const parsedJenjang = normalizeJenjangPAUD(rawJenjang, nama);
    if (!parsedJenjang) {
      nonPaudSkipped += 1;
      continue;
    }

    const statusRaw = cleanStr(pickField(row, ['Status Sekolah', 'Status']));
    const statusSekolah = statusRaw
      ? statusRaw.toLowerCase().includes('swasta')
        ? 'Swasta'
        : 'Negeri'
      : /\b(NEGERI|TKN)\b/i.test(nama)
        ? 'Negeri'
        : 'Swasta';

    const school: School = {
      id: npsn ? `npsn-${npsn}` : `imp-${Date.now()}-${i}`,
      npsn: npsn || '-',
      nama,
      bentukPendidikan: parsedJenjang,
      statusSekolah,
      alamat: cleanStr(pickField(row, ['Alamat Jalan', 'Alamat Lengkap', 'Alamat'])),
      desaKelurahan: cleanStr(pickField(row, ['Desa/Kelurahan', 'Desa', 'Kelurahan'])),
      kecamatan: cleanStr(pickField(row, ['Kecamatan', 'Kec'])),
      kabupatenKota: cleanStr(
        pickField(row, ['Kabupaten/Kota', 'Kab/Kota', 'Kabupaten', 'Kota'])
      ),
      provinsi: cleanStr(pickField(row, ['Provinsi', 'Propinsi'])),
      kepalaSekolah: cleanStr(
        pickField(row, ['Nama Kepala Sekolah', 'Kepala Sekolah', 'Nama Kepsek', 'Kepsek', 'KS'])
      ),
      nipKepalaSekolah: cleanStr(
        pickField(row, ['NIP Kepala Sekolah', 'NIP Kepsek', 'NIP KS'])
      ),
      akreditasi: cleanStr(pickField(row, ['Akreditasi', 'Nilai Akreditasi'])),
      lintang: parseNumber(pickField(row, ['Lintang', 'Latitude', 'Lat'])),
      bujur: parseNumber(pickField(row, ['Bujur', 'Longitude', 'Long', 'Lng'])),
      telepon: cleanStr(pickField(row, ['Nomor Telepon', 'Telepon', 'Telp', 'No HP'])),
      email: cleanStr(pickField(row, ['Email', 'Pos-el', 'Surat Elektronik'])),
      sumberData: 'dapodik',
      updatedAt: now,
    };

    schools.push(school);
  }

  if (schools.length === 0) {
    throw new Error(
      'Tidak ditemukan data satuan pendidikan jenjang TK/KB/SPS/TPA/PKBM/SKB yang valid. Pastikan kolom Bentuk Pendidikan berisi TK, KB, SPS, TPA, PKBM, atau SKB.'
    );
  }

  return {
    schools,
    skippedRows,
    nonPaudSkipped,
    sheetName,
    totalRowsRead: dataRows.length,
  };
}

export function downloadDapodikTemplate(): void {
  const rows = [
    {
      NPSN: '69810101',
      'Nama Satuan Pendidikan': 'TK Negeri Pembina Contoh',
      'Bentuk Pendidikan': 'TK',
      'Status Sekolah': 'Negeri',
      'Alamat Jalan': 'Jl. Pendidikan No. 10',
      'Desa/Kelurahan': 'Kelurahan Harapan',
      Kecamatan: 'Kec. Contoh',
      'Kabupaten/Kota': 'Kab. Contoh',
      Provinsi: 'Jawa Barat',
      'Nama Kepala Sekolah': 'Siti Rahmawati, S.Pd.AUD',
      'NIP Kepala Sekolah': '197804122005012008',
      Akreditasi: 'A',
      Lintang: -6.914744,
      Bujur: 107.60981,
      'Nomor Telepon': '0221234567',
      Email: 'tkpembina@paud.id',
    },
    {
      NPSN: '69810202',
      'Nama Satuan Pendidikan': 'KB Tunas Bangsa',
      'Bentuk Pendidikan': 'KB',
      'Status Sekolah': 'Swasta',
      'Alamat Jalan': 'Jl. Melati No. 5',
      'Desa/Kelurahan': 'Desa Sukamaju',
      Kecamatan: 'Kec. Contoh',
      'Kabupaten/Kota': 'Kab. Contoh',
      Provinsi: 'Jawa Barat',
      'Nama Kepala Sekolah': 'Nurhayati, S.Pd',
      'NIP Kepala Sekolah': '',
      Akreditasi: 'B',
      Lintang: -6.9175,
      Bujur: 107.6191,
      'Nomor Telepon': '081234567890',
      Email: 'kbtunas@paud.id',
    },
    {
      NPSN: '69810303',
      'Nama Satuan Pendidikan': 'SPS Mawar Ceria',
      'Bentuk Pendidikan': 'SPS',
      'Status Sekolah': 'Swasta',
      'Alamat Jalan': 'Jl. Kenanga RT 02/04',
      'Desa/Kelurahan': 'Desa Makmur',
      Kecamatan: 'Kec. Contoh',
      'Kabupaten/Kota': 'Kab. Contoh',
      Provinsi: 'Jawa Barat',
      'Nama Kepala Sekolah': 'Dewi Lestari',
      'NIP Kepala Sekolah': '',
      Akreditasi: 'B',
      Lintang: -6.9201,
      Bujur: 107.6152,
      'Nomor Telepon': '085200001122',
      Email: 'spsmawar@paud.id',
    },
    {
      NPSN: '69810404',
      'Nama Satuan Pendidikan': 'TPA Cahaya Anak',
      'Bentuk Pendidikan': 'TPA',
      'Status Sekolah': 'Swasta',
      'Alamat Jalan': 'Jl. Anggrek No. 12',
      'Desa/Kelurahan': 'Kelurahan Sejahtera',
      Kecamatan: 'Kec. Contoh',
      'Kabupaten/Kota': 'Kab. Contoh',
      Provinsi: 'Jawa Barat',
      'Nama Kepala Sekolah': 'Rina Marlina, S.Psi',
      'NIP Kepala Sekolah': '',
      Akreditasi: 'A',
      Lintang: -6.9122,
      Bujur: 107.6215,
      'Nomor Telepon': '081399887766',
      Email: 'tpacahaya@paud.id',
    },
    {
      NPSN: 'P9901050',
      'Nama Satuan Pendidikan': 'PKBM Harapan Mandiri',
      'Bentuk Pendidikan': 'PKBM',
      'Status Sekolah': 'Swasta',
      'Alamat Jalan': 'Jl. Karya Bakti No. 8',
      'Desa/Kelurahan': 'Kelurahan Sukasari',
      Kecamatan: 'Kec. Contoh',
      'Kabupaten/Kota': 'Kab. Contoh',
      Provinsi: 'Jawa Barat',
      'Nama Kepala Sekolah': 'Hendra Wijaya, S.Pd',
      'NIP Kepala Sekolah': '',
      Akreditasi: 'B',
      Lintang: -6.9158,
      Bujur: 107.6134,
      'Nomor Telepon': '081277889900',
      Email: 'pkbmharapan@pnf.id',
    },
    {
      NPSN: 'P9901060',
      'Nama Satuan Pendidikan': 'SKB Negeri Contoh',
      'Bentuk Pendidikan': 'SKB',
      'Status Sekolah': 'Negeri',
      'Alamat Jalan': 'Jl. Pemuda No. 21',
      'Desa/Kelurahan': 'Kelurahan Merdeka',
      Kecamatan: 'Kec. Contoh',
      'Kabupaten/Kota': 'Kab. Contoh',
      Provinsi: 'Jawa Barat',
      'Nama Kepala Sekolah': 'Dra. Lestari Handayani',
      'NIP Kepala Sekolah': '197209151999032004',
      Akreditasi: 'A',
      Lintang: -6.9189,
      Bujur: 107.6182,
      'Nomor Telepon': '0227654321',
      Email: 'skbcontoh@pnf.id',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 12 }, { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 26 },
    { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 14 }, { wch: 26 },
    { wch: 22 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data Dapodik PAUD & PNF');
  XLSX.writeFile(wb, 'Template_Dapodik_DiLap-TiSu.xlsx');
}

export function exportVisitsRecapToExcel(visits: VisitRecord[]): void {
  const rows = visits.map((v, idx) => {
    const baikCount = v.evaluasiItems.filter((i) => i.status === 'Baik').length;
    const perbaikanCount = v.evaluasiItems.filter((i) => i.status === 'Perlu Perbaikan').length;
    const kritisCount = v.evaluasiItems.filter((i) => i.status === 'Kritis').length;

    return {
      No: idx + 1,
      'Nomor Laporan': v.nomorLaporan,
      'Sub Kegiatan': v.subKegiatan || '',
      'No. Surat Tugas': v.nomorSuratTugas || '',
      'Tanggal Surat Tugas': v.tanggalSuratTugas ? formatIndonesianDate(v.tanggalSuratTugas) : '',
      Tanggal: formatIndonesianDate(v.tanggalKunjungan),
      Waktu: v.waktuKunjungan,
      NPSN: v.schoolSnapshot.npsn,
      'Satuan Pendidikan': v.schoolSnapshot.nama,
      'Jenjang/Bentuk': v.schoolSnapshot.bentukPendidikan,
      Kecamatan: v.schoolSnapshot.kecamatan,
      'Jenis Kunjungan':
        v.jenisKunjungan === 'Lainnya' && v.jenisKunjunganLainnya
          ? v.jenisKunjunganLainnya
          : v.jenisKunjungan,
      Petugas: v.namaPetugas,
      'Kepala Satuan': v.kepalaSekolahNama,
      Status: v.status === 'selesai' ? 'Selesai' : 'Draft',
      'GPS Latitude': v.lokasiGPS?.latitude ?? '',
      'GPS Longitude': v.lokasiGPS?.longitude ?? '',
      'Akurasi (m)': v.lokasiGPS?.accuracy ?? '',
      'Jarak Dapodik (m)': v.lokasiGPS?.distanceFromSchoolMeters ?? '',
      'Aspek Baik': baikCount,
      'Perlu Perbaikan': perbaikanCount,
      'Aspek Kritis': kritisCount,
      'Jumlah Foto': v.photos.length,
      'TTD Kepsek': v.tandaTanganKepsek ? 'Ada' : 'Belum',
      'Temuan Utama': v.temuanUtama,
      Rekomendasi: v.rekomendasi,
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Kunjungan');
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Rekap_DiLap-TiSu_${stamp}.xlsx`);
}

export function exportSchoolsToExcel(schools: School[]): void {
  const rows = schools.map((s) => ({
    NPSN: s.npsn,
    'Nama Satuan Pendidikan': s.nama,
    'Bentuk Pendidikan': s.bentukPendidikan,
    'Status Sekolah': s.statusSekolah,
    'Alamat Jalan': s.alamat,
    'Desa/Kelurahan': s.desaKelurahan,
    Kecamatan: s.kecamatan,
    'Kabupaten/Kota': s.kabupatenKota,
    Provinsi: s.provinsi,
    'Nama Kepala Sekolah': s.kepalaSekolah,
    'NIP Kepala Sekolah': s.nipKepalaSekolah,
    Akreditasi: s.akreditasi,
    Lintang: s.lintang ?? '',
    Bujur: s.bujur ?? '',
    'Nomor Telepon': s.telepon,
    Email: s.email,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 12 }, { wch: 30 }, { wch: 16 }, { wch: 14 }, { wch: 28 },
    { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 26 },
    { wch: 22 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 26 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master Satuan');
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Master_Satuan_DiLap-TiSu_${stamp}.xlsx`);
}
