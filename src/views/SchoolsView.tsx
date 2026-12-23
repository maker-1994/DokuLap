import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Plus,
  Search,
  Pencil,
  Trash2,
  ClipboardPlus,
  Loader2,
  MapPin,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  RotateCcw,
} from 'lucide-react';
import { JENJANG_OPTIONS, type JenjangPAUD, type School } from '../types';
import { downloadDapodikTemplate, exportSchoolsToExcel, parseDapodikExcel } from '../lib/excel';
import { formatSyncTime, isCloudConfigured, loadCloudConfig } from '../lib/cloudSync';
import { copyTextToClipboard } from '../lib/pwa';

interface SchoolsViewProps {
  schools: School[];
  onBulkImport: (schools: School[]) => Promise<{ added: number; updated: number }>;
  onAddSchool: () => void;
  onEditSchool: (school: School) => void;
  onDeleteSchool: (id: string) => Promise<void>;
  onStartVisitForSchool: (school: School) => void;
  onSyncSheets: () => Promise<void>;
  onOpenSettings: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SchoolsView: React.FC<SchoolsViewProps> = ({
  schools,
  onBulkImport,
  onAddSchool,
  onEditSchool,
  onDeleteSchool,
  onStartVisitForSchool,
  onSyncSheets,
  onOpenSettings,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [jenjangFilter, setJenjangFilter] = useState<'Semua' | JenjangPAUD>('Semua');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [importing, setImporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cloudCfg = loadCloudConfig();
  const cloudReady = isCloudConfigured(cloudCfg);

  const handleCopyNpsn = async (school: School) => {
    const ok = await copyTextToClipboard(school.npsn);
    if (ok) {
      setCopiedId(school.id);
      onNotify('info', `NPSN ${school.npsn} (${school.nama}) disalin.`);
      setTimeout(() => setCopiedId((prev) => (prev === school.id ? null : prev)), 1800);
    }
  };

  const handleSyncClick = async () => {
    if (!cloudReady) {
      onNotify('info', 'Atur URL Web App & Kode Akses terlebih dahulu di menu Setelan.');
      onOpenSettings();
      return;
    }
    setSyncing(true);
    try {
      await onSyncSheets();
    } finally {
      setSyncing(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schools.filter((s) => {
      if (jenjangFilter !== 'Semua' && s.bentukPendidikan !== jenjangFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        s.npsn.toLowerCase().includes(q) ||
        s.kecamatan.toLowerCase().includes(q) ||
        s.kepalaSekolah.toLowerCase().includes(q)
      );
    });
  }, [schools, search, jenjangFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = filtered.length === 0 ? 0 : (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filtered.length);
  const paginatedSchools = useMemo(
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    try {
      const result = await parseDapodikExcel(file);
      const { added, updated } = await onBulkImport(result.schools);
      const extra =
        result.nonPaudSkipped > 0
          ? ` (${result.nonPaudSkipped} baris di luar TK/KB/SPS/TPA/PKBM/SKB dilewati)`
          : '';
      onNotify(
        'success',
        `Impor Dapodik selesai: ${added} satuan baru, ${updated} diperbarui dari "${result.sheetName}"${extra}.`
      );
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white">
            Data Satuan Pendidikan PAUD &amp; Nonformal
          </h1>
          <p className="text-sm text-[#4E5D78] dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {schools.length} satuan (TK/KB/SPS/TPA/PKBM/SKB) tersimpan lokal
            {cloudReady ? ` · Sync Database: ${formatSyncTime(cloudCfg.lastSyncedAt)}` : ' untuk digunakan offline.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleSyncClick}
            disabled={syncing}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#FDBA74] dark:border-[#9A3412] bg-[#FFF3EB] dark:bg-[#2A160B] text-sm font-semibold text-[#C2410C] dark:text-[#FB923C] hover:bg-[#FFE7D6] dark:hover:bg-[#3A1E0E] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span>Sinkron Database</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            <span>Impor Excel Dapodik</span>
          </button>
          <button
            type="button"
            onClick={() => {
              downloadDapodikTemplate();
              onNotify('info', 'Template Excel Dapodik PAUD & Nonformal berhasil diunduh.');
            }}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-sm font-medium text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
            <span>Template</span>
          </button>
          {schools.length > 0 && (
            <button
              type="button"
              onClick={() => {
                exportSchoolsToExcel(filtered);
                onNotify('success', `Data ${filtered.length} satuan berhasil diekspor ke Excel.`);
              }}
              className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-sm font-medium text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C]" />
              <span>Ekspor</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddSchool}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-sm font-medium text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Manual</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#EEF3FF]/75 dark:bg-[#122042] border border-[#D1DDF7] dark:border-[#243761] px-4 py-3 text-xs text-[#0F172A] dark:text-[#DDE6F5] leading-relaxed">
        Mendukung file Excel ekspor Dapodik (<strong>.xlsx, .xls, .csv</strong>) khusus jenjang{' '}
        <strong>TK, KB, SPS, TPA, PKBM, dan SKB</strong>. Kolom dikenali otomatis termasuk{' '}
        <span className="font-mono">NPSN</span>, <span className="font-mono">Nama Satuan Pendidikan</span>,{' '}
        <span className="font-mono">Bentuk Pendidikan</span>, <span className="font-mono">Kepala Sekolah</span>,{' '}
        <span className="font-mono">Alamat</span>, <span className="font-mono">Lintang</span>, dan{' '}
        <span className="font-mono">Bujur</span>.
      </div>

      {schools.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari nama satuan, NPSN, kecamatan, atau kepala satuan..."
              className="w-full min-h-[44px] rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0B1222] pl-10 pr-4 text-sm text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#E6ECF5] dark:bg-[#152038] overflow-x-auto max-w-full">
            {(['Semua', ...JENJANG_OPTIONS] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setJenjangFilter(opt);
                  setCurrentPage(1);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  jenjangFilter === opt
                    ? 'bg-white dark:bg-[#0B1222] text-[#1E40AF] dark:text-[#60A5FA] shadow-sm'
                    : 'text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {schools.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-dashed border-[#C6D3E8] dark:border-[#2B3F63] p-10 text-center space-y-3">
          <FileSpreadsheet className="w-9 h-9 text-[#1E40AF] dark:text-[#60A5FA] mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
              Belum ada data satuan pendidikan
            </h2>
            <p className="text-sm text-[#4E5D78] dark:text-[#94A3B8]">
              Impor file Excel Dapodik jenjang TK/KB/SPS/TPA/PKBM/SKB atau tambahkan secara manual agar siap dipilih saat kunjungan lapangan.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082]"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Pilih File Excel</span>
            </button>
            <button
              type="button"
              onClick={() => downloadDapodikTemplate()}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-sm font-medium text-[#0F172A] dark:text-[#EEF2F9]"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Template</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] divide-y divide-[#E9EEF7] dark:divide-[#1E2B45] overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-[#4E5D78] dark:text-[#94A3B8]">
                Tidak ada satuan pendidikan yang cocok dengan pencarian Anda.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setJenjangFilter('Semua');
                  setCurrentPage(1);
                }}
                className="min-h-[38px] px-4 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#EEF3FF] dark:hover:bg-[#162445] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filter</span>
              </button>
            </div>
          ) : (
            paginatedSchools.map((s, idx) => (
              <div
                key={`${s.id}-${safePage}`}
                style={{ animationDelay: `${Math.min(idx * 28, 220)}ms` }}
                className="anim-row-enter p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F9FC] dark:hover:bg-[#17233E] transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                    {s.nama}
                  </p>
                  <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] font-mono tabular-nums flex items-center gap-1.5 flex-wrap">
                    <span>
                      NPSN {s.npsn} · {s.bentukPendidikan} · {s.statusSekolah}
                      {s.akreditasi ? ` · Akred. ${s.akreditasi}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyNpsn(s)}
                      className="inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:underline"
                      title="Salin NPSN"
                      aria-label={`Salin NPSN ${s.npsn}`}
                    >
                      {copiedId === s.id ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </p>
                  <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] truncate">
                    {[s.kepalaSekolah && `Kepala: ${s.kepalaSekolah}`, s.kecamatan || s.kabupatenKota]
                      .filter(Boolean)
                      .join(' · ') || s.alamat || '-'}
                  </p>
                  {s.lintang !== undefined && s.bujur !== undefined && (
                    <div className="flex items-center gap-1 text-[11px] text-[#1E40AF] dark:text-[#60A5FA] pt-0.5">
                      <MapPin className="w-3 h-3" />
                      <span>Titik GPS Dapodik tersedia</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStartVisitForSchool(s)}
                    className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-xs font-semibold hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] whitespace-nowrap"
                  >
                    <ClipboardPlus className="w-3.5 h-3.5" />
                    <span>Kunjungi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditSchool(s)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                    aria-label="Edit satuan"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === s.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteSchool(s.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[40px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold"
                    >
                      Hapus
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(s.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                      aria-label="Hapus satuan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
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
                    aria-label="Jumlah data per halaman"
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
                  <strong className="text-[#0F172A] dark:text-white">{filtered.length}</strong> satuan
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
    </div>
  );
};
