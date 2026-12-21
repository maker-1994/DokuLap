import React, { useMemo } from 'react';
import {
  Plus,
  FileSpreadsheet,
  ChevronRight,
  MapPin,
  Camera,
  Mic,
  PenTool,
  ClipboardCheck,
  Building2,
  FileText,
  ArrowUpRight,
} from 'lucide-react';
import { JENJANG_OPTIONS, type School, type VisitRecord, type VisitType } from '../types';
import { VISIT_TYPES } from '../data/instruments';
import { formatIndonesianDateShort } from '../lib/image';
import {
  OvalHorizontalBarChart,
  OvalRingChart,
  OvalVerticalBarChart,
  type OvalMonthPoint,
} from '../components/OvalCharts';

const HERO_IMG = '/src/assets/images/school_courtyard_banner_1797864953762.jpg';
const DESK_IMG = '/src/assets/images/supervision_report_desk_1797864953554.jpg';

const JENJANG_META: Record<string, { label: string; color: string; gradientTo: string }> = {
  TK: { label: 'Taman Kanak-Kanak', color: '#0F5C4D', gradientTo: '#24947C' },
  KB: { label: 'Kelompok Bermain', color: '#0E7490', gradientTo: '#22A8C9' },
  SPS: { label: 'Satuan PAUD Sejenis', color: '#2563EB', gradientTo: '#60A5FA' },
  TPA: { label: 'Taman Penitipan Anak', color: '#0D9488', gradientTo: '#2DD4BF' },
  PKBM: { label: 'Pusat Kegiatan Belajar', color: '#B45309', gradientTo: '#F59E0B' },
  SKB: { label: 'Sanggar Kegiatan Belajar', color: '#475569', gradientTo: '#94A3B8' },
};

const VISIT_TYPE_COLORS: Record<string, { color: string; gradientTo: string }> = {
  'Monitoring Pembelajaran': { color: '#0F5C4D', gradientTo: '#279B82' },
  'Verifikasi Sarana Prasarana': { color: '#0E7490', gradientTo: '#38BDF8' },
  'Evaluasi Sarana Prasarana': { color: '#B45309', gradientTo: '#FBBF24' },
  'Supervisi Kelembagaan': { color: '#1D4ED8', gradientTo: '#60A5FA' },
  Lainnya: { color: '#475569', gradientTo: '#94A3B8' },
};

interface HomeViewProps {
  schools: School[];
  visits: VisitRecord[];
  inspectorName: string;
  onStartVisit: (presetType?: VisitType) => void;
  onOpenSchools: () => void;
  onOpenHistory: () => void;
  onSelectVisit: (visit: VisitRecord) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  schools,
  visits,
  inspectorName,
  onStartVisit,
  onOpenSchools,
  onOpenHistory,
  onSelectVisit,
}) => {
  const completedCount = visits.filter((v) => v.status === 'selesai').length;
  const draftCount = visits.filter((v) => v.status === 'draft').length;
  const photoCount = visits.reduce((acc, v) => acc + v.photos.length, 0);
  const recentVisits = visits.slice(0, 5);

  const visitedSchoolCount = useMemo(() => {
    const ids = new Set(visits.map((v) => v.schoolId));
    return ids.size;
  }, [visits]);

  const schoolCoveragePct =
    schools.length > 0 ? Math.min(100, Math.round((visitedSchoolCount / schools.length) * 100)) : 0;
  const completionPct =
    visits.length > 0 ? Math.round((completedCount / visits.length) * 100) : 0;
  const draftPct =
    visits.length > 0 ? Math.round((draftCount / visits.length) * 100) : 0;

  const jenjangCounts = useMemo(() => {
    const map: Record<string, number> = {
      TK: 0,
      KB: 0,
      SPS: 0,
      TPA: 0,
      PKBM: 0,
      SKB: 0,
    };
    schools.forEach((s) => {
      if (map[s.bentukPendidikan] !== undefined) map[s.bentukPendidikan] += 1;
    });
    return map;
  }, [schools]);

  const evalSummary = useMemo(() => {
    let baik = 0;
    let perbaikan = 0;
    let kritis = 0;
    visits.forEach((v) => {
      v.evaluasiItems.forEach((it) => {
        if (it.status === 'Baik') baik += 1;
        else if (it.status === 'Perlu Perbaikan') perbaikan += 1;
        else if (it.status === 'Kritis') kritis += 1;
      });
    });
    return { baik, perbaikan, kritis, total: baik + perbaikan + kritis };
  }, [visits]);

  const monthlyTrend = useMemo<OvalMonthPoint[]>(() => {
    const now = new Date();
    const months: OvalMonthPoint[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('id-ID', { month: 'short' }).replace('.', '');
      const fullLabel = d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
      months.push({ key, label, fullLabel, total: 0, selesai: 0 });
    }
    const idxMap = new Map(months.map((m, i) => [m.key, i]));
    visits.forEach((v) => {
      const key = (v.tanggalKunjungan || '').slice(0, 7);
      const idx = idxMap.get(key);
      if (idx !== undefined) {
        months[idx].total += 1;
        if (v.status === 'selesai') months[idx].selesai += 1;
      }
    });
    return months;
  }, [visits]);

  const visitTypeDistribution = useMemo(() => {
    const counts = new Map<VisitType, number>();
    VISIT_TYPES.forEach((vt) => counts.set(vt.id, 0));
    visits.forEach((v) => {
      counts.set(v.jenisKunjungan, (counts.get(v.jenisKunjungan) || 0) + 1);
    });
    return VISIT_TYPES.map((vt) => ({
      id: vt.id,
      label: vt.label,
      value: counts.get(vt.id) || 0,
      color: VISIT_TYPE_COLORS[vt.id]?.color || '#0F5C4D',
      gradientTo: VISIT_TYPE_COLORS[vt.id]?.gradientTo || '#279B82',
      onClick: () => onStartVisit(vt.id),
    }));
  }, [visits, onStartVisit]);

  const ringSegments =
    evalSummary.total > 0
      ? [
          { id: 'baik', label: 'Baik', value: evalSummary.baik, color: '#0F5C4D' },
          { id: 'perbaikan', label: 'Perlu Perbaikan', value: evalSummary.perbaikan, color: '#D97706' },
          { id: 'kritis', label: 'Kritis', value: evalSummary.kritis, color: '#DC2626' },
        ]
      : [
          { id: 'selesai', label: 'Laporan Selesai', value: completedCount, color: '#0F5C4D' },
          { id: 'draft', label: 'Draft Aktif', value: draftCount, color: '#D97706' },
        ];

  const ringCenterValue =
    evalSummary.total > 0
      ? `${Math.round((evalSummary.baik / evalSummary.total) * 100)}%`
      : visits.length > 0
        ? `${completionPct}%`
        : '0';

  const ringCenterLabel =
    evalSummary.total > 0
      ? 'Aspek Baik'
      : visits.length > 0
        ? 'Laporan Selesai'
        : 'Belum ada nilai';

  const total6Months = monthlyTrend.reduce((acc, m) => acc + m.total, 0);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Executive Hero Split */}
      <section className="rounded-3xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-xs">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[#0F5C4D] dark:text-[#6EE7C8]">
              DokuLap · Dokumentasi Lapangan PAUD &amp; Nonformal
            </p>
            <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight text-[#12201A] dark:text-white text-balance leading-[1.18]">
              {inspectorName
                ? `Selamat bertugas, ${inspectorName}`
                : 'Dokumentasi kunjungan TK, KB, SPS, TPA & PKBM/SKB dalam satu ruang kerja'}
            </h1>
            <p className="text-sm sm:text-[15px] text-[#52615B] dark:text-[#A4B8AF] max-w-[60ch] leading-relaxed">
              Pantau capaian lapangan, rekam bukti foto, dikte suara, verifikasi GPS, tanda tangan digital, hingga terbitkan PDF resmi lengkap dengan dasar kegiatan dan kop dinas.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onStartVisit()}
              className="min-h-[48px] px-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#0F5C4D] dark:bg-[#14806A] text-white text-sm font-semibold hover:bg-[#0B463B] dark:hover:bg-[#106B58] active:scale-[0.99] transition-all whitespace-nowrap shrink-0 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Mulai Kunjungan Baru</span>
            </button>
            <button
              type="button"
              onClick={onOpenSchools}
              className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-full border border-[#D8E2DD] dark:border-[#24362F] bg-[#F8FAF9] dark:bg-[#14201C] text-[#12201A] dark:text-[#EBF2EE] text-sm font-semibold hover:bg-[#EDF2EF] dark:hover:bg-[#1B2B25] transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
              <span>Impor Excel Dapodik</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[200px] lg:min-h-full bg-[#DCE6E2] dark:bg-[#192822]">
          <img
            src={HERO_IMG}
            alt="Gedung satuan pendidikan PAUD dan Nonformal di pagi hari"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover absolute inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#071510]/90 via-[#071510]/30 to-transparent flex flex-col justify-end p-6">
            <div className="space-y-2.5 text-white">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-white/80">Cakupan Kunjungan Satuan</p>
                  <p className="text-2xl font-bold tabular-nums leading-tight">
                    {visitedSchoolCount}{' '}
                    <span className="text-sm font-medium text-white/80">
                      / {schools.length} satuan
                    </span>
                  </p>
                </div>
                <span className="text-lg font-mono font-bold tabular-nums text-[#6EE7C8]">
                  {schoolCoveragePct}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/20 p-0.5 overflow-hidden backdrop-blur-xs">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#6EE7C8] transition-all duration-500"
                  style={{ width: `${schoolCoveragePct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Modern KPI Strip with Mini Oval Bars */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onOpenSchools}
          className="text-left rounded-2xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] p-4 sm:p-5 hover:border-[#0F5C4D]/45 dark:hover:border-[#6EE7C8]/40 transition-all group"
        >
          <div className="flex items-center justify-between text-[#52615B] dark:text-[#96ABA2]">
            <span className="text-xs font-semibold">Satuan Terdaftar</span>
            <Building2 className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#12201A] dark:text-white mt-2.5 tabular-nums tracking-tight">
            {schools.length}
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#EBF1EE] dark:bg-[#192822] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0F5C4D] to-[#279B82] transition-all duration-500"
              style={{ width: `${schools.length > 0 ? Math.max(12, schoolCoveragePct) : 0}%` }}
            />
          </div>
          <p className="text-[11px] text-[#6B7A74] dark:text-[#89A096] mt-2 tabular-nums truncate">
            {visitedSchoolCount} terkunjungi · TK/KB/SPS/TPA/PKBM/SKB
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="text-left rounded-2xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] p-4 sm:p-5 hover:border-[#0F5C4D]/45 dark:hover:border-[#6EE7C8]/40 transition-all group"
        >
          <div className="flex items-center justify-between text-[#52615B] dark:text-[#96ABA2]">
            <span className="text-xs font-semibold">Laporan Selesai</span>
            <FileText className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#12201A] dark:text-white mt-2.5 tabular-nums tracking-tight">
            {completedCount}
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#EBF1EE] dark:bg-[#192822] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0F5C4D] to-[#34D399] transition-all duration-500"
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <p className="text-[11px] text-[#6B7A74] dark:text-[#89A096] mt-2 tabular-nums">
            {completionPct}% dari total laporan
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="text-left rounded-2xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] p-4 sm:p-5 hover:border-[#D97706]/45 transition-all group"
        >
          <div className="flex items-center justify-between text-[#52615B] dark:text-[#96ABA2]">
            <span className="text-xs font-semibold">Draft Tersimpan</span>
            <ClipboardCheck className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24]" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#12201A] dark:text-white mt-2.5 tabular-nums tracking-tight">
            {draftCount}
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#EBF1EE] dark:bg-[#192822] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D97706] to-[#FBBF24] transition-all duration-500"
              style={{ width: `${draftPct}%` }}
            />
          </div>
          <p className="text-[11px] text-[#6B7A74] dark:text-[#89A096] mt-2 tabular-nums">
            {draftPct}% menunggu penyelesaian
          </p>
        </button>

        <div className="rounded-2xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#52615B] dark:text-[#96ABA2]">
            <span className="text-xs font-semibold">Foto Bukti</span>
            <Camera className="w-4 h-4 text-[#0E7490] dark:text-[#38BDF8]" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#12201A] dark:text-white mt-2.5 tabular-nums tracking-tight">
            {photoCount}
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#EBF1EE] dark:bg-[#192822] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0E7490] to-[#38BDF8] transition-all duration-500"
              style={{ width: `${photoCount > 0 ? Math.min(100, Math.round((photoCount / Math.max(visits.length * 4, photoCount)) * 100)) : 0}%` }}
            />
          </div>
          <p className="text-[11px] text-[#6B7A74] dark:text-[#89A096] mt-2 tabular-nums">
            Rata-rata {visits.length > 0 ? (photoCount / visits.length).toFixed(1) : '0'} foto/kunjungan
          </p>
        </div>
      </section>

      {/* Oval Charts Row 1: Monthly Vertical Oval Bars + Oval Ring Gauge */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#12201A] dark:text-white">
                Tren Kunjungan 6 Bulan Terakhir
              </h2>
              <p className="text-xs text-[#6B7A74] dark:text-[#89A096] mt-0.5">
                Ketuk atau arahkan kursor ke batang oval untuk rincian per bulan.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#0F5C4D] dark:text-[#6EE7C8] tabular-nums whitespace-nowrap">
              {total6Months} kunjungan
            </span>
          </div>

          <OvalVerticalBarChart data={monthlyTrend} />
        </section>

        <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#12201A] dark:text-white">
              {evalSummary.total > 0 ? 'Ringkasan Hasil Evaluasi' : 'Proporsi Status Laporan'}
            </h2>
            <p className="text-xs text-[#6B7A74] dark:text-[#89A096] mt-0.5">
              {evalSummary.total > 0
                ? `${evalSummary.total} aspek penilaian tercatat di seluruh laporan.`
                : 'Menampilkan rasio laporan selesai dan draft aktif.'}
            </p>
          </div>

          <OvalRingChart
            segments={ringSegments}
            centerValue={ringCenterValue}
            centerLabel={ringCenterLabel}
            emptyLabel="Belum ada laporan"
            unit={evalSummary.total > 0 ? 'aspek' : 'laporan'}
          />
        </section>
      </div>

      {/* Oval Charts Row 2: Horizontal Oval Bars (Jenjang & Jenis Kunjungan) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <section className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#12201A] dark:text-white">
                Sebaran Jenjang / Bentuk Satuan
              </h2>
              <p className="text-xs text-[#6B7A74] dark:text-[#89A096] mt-0.5">
                TK, KB, SPS, TPA, PKBM &amp; SKB terdaftar di perangkat.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSchools}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C4D] dark:text-[#6EE7C8] hover:underline whitespace-nowrap shrink-0"
            >
              Kelola
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <OvalHorizontalBarChart
            unit="satuan"
            items={JENJANG_OPTIONS.map((j) => ({
              id: j,
              label: j,
              sublabel: JENJANG_META[j]?.label,
              value: jenjangCounts[j] || 0,
              color: JENJANG_META[j]?.color || '#0F5C4D',
              gradientTo: JENJANG_META[j]?.gradientTo || '#279B82',
              onClick: onOpenSchools,
            }))}
          />
        </section>

        <section className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#12201A] dark:text-white">
                Distribusi Jenis Kunjungan
              </h2>
              <p className="text-xs text-[#6B7A74] dark:text-[#89A096] mt-0.5">
                Ketuk salah satu baris untuk langsung mencatat kunjungan baru.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C4D] dark:text-[#6EE7C8] hover:underline whitespace-nowrap shrink-0"
            >
              Riwayat
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <OvalHorizontalBarChart unit="x" items={visitTypeDistribution} />
        </section>
      </div>

      {/* Operational Bottom Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EDF2EF] dark:border-[#1B2923]">
              <h2 className="text-base font-bold text-[#12201A] dark:text-white">
                Akses Cepat Kunjungan
              </h2>
            </div>
            <div className="divide-y divide-[#EDF2EF] dark:divide-[#1B2923]">
              {VISIT_TYPES.map((vt) => (
                <button
                  key={vt.id}
                  type="button"
                  onClick={() => onStartVisit(vt.id)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F7F5] dark:hover:bg-[#14201C] transition-colors min-h-[58px]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#12201A] dark:text-white">
                      {vt.label}
                    </p>
                    <p className="text-xs text-[#6B7A74] dark:text-[#89A096] mt-0.5 line-clamp-1">
                      {vt.ringkasan}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#8A9892] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-[#E7F2EF]/80 dark:bg-[#11241E] border border-[#CFE0DB] dark:border-[#1E3B31] p-5 space-y-3">
            <p className="text-xs font-bold text-[#0F5C4D] dark:text-[#6EE7C8]">
              Fitur Lapangan Terintegrasi
            </p>
            <div className="grid grid-cols-4 gap-2 text-[11px] text-[#12201A] dark:text-[#EBF2EE]">
              <div className="flex flex-col gap-1">
                <MapPin className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
                <span className="font-semibold leading-tight">GPS</span>
              </div>
              <div className="flex flex-col gap-1">
                <Mic className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
                <span className="font-semibold leading-tight">Dikte Suara</span>
              </div>
              <div className="flex flex-col gap-1">
                <Camera className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
                <span className="font-semibold leading-tight">Foto Bukti</span>
              </div>
              <div className="flex flex-col gap-1">
                <PenTool className="w-4 h-4 text-[#0F5C4D] dark:text-[#6EE7C8]" />
                <span className="font-semibold leading-tight">TTD &amp; PDF</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#12201A] dark:text-white">
              Kunjungan Terbaru
            </h2>
            {visits.length > 0 && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-xs font-semibold text-[#0F5C4D] dark:text-[#6EE7C8] hover:underline whitespace-nowrap"
              >
                Lihat Semua
              </button>
            )}
          </div>

          {recentVisits.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 relative min-h-[175px] bg-[#E8EEEC] dark:bg-[#182620]">
                <img
                  src={DESK_IMG}
                  alt="Meja kerja supervisi pendidikan dengan tablet dan papan catatan"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover absolute inset-0"
                />
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-center gap-3">
                <h3 className="text-base font-bold text-[#12201A] dark:text-white">
                  Belum ada dokumentasi kunjungan
                </h3>
                <p className="text-sm text-[#52615B] dark:text-[#96ABA2] leading-relaxed">
                  {schools.length === 0
                    ? 'Mulai dengan mengimpor file Excel Dapodik (TK/KB/SPS/TPA/PKBM/SKB) atau tambahkan satuan secara manual, lalu catat kunjungan pertama Anda.'
                    : 'Data satuan PAUD & Nonformal sudah siap. Pilih satuan dan mulai catat kunjungan pertama Anda untuk menerbitkan laporan PDF resmi.'}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {schools.length === 0 ? (
                    <button
                      type="button"
                      onClick={onOpenSchools}
                      className="min-h-[44px] px-5 rounded-full bg-[#0F5C4D] dark:bg-[#14806A] text-white text-sm font-semibold hover:bg-[#0B463B] transition-colors"
                    >
                      Kelola Data Satuan
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStartVisit()}
                      className="min-h-[44px] px-5 rounded-full bg-[#0F5C4D] dark:bg-[#14806A] text-white text-sm font-semibold hover:bg-[#0B463B] transition-colors"
                    >
                      Catat Kunjungan Pertama
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-[#0F1815] border border-[#E1E8E4] dark:border-[#1B2923] divide-y divide-[#EDF2EF] dark:divide-[#1B2923] overflow-hidden">
              {recentVisits.map((v) => {
                const jenisLabel =
                  v.jenisKunjungan === 'Lainnya' && v.jenisKunjunganLainnya
                    ? v.jenisKunjunganLainnya
                    : v.jenisKunjungan;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectVisit(v)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F4F7F5] dark:hover:bg-[#14201C] transition-colors min-h-[72px]"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-bold text-[#12201A] dark:text-white truncate">
                        {v.schoolSnapshot.nama}
                      </p>
                      <p className="text-xs text-[#52615B] dark:text-[#96ABA2] truncate">
                        {v.schoolSnapshot.bentukPendidikan} · {jenisLabel} · {formatIndonesianDateShort(v.tanggalKunjungan)} · {v.photos.length} foto
                      </p>
                      {v.nomorSuratTugas && (
                        <p className="text-[11px] font-mono text-[#6B7A74] dark:text-[#7E948B] truncate tabular-nums">
                          ST: {v.nomorSuratTugas}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          v.status === 'selesai'
                            ? 'text-[#0F5C4D] dark:text-[#6EE7C8]'
                            : 'text-[#B45309] dark:text-[#FBBF24]'
                        }`}
                      >
                        {v.status === 'selesai' ? 'Selesai' : 'Draft'}
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#8A9892]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
