import React, { useMemo, useState } from 'react';
import {
  Search,
  FileDown,
  FileSpreadsheet,
  ChevronRight,
  ChevronLeft,
  Loader2,
  ClipboardList,
  CheckCircle2,
  Eye,
  RotateCcw,
} from 'lucide-react';
import type { InspectorSettings, VisitRecord } from '../types';
import { VISIT_TYPES } from '../data/instruments';
import { formatIndonesianDateShort } from '../lib/image';
import { exportVisitsRecapToExcel } from '../lib/excel';
import { generateVisitPDF, triggerBlobDownload } from '../lib/pdf';
import { ReportPreviewModal } from '../components/ReportPreviewModal';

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
  const [sortBy, setSortBy] = useState<'terbaru' | 'terlama' | 'nama'>('terbaru');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const useReportNumber = settings.pdfFormat?.tampilkanNomorSurat !== false;

  const archivedCount = useMemo(
    () => visits.filter((v) => Boolean(v.cloudArchive)).length,
    [visits]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = visits.filter((v) => {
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
    return [...list].sort((a, b) => {
      if (sortBy === 'nama') {
        return a.schoolSnapshot.nama.localeCompare(b.schoolSnapshot.nama, 'id');
      }
      const keyA = `${a.tanggalKunjungan}T${a.waktuKunjungan || '00:00'}`;
      const keyB = `${b.tanggalKunjungan}T${b.waktuKunjungan || '00:00'}`;
      return sortBy === 'terlama' ? keyA.localeCompare(keyB) : keyB.localeCompare(keyA);
    });
  }, [visits, search, statusFilter, typeFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = filtered.length === 0 ? 0 : (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filtered.length);
  const paginatedVisits = useMemo(
    () => filtered.slice(startIndex, endIndex),
    [filtered, startIndex, endIndex]
  );

  const pageNumbers = useMemo(() => {
    const pages: Array<number | 'ellipsis'> = [];
    if (totalPages <= 5) {
      for (let p = 1; p <= totalPages; p += 1) pages.push(p);
    } else {
      pages.push(1);
      if (safePage > 3) pages.push('ellipsis');
      const start = Math.max(2, safePage - 1);
      const end = Math.min(totalPages - 1, safePage + 1);
      for (let p = start; p <= end; p += 1) pages.push(p);
      if (safePage < totalPages - 2) pages.push('ellipsis');
      pages.push(totalPages);
    }
    return pages;
  }, [totalPages, safePage]);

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
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white">
            Riwayat & Laporan PDF
          </h1>
          <p className="text-sm text-[#4E5D78] dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {visits.length} dokumentasi tersimpan ·{' '}
            {visits.filter((v) => v.status === 'selesai').length} selesai ·{' '}
            {visits.filter((v) => v.status === 'draft').length} draft
            {archivedCount > 0 ? ` · ${archivedCount} di Drive` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#D1DDF7] dark:border-[#243761] bg-[#EEF3FF] dark:bg-[#162445] text-sm font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] whitespace-nowrap shrink-0 transition-colors"
          >
            <Eye className="w-4 h-4" />
            <span>Preview Format</span>
          </button>
          {visits.length > 0 && (
            <button
              type="button"
              onClick={() => {
                exportVisitsRecapToExcel(filtered);
                onNotify('success', 'Rekap kunjungan berhasil diekspor ke Excel.');
              }}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-sm font-semibold text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
              <span>Ekspor Rekap Excel</span>
            </button>
          )}
        </div>
      </div>

      {visits.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Cari satuan, NPSN, nomor laporan, atau petugas..."
                className="w-full min-h-[44px] rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0B1222] pl-10 pr-4 text-sm text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter jenis kunjungan"
              className="min-h-[44px] rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0B1222] px-3.5 text-sm text-[#0F172A] dark:text-[#EEF2F9] focus:outline-none focus:border-[#1E40AF]"
            >
              <option value="Semua">Semua Jenis Kunjungan</option>
              {VISIT_TYPES.map((vt) => (
                <option key={vt.id} value={vt.id}>
                  {vt.label}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as 'terbaru' | 'terlama' | 'nama');
                setCurrentPage(1);
              }}
              aria-label="Urutkan laporan"
              className="min-h-[44px] rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0B1222] px-3.5 text-sm text-[#0F172A] dark:text-[#EEF2F9] focus:outline-none focus:border-[#1E40AF]"
            >
              <option value="terbaru">Urut: Terbaru</option>
              <option value="terlama">Urut: Terlama</option>
              <option value="nama">Urut: Nama A–Z</option>
            </select>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E6ECF5] dark:bg-[#152038]">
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
                onClick={() => {
                  setStatusFilter(val);
                  setCurrentPage(1);
                }}
                className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === val
                    ? 'bg-white dark:bg-[#0B1222] text-[#1E40AF] dark:text-[#60A5FA] shadow-sm'
                    : 'text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {visits.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-dashed border-[#C6D3E8] dark:border-[#2B3F63] p-10 text-center space-y-3">
          <ClipboardList className="w-9 h-9 text-[#1E40AF] dark:text-[#60A5FA] mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
              Belum ada riwayat kunjungan
            </h2>
            <p className="text-sm text-[#4E5D78] dark:text-[#94A3B8]">
              Setiap kunjungan yang Anda simpan akan tampil di sini dan siap diunduh menjadi laporan PDF resmi.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartVisit}
            className="min-h-[44px] px-5 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] transition-colors"
          >
            Mulai Kunjungan Baru
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] divide-y divide-[#E9EEF7] dark:divide-[#1E2B45] overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-[#4E5D78] dark:text-[#94A3B8]">
                Tidak ditemukan laporan yang sesuai dengan filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('semua');
                  setTypeFilter('Semua');
                  setSortBy('terbaru');
                  setCurrentPage(1);
                }}
                className="min-h-[38px] px-4 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#EEF3FF] dark:hover:bg-[#162445] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filter</span>
              </button>
            </div>
          ) : (
            paginatedVisits.map((v, idx) => {
              const jenisLabel =
                v.jenisKunjungan === 'Lainnya' && v.jenisKunjunganLainnya
                  ? v.jenisKunjunganLainnya
                  : v.jenisKunjungan;
              return (
                <div
                  key={`${v.id}-${safePage}`}
                  onClick={() => onSelectVisit(v)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectVisit(v);
                  }}
                  style={{ animationDelay: `${Math.min(idx * 28, 220)}ms` }}
                  className="anim-row-enter p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F9FC] dark:hover:bg-[#17233E] cursor-pointer transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                        {v.schoolSnapshot.nama}
                      </p>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          v.status === 'selesai'
                            ? 'text-[#1E40AF] dark:text-[#60A5FA]'
                            : 'text-[#EA580C] dark:text-[#FB923C]'
                        }`}
                      >
                        · {v.status === 'selesai' ? 'Selesai' : 'Draft'}
                      </span>
                    </div>
                    <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] truncate">
                      {v.schoolSnapshot.bentukPendidikan} · {jenisLabel} · {formatIndonesianDateShort(v.tanggalKunjungan)} · {v.waktuKunjungan}
                    </p>
                    <p className="text-[11px] font-mono text-[#64748B] dark:text-[#7C8DA8] tabular-nums truncate">
                      {useReportNumber && v.nomorLaporan ? `${v.nomorLaporan} · ` : ''}
                      {v.nomorSuratTugas ? `ST: ${v.nomorSuratTugas} · ` : ''}
                      {v.photos.length} foto · {v.lokasiGPS ? 'GPS Terverifikasi' : 'Tanpa GPS'} ·{' '}
                      {v.tandaTanganKepsek ? 'TTD Kepsek' : 'Belum TTD'}
                      {v.cloudArchive ? (
                        <span className="inline-flex items-center gap-1 ml-1.5 text-[#1E40AF] dark:text-[#60A5FA] font-semibold">
                          · <CheckCircle2 className="w-3 h-3 inline" /> Drive
                        </span>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleQuickPDF(e, v)}
                      disabled={downloadingId === v.id}
                      className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-xs font-semibold hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] disabled:opacity-60 whitespace-nowrap"
                    >
                      {downloadingId === v.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5" />
                      )}
                      <span>PDF</span>
                    </button>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] hidden sm:block" />
                  </div>
                </div>
              );
            })
          )}

          {filtered.length > 0 && (
            <div className="px-4 py-3.5 bg-[#F7F9FC] dark:bg-[#0B1222]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                <label className="inline-flex items-center gap-2 whitespace-nowrap">
                  <span>Tampilkan</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    aria-label="Jumlah laporan per halaman"
                    className="min-h-[34px] rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] px-2.5 text-xs font-semibold text-[#0F172A] dark:text-[#EEF2F9] focus:outline-none focus:border-[#1E40AF] tabular-nums"
                  >
                    {[5, 10, 25, 50].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                  <span>data</span>
                </label>
                <span className="tabular-nums">
                  Menampilkan <strong className="text-[#0F172A] dark:text-white">{startIndex + 1}–{endIndex}</strong> dari{' '}
                  <strong className="text-[#0F172A] dark:text-white">{filtered.length}</strong> laporan
                </span>
              </div>

              <div className="flex items-center gap-1 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {pageNumbers.map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="min-w-[28px] text-center text-xs text-[#64748B] dark:text-[#8A9BB8] select-none"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCurrentPage(item)}
                      aria-current={item === safePage ? 'page' : undefined}
                      className={`min-h-[36px] min-w-[36px] px-2 inline-flex items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                        item === safePage
                          ? 'bg-[#1E40AF] dark:bg-[#2563EB] text-white shadow-sm'
                          : 'border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showPreview && (
        <ReportPreviewModal
          settings={settings}
          onClose={() => setShowPreview(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
