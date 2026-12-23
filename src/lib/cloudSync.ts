import type { CloudArchiveInfo, InspectorSettings, School, VisitRecord } from '../types';
import { deleteSchool, getAllSchools, upsertSchool, upsertVisit } from './db';
import { generateVisitPDF } from './pdf';

export interface CloudSyncConfig {
  webAppUrl: string;
  accessCode: string;
  autoSyncSchools: boolean;
  autoArchiveOnFinish: boolean;
  lastSyncedAt?: string;
  spreadsheetName?: string;
  driveFolderUrl?: string;
}

interface PendingSchoolDelete {
  id: string;
  npsn: string;
  deletedAt: string;
}

interface RemoteSchool extends School {
  isDeleted?: boolean;
}

interface PingResponse {
  ok: boolean;
  error?: string;
  spreadsheetName?: string;
  driveFolderName?: string;
  driveFolderUrl?: string;
  totalSchools?: number;
  serverTime?: string;
}

interface PushSchoolsResponse {
  ok: boolean;
  error?: string;
  added?: number;
  updated?: number;
  skipped?: number;
  serverTime?: string;
}

interface PullSchoolsResponse {
  ok: boolean;
  error?: string;
  schools?: RemoteSchool[];
  serverTime?: string;
}

interface ArchiveVisitResponse {
  ok: boolean;
  error?: string;
  folderUrl?: string;
  pdfUrl?: string;
  uploadedPhotos?: number;
  uploadedAt?: string;
}

const CLOUD_CONFIG_KEY = 'dilaptisu-cloud-config';
const PENDING_DELETES_KEY = 'dilaptisu-pending-school-deletes';

export const DEFAULT_CLOUD_CONFIG: CloudSyncConfig = {
  webAppUrl: '',
  accessCode: '',
  autoSyncSchools: true,
  autoArchiveOnFinish: false,
};

export function loadCloudConfig(): CloudSyncConfig {
  if (typeof window === 'undefined') return DEFAULT_CLOUD_CONFIG;
  try {
    const raw = window.localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return DEFAULT_CLOUD_CONFIG;
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
    return {
      ...DEFAULT_CLOUD_CONFIG,
      ...parsed,
    };
  } catch {
    return DEFAULT_CLOUD_CONFIG;
  }
}

export function saveCloudConfig(config: CloudSyncConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

export function isCloudConfigured(config?: CloudSyncConfig): boolean {
  const cfg = config ?? loadCloudConfig();
  return Boolean(cfg.webAppUrl.trim() && cfg.accessCode.trim());
}

export function queueSchoolDelete(school: Pick<School, 'id' | 'npsn'>): void {
  if (typeof window === 'undefined') return;
  try {
    const current = getPendingSchoolDeletes();
    const exists = current.some(
      (d) => d.id === school.id || (school.npsn && d.npsn === school.npsn)
    );
    if (!exists) {
      current.push({
        id: school.id,
        npsn: school.npsn || '',
        deletedAt: new Date().toISOString(),
      });
      window.localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(current));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getPendingSchoolDeletes(): PendingSchoolDelete[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENDING_DELETES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingSchoolDeletes(list: PendingSchoolDelete[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

function normalizeWebAppUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    throw new Error('URL Web App Apps Script belum diisi.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL Web App tidak valid. Harus diawali https://');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Web App wajib menggunakan HTTPS.');
  }
  return parsed.toString();
}

async function postAppsScript<T extends { ok: boolean; error?: string }>(
  config: CloudSyncConfig,
  payload: Record<string, unknown>,
  timeoutMs = 20000
): Promise<T> {
  const url = normalizeWebAppUrl(config.webAppUrl);
  const accessCode = config.accessCode.trim();
  if (!accessCode) {
    throw new Error('Kode akses / PIN tim belum diisi.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Gunakan text/plain agar tidak memicu CORS preflight OPTIONS pada Google Apps Script
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        ...payload,
        accessCode,
      }),
      redirect: 'follow',
      signal: controller.signal,
    });

    const text = await response.text();
    let data: T;
    try {
      data = JSON.parse(text) as T;
    } catch {
      throw new Error(
        'Respons server bukan JSON. Pastikan deployment Apps Script disetel "Yang memiliki akses: Siapa saja (Anyone)".'
      );
    }

    if (!response.ok || !data.ok) {
      throw new Error(data.error || `Permintaan gagal (HTTP ${response.status}).`);
    }
    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Waktu koneksi ke Google Apps Script habis. Periksa jaringan internet.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function testCloudConnection(config: CloudSyncConfig): Promise<{
  spreadsheetName: string;
  driveFolderName: string;
  driveFolderUrl: string;
  totalSchools: number;
  serverTime: string;
}> {
  const res = await postAppsScript<PingResponse>(config, { action: 'ping' }, 15000);
  const next: CloudSyncConfig = {
    ...config,
    spreadsheetName: res.spreadsheetName || config.spreadsheetName,
    driveFolderUrl: res.driveFolderUrl || config.driveFolderUrl,
  };
  saveCloudConfig(next);
  return {
    spreadsheetName: res.spreadsheetName || 'Database',
    driveFolderName: res.driveFolderName || 'Google Drive',
    driveFolderUrl: res.driveFolderUrl || '',
    totalSchools: res.totalSchools ?? 0,
    serverTime: res.serverTime || new Date().toISOString(),
  };
}

export async function syncSchoolsWithSheets(
  configInput?: CloudSyncConfig,
  options?: { forceFullPull?: boolean }
): Promise<{
  pushed: number;
  pulled: number;
  deleted: number;
  syncedAt: string;
}> {
  const config = configInput ?? loadCloudConfig();
  if (!isCloudConfigured(config)) {
    throw new Error('Hubungkan URL Web App & Kode Akses terlebih dahulu di menu Setelan.');
  }

  // 1. Kirim antrean hapus (soft-delete) terlebih dahulu
  const pendingDeletes = getPendingSchoolDeletes();
  const remainingDeletes: PendingSchoolDelete[] = [];
  let deletedCount = 0;

  for (const item of pendingDeletes) {
    try {
      await postAppsScript(config, {
        action: 'deleteSchool',
        id: item.id,
        npsn: item.npsn,
      });
      deletedCount += 1;
    } catch {
      remainingDeletes.push(item);
    }
  }
  savePendingSchoolDeletes(remainingDeletes);

  // 2. Push data satuan lokal yang ada (upsert by NPSN dengan Last-Write-Wins)
  const localSchools = await getAllSchools();
  let pushedCount = 0;
  if (localSchools.length > 0 && !options?.forceFullPull) {
    const pushRes = await postAppsScript<PushSchoolsResponse>(
      config,
      {
        action: 'pushSchools',
        schools: localSchools,
      },
      30000
    );
    pushedCount = (pushRes.added || 0) + (pushRes.updated || 0);
  }

  // 3. Pull seluruh perubahan dari Database (inkremental jika sudah pernah sync)
  const pullRes = await postAppsScript<PullSchoolsResponse>(
    config,
    {
      action: 'pullSchools',
      since: options?.forceFullPull ? '' : config.lastSyncedAt || '',
    },
    25000
  );

  const remoteList = pullRes.schools || [];
  const localByNpsn = new Map<string, School>();
  const localById = new Map<string, School>();
  for (const s of localSchools) {
    localById.set(s.id, s);
    if (s.npsn.trim()) localByNpsn.set(s.npsn.trim(), s);
  }

  let pulledCount = 0;
  for (const remote of remoteList) {
    const cleanNpsn = (remote.npsn || '').trim();
    const existing = (cleanNpsn && localByNpsn.get(cleanNpsn)) || localById.get(remote.id);

    if (remote.isDeleted) {
      if (existing) {
        await deleteSchool(existing.id);
        deletedCount += 1;
      }
      continue;
    }

    if (!existing || !existing.updatedAt || (remote.updatedAt && remote.updatedAt >= existing.updatedAt)) {
      const merged: School = {
        id: existing?.id || remote.id,
        npsn: cleanNpsn,
        nama: remote.nama,
        bentukPendidikan: remote.bentukPendidikan,
        statusSekolah: remote.statusSekolah,
        alamat: remote.alamat,
        desaKelurahan: remote.desaKelurahan,
        kecamatan: remote.kecamatan,
        kabupatenKota: remote.kabupatenKota,
        provinsi: remote.provinsi,
        kepalaSekolah: remote.kepalaSekolah,
        nipKepalaSekolah: remote.nipKepalaSekolah,
        akreditasi: remote.akreditasi,
        lintang: remote.lintang,
        bujur: remote.bujur,
        telepon: remote.telepon,
        email: remote.email,
        sumberData: remote.sumberData,
        updatedAt: remote.updatedAt || new Date().toISOString(),
      };
      await upsertSchool(merged);
      pulledCount += 1;
    }
  }

  const syncedAt = pullRes.serverTime || new Date().toISOString();
  saveCloudConfig({
    ...config,
    lastSyncedAt: syncedAt,
  });

  return {
    pushed: pushedCount,
    pulled: pulledCount,
    deleted: deletedCount,
    syncedAt,
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        const idx = reader.result.indexOf(',');
        resolve(idx >= 0 ? reader.result.slice(idx + 1) : reader.result);
      } else {
        reject(new Error('Gagal mengonversi file PDF ke base64.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
    reader.readAsDataURL(blob);
  });
}

function extractMimeFromDataUrl(dataUrl: string): string {
  const match = /^data:([^;,]+)[;,]/i.exec(dataUrl);
  return match ? match[1] : 'image/jpeg';
}

export async function archiveVisitToDrive(
  visit: VisitRecord,
  settings: InspectorSettings,
  configInput?: CloudSyncConfig
): Promise<CloudArchiveInfo> {
  const config = configInput ?? loadCloudConfig();
  if (!isCloudConfigured(config)) {
    throw new Error('Hubungkan URL Web App & Kode Akses terlebih dahulu di menu Setelan.');
  }

  const { blob, filename } = await generateVisitPDF(visit, settings);
  const pdfBase64 = await blobToBase64(blob);

  const photosPayload = visit.photos
    .filter((p) => p.dataUrl && p.dataUrl.startsWith('data:image/'))
    .slice(0, 25)
    .map((p, idx) => ({
      kategori: (p.caption?.trim() || `Foto_${idx + 1}`).slice(0, 48),
      mimeType: extractMimeFromDataUrl(p.dataUrl),
      base64: p.dataUrl,
    }));

  const jenisLabel =
    visit.jenisKunjungan === 'Lainnya' && visit.jenisKunjunganLainnya
      ? visit.jenisKunjunganLainnya
      : visit.jenisKunjungan;

  const res = await postAppsScript<ArchiveVisitResponse>(
    config,
    {
      action: 'archiveVisit',
      visit: {
        nomorLaporan: visit.nomorLaporan || '',
        tanggalKunjungan: visit.tanggalKunjungan,
        namaSekolah: visit.schoolSnapshot.nama,
        npsn: visit.schoolSnapshot.npsn,
        jenjang: visit.schoolSnapshot.bentukPendidikan,
        jenisKunjungan: jenisLabel,
        petugas: visit.namaPetugas || settings.namaPetugas || '',
        status: visit.status,
        gpsLat: visit.lokasiGPS?.latitude,
        gpsLng: visit.lokasiGPS?.longitude,
      },
      pdf: {
        filename,
        base64: pdfBase64,
      },
      photos: photosPayload,
    },
    60000
  );

  const archiveInfo: CloudArchiveInfo = {
    folderUrl: res.folderUrl || '',
    pdfUrl: res.pdfUrl || undefined,
    uploadedPhotos: res.uploadedPhotos ?? photosPayload.length,
    uploadedAt: res.uploadedAt || new Date().toISOString(),
  };

  await upsertVisit({
    ...visit,
    cloudArchive: archiveInfo,
  });

  return archiveInfo;
}

export function formatSyncTime(iso?: string): string {
  if (!iso) return 'Belum pernah';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Belum pernah';
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Belum pernah';
  }
}
