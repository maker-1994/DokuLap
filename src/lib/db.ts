import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { InspectorSettings, PDFReportFormat, School, VisitRecord } from '../types';

interface DokuLapDB extends DBSchema {
  schools: {
    key: string;
    value: School;
    indexes: {
      'by-npsn': string;
      'by-nama': string;
    };
  };
  visits: {
    key: string;
    value: VisitRecord;
    indexes: {
      'by-school': string;
      'by-date': string;
      'by-status': string;
    };
  };
  settings: {
    key: string;
    value: InspectorSettings;
  };
}

const DB_NAME = 'dokulap-offline-db';
const DB_VERSION = 1;
const DB_OPEN_TIMEOUT_MS = 8000;

let dbPromise: Promise<IDBPDatabase<DokuLapDB>> | null = null;

function getDB(): Promise<IDBPDatabase<DokuLapDB>> {
  if (typeof indexedDB === 'undefined' || !indexedDB) {
    return Promise.reject(
      new Error('Penyimpanan lokal (IndexedDB) tidak tersedia di browser ini.')
    );
  }

  if (!dbPromise) {
    const openTask = openDB<DokuLapDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('schools')) {
          const schoolStore = db.createObjectStore('schools', { keyPath: 'id' });
          schoolStore.createIndex('by-npsn', 'npsn', { unique: false });
          schoolStore.createIndex('by-nama', 'nama', { unique: false });
        }
        if (!db.objectStoreNames.contains('visits')) {
          const visitStore = db.createObjectStore('visits', { keyPath: 'id' });
          visitStore.createIndex('by-school', 'schoolId', { unique: false });
          visitStore.createIndex('by-date', 'tanggalKunjungan', { unique: false });
          visitStore.createIndex('by-status', 'status', { unique: false });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
      },
      blocked() {
        console.warn('Pembukaan IndexedDB terhambat tab lain.');
      },
      blocking(_currentVersion, _blockedVersion, event) {
        try {
          (event.target as IDBDatabase | null)?.close();
        } catch {
          // Ignore close errors
        }
        dbPromise = null;
      },
      terminated() {
        console.warn('Koneksi IndexedDB dihentikan browser; akan dibuka ulang saat dibutuhkan.');
        dbPromise = null;
      },
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutTask = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Waktu tunggu membuka penyimpanan lokal habis.'));
      }, DB_OPEN_TIMEOUT_MS);
    });

    dbPromise = Promise.race([openTask, timeoutTask])
      .finally(() => {
        if (timer !== undefined) clearTimeout(timer);
      })
      .catch((err) => {
        dbPromise = null;
        throw err;
      });
  }
  return dbPromise;
}

export const DEFAULT_PDF_FORMAT: PDFReportFormat = {
  logoWidthMm: 18,
  warnaAksen: '#1E40AF',
  ukuranKertas: 'a4',
  perataanKop: 'center',
  judulLaporan: 'LAPORAN DOKUMENTASI KUNJUNGAN LAPANGAN',
  subJudulInstansi: 'BIDANG PEMBINAAN PAUD DAN PENDIDIKAN NONFORMAL',
  tampilkanNomorSurat: true,
  prefixNomorSurat: 'DKL',
  tampilkanTtdKepsek: true,
  labelTtdKiriAtas: 'Mengetahui,',
  labelTtdKiriJabatan: 'Kepala Satuan Pendidikan',
  labelTtdKananAtas: 'Petugas yang Melaksanakan,',
  tampilkanGPS: true,
  tampilkanEvaluasi: true,
  tampilkanTindakLanjut: true,
  tampilkanFoto: true,
  kolomFoto: 2,
  catatanKaki: 'Dokumen dicetak melalui DokuLap (Dokumentasi Lapangan)',
  tampilkanTembusan: false,
  isiTembusan: '1. Kepala Dinas Pendidikan\n2. Arsip Bidang PAUD & Nonformal\n3. Satuan Pendidikan yang bersangkutan',
};

export const DEFAULT_SETTINGS: InspectorSettings = {
  id: 'default',
  instansiInduk: 'PEMERINTAH KABUPATEN / KOTA',
  namaInstansi: 'DINAS PENDIDIKAN',
  alamatInstansi: 'Jl. Contoh Pendidikan No. 1, Kompleks Perkantoran',
  telpInstansi: '(021) 1234567',
  lamanInstansi: 'https://disdik.daerah.go.id',
  emailInstansi: 'disdik@daerah.go.id',
  namaPetugas: '',
  nipPetugas: '',
  jabatanPetugas: 'Penilik / Pengawas PAUD & PNF',
  defaultSubKegiatan: '',
  defaultNomorSuratTugas: '',
  defaultTanggalSuratTugas: '',
  radiusVerifikasiMeter: 250,
  watermarkFoto: true,
  tandaTanganPetugasScale: 100,
  pdfFormat: DEFAULT_PDF_FORMAT,
};

export async function getAllSchools(): Promise<School[]> {
  const db = await getDB();
  const list = await db.getAll('schools');
  return list
    .filter((item): item is School => Boolean(item && typeof item === 'object'))
    .sort((a, b) => (a.nama ?? '').localeCompare(b.nama ?? '', 'id'));
}

export async function upsertSchool(school: School): Promise<void> {
  const db = await getDB();
  await db.put('schools', school);
}

export async function bulkUpsertSchools(schools: School[]): Promise<{ added: number; updated: number }> {
  const db = await getDB();
  const existing = await db.getAll('schools');
  const existingByNpsn = new Map<string, School>();
  for (const s of existing) {
    const clean = (s?.npsn ?? '').trim();
    if (clean) existingByNpsn.set(clean, s);
  }

  let added = 0;
  let updated = 0;
  const tx = db.transaction('schools', 'readwrite');
  for (const s of schools) {
    const cleanNpsn = (s?.npsn ?? '').trim();
    const match = cleanNpsn ? existingByNpsn.get(cleanNpsn) : undefined;
    if (match) {
      await tx.store.put({ ...match, ...s, id: match.id, updatedAt: new Date().toISOString() });
      updated += 1;
    } else {
      await tx.store.put({ ...s, updatedAt: new Date().toISOString() });
      if (cleanNpsn) existingByNpsn.set(cleanNpsn, s);
      added += 1;
    }
  }
  await tx.done;
  return { added, updated };
}

export async function deleteSchool(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('schools', id);
}

export async function getAllVisits(): Promise<VisitRecord[]> {
  const db = await getDB();
  const list = await db.getAll('visits');
  return list
    .filter((item): item is VisitRecord => Boolean(item && typeof item === 'object'))
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
}

export async function upsertVisit(visit: VisitRecord): Promise<void> {
  const db = await getDB();
  await db.put('visits', { ...visit, updatedAt: new Date().toISOString() });
}

export async function deleteVisit(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('visits', id);
}

export async function getSettings(): Promise<InspectorSettings> {
  const db = await getDB();
  const found = await db.get('settings', 'default');
  if (!found) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...found,
    pdfFormat: {
      ...DEFAULT_PDF_FORMAT,
      ...(found.pdfFormat || {}),
    },
  };
}

export async function saveSettings(settings: InspectorSettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', {
    ...settings,
    id: 'default',
    pdfFormat: {
      ...DEFAULT_PDF_FORMAT,
      ...(settings.pdfFormat || {}),
    },
  });
}

export async function replaceAllData(data: {
  schools: School[];
  visits: VisitRecord[];
  settings?: InspectorSettings;
}): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['schools', 'visits', 'settings'], 'readwrite');
  await tx.objectStore('schools').clear();
  await tx.objectStore('visits').clear();
  for (const s of data.schools) await tx.objectStore('schools').put(s);
  for (const v of data.visits) await tx.objectStore('visits').put(v);
  if (data.settings) {
    await tx.objectStore('settings').put({
      ...DEFAULT_SETTINGS,
      ...data.settings,
      id: 'default',
      pdfFormat: {
        ...DEFAULT_PDF_FORMAT,
        ...(data.settings.pdfFormat || {}),
      },
    });
  }
  await tx.done;
}

export async function estimateStorageUsage(): Promise<{ usageMB: number; quotaMB: number } | null> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usageMB: Number(((est.usage || 0) / (1024 * 1024)).toFixed(2)),
        quotaMB: Number(((est.quota || 0) / (1024 * 1024)).toFixed(0)),
      };
    } catch {
      return null;
    }
  }
  return null;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      if (navigator.storage.persisted && (await navigator.storage.persisted())) {
        return true;
      }
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}
