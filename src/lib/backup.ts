import type { InspectorSettings, School, VisitRecord } from '../types';
import { getAllSchools, getAllVisits, getSettings, replaceAllData } from './db';
import { triggerBlobDownload } from './pdf';

interface BackupPayload {
  app: 'DiLap-TiSu' | 'DokuLap';
  version: number;
  exportedAt: string;
  schools: School[];
  visits: VisitRecord[];
  settings: InspectorSettings;
}

export async function exportFullBackup(): Promise<void> {
  const [schools, visits, settings] = await Promise.all([
    getAllSchools(),
    getAllVisits(),
    getSettings(),
  ]);
  const payload: BackupPayload = {
    app: 'DiLap-TiSu',
    version: 2,
    exportedAt: new Date().toISOString(),
    schools,
    visits,
    settings,
  };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const dateStr = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(blob, `Backup_DiLap-TiSu_${dateStr}.json`);
}

export async function importFullBackup(file: File): Promise<{ schools: number; visits: number }> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<BackupPayload>;
  if (!parsed || !Array.isArray(parsed.schools) || !Array.isArray(parsed.visits)) {
    throw new Error('Format file cadangan (backup JSON) tidak sesuai.');
  }
  await replaceAllData({
    schools: parsed.schools,
    visits: parsed.visits,
    settings: parsed.settings,
  });
  return { schools: parsed.schools.length, visits: parsed.visits.length };
}
