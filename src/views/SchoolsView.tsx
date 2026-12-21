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
} from 'lucide-react';
import { JENJANG_OPTIONS, type JenjangPAUD, type School } from '../types';
import { downloadDapodikTemplate, parseDapodikExcel } from '../lib/excel';

interface SchoolsViewProps {
  schools: School[];
  onBulkImport: (schools: School[]) => Promise<{ added: number; updated: number }>;
  onAddSchool: () => void;
  onEditSchool: (school: School) => void;
  onDeleteSchool: (id: string) => Promise<void>;
  onStartVisitForSchool: (school: School) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SchoolsView: React.FC<SchoolsViewProps> = ({
  schools,
  onBulkImport,
  onAddSchool,
  onEditSchool,
  onDeleteSchool,
  onStartVisitForSchool,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [jenjangFilter, setJenjangFilter] = useState<'Semua' | JenjangPAUD>('Semua');
  const [importing, setImporting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
          <h1 className="text-xl sm:text-2xl font-bold text-[#12201A] dark:text-white">
            Data Satuan Pendidikan PAUD &amp; Nonformal
          </h1>
          <p className="text-sm text-[#52615B] dark:text-[#96ABA2] mt-0.5 tabular-nums">
            {schools.length} satuan (TK/KB/SPS/TPA/PKBM/SKB) tersimpan untuk digunakan offline.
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
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-[#0F5C4D] dark:bg-[#15806B] text-white text-sm font-semibold hover:bg-[#0B463B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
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
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-sm font-medium text-[#12201A] dark:text-[#EBF2EE] hover:bg-[#F5F7F6] dark:hover:bg-[#1C2C26] whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
            <span>Template</span>
          </button>
          <button
            type="button"
            onClick={onAddSchool}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-sm font-medium text-[#12201A] dark:text-[#EBF2EE] hover:bg-[#F5F7F6] dark:hover:bg-[#1C2C26] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Manual</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#E7F2EF]/75 dark:bg-[#11241E] border border-[#CFE0DB] dark:border-[#1E3B31] px-4 py-3 text-xs text-[#12201A] dark:text-[#DCE8E2] leading-relaxed">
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
            <Search className="w-4 h-4 text-[#8A9892] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama satuan, NPSN, kecamatan, atau kepala satuan..."
              className="w-full min-h-[44px] rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#0D1613] pl-10 pr-4 text-sm text-[#12201A] dark:text-[#EBF2EE] placeholder:text-[#8A9892] focus:outline-none focus:border-[#0F5C4D]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#E7ECEA] dark:bg-[#15221D] overflow-x-auto max-w-full">
            {(['Semua', ...JENJANG_OPTIONS] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setJenjangFilter(opt)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  jenjangFilter === opt
                    ? 'bg-white dark:bg-[#0D1613] text-[#0F5C4D] dark:text-[#6EE7C8] shadow-sm'
                    : 'text-[#52615B] dark:text-[#96ABA2] hover:text-[#12201A] dark:hover:text-white'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {schools.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#121D19] border border-dashed border-[#C7D4CE] dark:border-[#2C4038] p-10 text-center space-y-3">
          <FileSpreadsheet className="w-9 h-9 text-[#0F5C4D] dark:text-[#6EE7C8] mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-[#12201A] dark:text-white">
              Belum ada data satuan pendidikan
            </h2>
            <p className="text-sm text-[#52615B] dark:text-[#96ABA2]">
              Impor file Excel Dapodik jenjang TK/KB/SPS/TPA/PKBM/SKB atau tambahkan secara manual agar siap dipilih saat kunjungan lapangan.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#0F5C4D] dark:bg-[#15806B] text-white text-sm font-semibold hover:bg-[#0B463B]"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Pilih File Excel</span>
            </button>
            <button
              type="button"
              onClick={() => downloadDapodikTemplate()}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#16231E] text-sm font-medium text-[#12201A] dark:text-[#EBF2EE]"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Template</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#121D19] border border-[#DFE6E2] dark:border-[#1F2E28] divide-y divide-[#EDF1EF] dark:divide-[#1E2C27] overflow-hidden">
          {filtered.length === 0 ? (
            <p className="p-8 text-sm text-[#52615B] dark:text-[#96ABA2] text-center">
              Tidak ada satuan pendidikan yang cocok dengan pencarian Anda.
            </p>
          ) : (
            filtered.map((s) => (
              <div
                key={s.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFBFA] dark:hover:bg-[#172520] transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-bold text-[#12201A] dark:text-white truncate">
                    {s.nama}
                  </p>
                  <p className="text-xs text-[#52615B] dark:text-[#96ABA2] font-mono tabular-nums">
                    NPSN {s.npsn} · {s.bentukPendidikan} · {s.statusSekolah}
                    {s.akreditasi ? ` · Akred. ${s.akreditasi}` : ''}
                  </p>
                  <p className="text-xs text-[#52615B] dark:text-[#96ABA2] truncate">
                    {[s.kepalaSekolah && `Kepala: ${s.kepalaSekolah}`, s.kecamatan || s.kabupatenKota]
                      .filter(Boolean)
                      .join(' · ') || s.alamat || '-'}
                  </p>
                  {s.lintang !== undefined && s.bujur !== undefined && (
                    <div className="flex items-center gap-1 text-[11px] text-[#0F5C4D] dark:text-[#6EE7C8] pt-0.5">
                      <MapPin className="w-3 h-3" />
                      <span>Titik GPS Dapodik tersedia</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStartVisitForSchool(s)}
                    className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#E7F2EF] dark:bg-[#18332B] text-[#0F5C4D] dark:text-[#6EE7C8] text-xs font-semibold hover:bg-[#d7eae5] dark:hover:bg-[#1F4238] whitespace-nowrap"
                  >
                    <ClipboardPlus className="w-3.5 h-3.5" />
                    <span>Kunjungi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditSchool(s)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-[#52615B] dark:text-[#96ABA2] hover:text-[#12201A] dark:hover:text-white"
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
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-[#52615B] dark:text-[#96ABA2] hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                      aria-label="Hapus satuan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
