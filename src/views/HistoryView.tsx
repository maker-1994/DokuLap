import React, { useMemo, useState } from 'react';
import {
  Search,
  FileDown,
  FileSpreadsheet,
  ChevronRight,
  Loader2,
  ClipboardList,
} from 'lucide-react';
import type { InspectorSettings, VisitRecord } from '../types';
import { VISIT_TYPES } from '../data/instruments';
import { formatIndonesianDateShort } from '../lib/image';
import { exportVisitsRecapToExcel } from '../lib/excel';
import { generateVisitPDF, triggerBlobDownload } from '../lib/pdf';

interface HistoryViewProps {
  visits: VisitRecord[];
  settings: InspectorSettings;
  onSelectVisit: (visit: VisitRecord) => void;
  onStartVisit: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  visits,
  settings,
  onSelectVisit,
  onStartVisit,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'selesai' | 'draft'>('semua');
  const [typeFilter, setTypeFilter] = useState<string>('Semua');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const useReportNumber = settings.pdfFormat?.tampilkanNomorSurat !== false;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits.filter((v) => {
      if (statusFilter !== 'semua' && v.status !== statusFilter) return false;
      if (typeFilter !== 'Semua' && v.jenisKunjungan !== typeFilter) return false;
      if (!q) return true;
      return (
        v.schoolSnapshot.nama.toLowerCase().includes(q) ||
        v.schoolSnapshot.npsn.toLowerCase().includes(q) ||
        (v.nomorLaporan || '').toLowerCase().includes(q) ||
        (v.nomorSuratTugas || '').toLowerCase().includes(q) ||
        (v.subKegiatan || '').toLowerCase().includes(q) ||
        v.namaPetugas.toLowerCase().includes(q)
      );
    });
  }, [visits, search, statusFilter, typeFilter]);

  const handleQuickPDF = async (e: React.MouseEvent, visit: VisitRecord) => {
    e.stopPropagation();
    setDownloadingId(visit.id);
    try {
      const { blob, filename } = await generateVisitPDF(visit, settings);
      triggerBlobDownload(blob, filename);
      onNotify('success', `PDF berhasil diunduh: ${filename}`);
    } catch (err) {
      onNotify('error', `Gagal membuat PDF: ${(err as Error).message}`);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#12201A] dark:text-white">
            Riwayat & Laporan PDF
          </h1>
          <p className="text-sm text-[#52615B] dark:text-[#96ABA2] mt-0.5 tabular-nums">
            {visits.length} dokumentasi tersimpan ·{' '}
            {visits.filter((v) => v.status === 'selesai').length} selesai ·{' '}
            {visits.filter((v) => v.status === 'draft').length} draft
          </p>
        </div>
        {visits.length > 0 && (
          <button
            type="button"
            onClick={() => {
              exportVisitsRecapToExcel(filtered);
              onNotify('success', 'Rekap kunjungan berhasil diekspor ke Excel.');
            }}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-sm font-semibold text-[#12201A] dark:text-[#EBF2EE] hover:bg-[#F5F7F6] dark:hover:bg-[#1C2C26] whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
            <span>Ekspor Rekap Excel</span>
          </button>
        )}
      </div>

      {visits.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8A9892] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari satuan, NPSN, nomor laporan, atau petugas..."
                className="w-full min-h-[44px] rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#0D1613] pl-10 pr-4 text-sm text-[#12201A] dark:text-[#EBF2EE] placeholder:text-[#8A9892] focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#0D1613] px-3.5 text-sm text-[#12201A] dark:text-[#EBF2EE] focus:outline-none focus:border-[#0F5C4D]"
            >
              <option value="Semua">Semua Jenis Kunjungan</option>
              {VISIT_TYPES.map((vt) => (
                <option key={vt.id} value={vt.id}>
                  {vt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E7ECEA] dark:bg-[#15221D]">
            {(
              [
                ['semua', 'Semua'],
                ['selesai', 'Selesai'],
                ['draft', 'Draft'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === val
                    ? 'bg-white dark:bg-[#0D1613] text-[#0F5C4D] dark:text-[#6EE7C8] shadow-sm'
                    : 'text-[#52615B] dark:text-[#96ABA2] hover:text-[#12201A] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {visits.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#121D19] border border-dashed border-[#C7D4CE] dark:border-[#2C4038] p-10 text-center space-y-3">
          <ClipboardList className="w-9 h-9 text-[#0F5C4D] dark:text-[#6EE7C8] mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-[#12201A] dark:text-white">
              Belum ada riwayat kunjungan
            </h2>
            <p className="text-sm text-[#52615B] dark:text-[#96ABA2]">
              Setiap kunjungan yang Anda simpan akan tampil di sini dan siap diunduh menjadi laporan PDF resmi.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartVisit}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F5C4D] dark:bg-[#15806B] text-white text-sm font-semibold hover:bg-[#0B463B] transition-colors"
          >
            Mulai Kunjungan Baru
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#121D19] border border-[#DFE6E2] dark:border-[#1F2E28] divide-y divide-[#EDF1EF] dark:divide-[#1E2C27] overflow-hidden">
          {filtered.length === 0 ? (
            <p className="p-8 text-sm text-[#52615B] dark:text-[#96ABA2] text-center">
              Tidak ditemukan laporan yang sesuai dengan filter.
            </p>
          ) : (
            filtered.map((v) => {
              const jenisLabel =
                v.jenisKunjungan === 'Lainnya' && v.jenisKunjunganLainnya
                  ? v.jenisKunjunganLainnya
                  : v.jenisKunjungan;
              return (
                <div
                  key={v.id}
                  onClick={() => onSelectVisit(v)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectVisit(v);
                  }}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFBFA] dark:hover:bg-[#172520] cursor-pointer transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-[#12201A] dark:text-white truncate">
                        {v.schoolSnapshot.nama}
                      </p>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          v.status === 'selesai'
                            ? 'text-[#0F5C4D] dark:text-[#6EE7C8]'
                            : 'text-[#B45309] dark:text-[#FBBF24]'
                        }`}
                      >
                        · {v.status === 'selesai' ? 'Selesai' : 'Draft'}
                      </span>
                    </div>
                    <p className="text-xs text-[#52615B] dark:text-[#96ABA2] truncate">
                      {v.schoolSnapshot.bentukPendidikan} · {jenisLabel} · {formatIndonesianDateShort(v.tanggalKunjungan)} · {v.waktuKunjungan}
                    </p>
                    <p className="text-[11px] font-mono text-[#6B7A74] dark:text-[#7E948B] tabular-nums truncate">
                      {useReportNumber && v.nomorLaporan ? `${v.nomorLaporan} · ` : ''}
                      {v.nomorSuratTugas ? `ST: ${v.nomorSuratTugas} · ` : ''}
                      {v.photos.length} foto · {v.lokasiGPS ? 'GPS Terverifikasi' : 'Tanpa GPS'} ·{' '}
                      {v.tandaTanganKepsek ? 'TTD Kepsek' : 'Belum TTD'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleQuickPDF(e, v)}
                      disabled={downloadingId === v.id}
                      className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#E7F2EF] dark:bg-[#18332B] text-[#0F5C4D] dark:text-[#6EE7C8] text-xs font-semibold hover:bg-[#d7eae5] dark:hover:bg-[#1F4238] disabled:opacity-60 whitespace-nowrap"
                    >
                      {downloadingId === v.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5" />
                      )}
                      <span>PDF</span>
                    </button>
                    <ChevronRight className="w-4 h-4 text-[#8A9892] hidden sm:block" />
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
