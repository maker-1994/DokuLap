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
import { AnimatedNumber } from '../components/AnimatedNumber';

import HERO_IMG from '../assets/images/school_courtyard_banner_1797864953762.jpg';
import DESK_IMG from '../assets/images/supervision_report_desk_1797864953554.jpg';

const JENJANG_META: Record<string, { label: string; color: string; gradientTo: string }> = {
  TK: { label: 'Taman Kanak-Kanak', color: '#1E40AF', gradientTo: '#3B82F6' },
  KB: { label: 'Kelompok Bermain', color: '#2563EB', gradientTo: '#60A5FA' },
  SPS: { label: 'Satuan PAUD Sejenis', color: '#EA580C', gradientTo: '#FB923C' },
  TPA: { label: 'Taman Penitipan Anak', color: '#0284C7', gradientTo: '#38BDF8' },
  PKBM: { label: 'Pusat Kegiatan Belajar', color: '#C2410C', gradientTo: '#F97316' },
  SKB: { label: 'Sanggar Kegiatan Belajar', color: '#334155', gradientTo: '#64748B' },
};

const VISIT_TYPE_COLORS: Record<string, { color: string; gradientTo: string }> = {
  'Monitoring Pembelajaran': { color: '#1E40AF', gradientTo: '#3B82F6' },
  'Verifikasi Sarana Prasarana': { color: '#EA580C', gradientTo: '#FB923C' },
  'Evaluasi Sarana Prasarana': { color: '#D97706', gradientTo: '#FBBF24' },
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
      color: VISIT_TYPE_COLORS[vt.id]?.color || '#1E40AF',
      gradientTo: VISIT_TYPE_COLORS[vt.id]?.gradientTo || '#3B82F6',
      onClick: () => onStartVisit(vt.id),
    }));
  }, [visits, onStartVisit]);

  const ringSegments =
    evalSummary.total > 0
      ? [
          { id: 'baik', label: 'Baik', value: evalSummary.baik, color: '#1E40AF' },
          { id: 'perbaikan', label: 'Perlu Perbaikan', value: evalSummary.perbaikan, color: '#EA580C' },
          { id: 'kritis', label: 'Kritis', value: evalSummary.kritis, color: '#DC2626' },
        ]
      : [
          { id: 'selesai', label: 'Laporan Selesai', value: completedCount, color: '#1E40AF' },
          { id: 'draft', label: 'Draft Aktif', value: draftCount, color: '#EA580C' },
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
      <section className="anim-fade-up relative rounded-3xl bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm border border-[#DDE4F0] dark:border-[#1E2B45] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-xs">
        <div
          aria-hidden="true"
          className="anim-shimmer-line absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-[#1E40AF] via-[#2563EB] to-[#EA580C] z-10 pointer-events-none"
        />
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA]">
              DiLap-TiSu · <span className="text-[#EA580C] dark:text-[#FB923C]">Dokumentasi Lapangan Tiap Sudut · PAUD &amp; Nonformal</span>
            </p>
            <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight text-[#0F172A] dark:text-white text-balance leading-[1.18]">
              {inspectorName
                ? `Selamat bertugas, ${inspectorName}`
                : 'Dokumentasi kunjungan TK, KB, SPS, TPA & PKBM/SKB dalam satu ruang kerja'}
            </h1>
            <p className="text-sm sm:text-[15px] text-[#4E5D78] dark:text-[#A0AEC0] max-w-[60ch] leading-relaxed">
              Pantau capaian lapangan, rekam bukti foto, dikte suara, verifikasi GPS, tanda tangan digital, hingga terbitkan PDF resmi lengkap dengan dasar kegiatan dan kop dinas.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onStartVisit()}
              className="anim-btn-sheen min-h-[48px] px-6 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#1E40AF] to-[#2563EB] text-white text-sm font-semibold hover:from-[#173082] hover:to-[#1E40AF] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 shadow-sm"
            >
              <Plus className="w-4 h-4 text-[#FED7AA]" />
              <span>Mulai Kunjungan Baru</span>
            </button>
            <button
              type="button"
              onClick={onOpenSchools}
              className="min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-full border border-[#FDBA74] dark:border-[#9A3412] bg-[#FFF3EB] dark:bg-[#2A160B] text-[#C2410C] dark:text-[#FB923C] text-sm font-semibold hover:bg-[#FFE7D6] dark:hover:bg-[#3A1E0E] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Impor Excel Dapodik</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[205px] lg:min-h-full bg-[#DCE4F7] dark:bg-[#131F3A] group overflow-hidden">
          <img
            src={HERO_IMG}
            alt="Gedung satuan pendidikan PAUD dan Nonformal di pagi hari"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B173D]/92 via-[#102359]/38 to-transparent flex flex-col justify-end p-6">
            <div className="space-y-2.5 text-white">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-[#BFDBFE]">Cakupan Kunjungan Satuan</p>
                  <p className="text-2xl font-bold tabular-nums leading-tight">
                    {visitedSchoolCount}{' '}
                    <span className="text-sm font-medium text-white/80">
                      / {schools.length} satuan
                    </span>
                  </p>
                </div>
                <span className="text-lg font-mono font-bold tabular-nums text-[#FB923C]">
                  <AnimatedNumber value={schoolCoveragePct} suffix="%" />
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/20 p-0.5 overflow-hidden backdrop-blur-xs">
                <div
                  className="anim-bar-x anim-bar-gloss h-full rounded-full bg-gradient-to-r from-[#3B82F6] via-[#60A5FA] to-[#FB923C] transition-all duration-500"
                  style={{ width: `${schoolCoveragePct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Modern KPI Strip with Mini Oval Bars */}
      <section className="anim-fade-up-d1 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onOpenSchools}
          className="group anim-card-lift text-left rounded-2xl bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm border border-[#DDE4F0] dark:border-[#1E2B45] p-4 sm:p-5 hover:border-[#1E40AF]/50 dark:hover:border-[#60A5FA]/50"
        >
          <div className="flex items-center justify-between text-[#4E5D78] dark:text-[#94A3B8]">
            <span className="text-xs font-semibold">Satuan Terdaftar</span>
            <Building2 className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white mt-2.5 tabular-nums tracking-tight">
            <AnimatedNumber value={schools.length} />
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#E8EEF9] dark:bg-[#17233E] overflow-hidden">
            <div
              className="anim-bar-x anim-bar-gloss h-full rounded-full bg-gradient-to-r from-[#1E40AF] to-[#3B82F6] transition-all duration-500"
              style={{ width: `${schools.length > 0 ? Math.max(12, schoolCoveragePct) : 0}%` }}
            />
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] mt-2 tabular-nums truncate">
            {visitedSchoolCount} terkunjungi · TK/KB/SPS/TPA/PKBM/SKB
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="group anim-card-lift text-left rounded-2xl bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm border border-[#DDE4F0] dark:border-[#1E2B45] p-4 sm:p-5 hover:border-[#1E40AF]/50 dark:hover:border-[#60A5FA]/50"
        >
          <div className="flex items-center justify-between text-[#4E5D78] dark:text-[#94A3B8]">
            <span className="text-xs font-semibold">Laporan Selesai</span>
            <FileText className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white mt-2.5 tabular-nums tracking-tight">
            <AnimatedNumber value={completedCount} />
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#E8EEF9] dark:bg-[#17233E] overflow-hidden">
            <div
              className="anim-bar-x anim-bar-gloss h-full rounded-full bg-gradient-to-r from-[#1E40AF] to-[#60A5FA] transition-all duration-500"
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] mt-2 tabular-nums">
            {completionPct}% dari total laporan
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="group anim-card-lift text-left rounded-2xl bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm border border-[#DDE4F0] dark:border-[#1E2B45] p-4 sm:p-5 hover:border-[#EA580C]/50 dark:hover:border-[#FB923C]/50"
        >
          <div className="flex items-center justify-between text-[#4E5D78] dark:text-[#94A3B8]">
            <span className="text-xs font-semibold">Draft Tersimpan</span>
            <ClipboardCheck className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white mt-2.5 tabular-nums tracking-tight">
            <AnimatedNumber value={draftCount} />
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#E8EEF9] dark:bg-[#17233E] overflow-hidden">
            <div
              className="anim-bar-x anim-bar-gloss h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#FB923C] transition-all duration-500"
              style={{ width: `${draftPct}%` }}
            />
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] mt-2 tabular-nums">
            {draftPct}% menunggu penyelesaian
          </p>
        </button>

        <div className="group anim-card-lift rounded-2xl bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm border border-[#DDE4F0] dark:border-[#1E2B45] p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#4E5D78] dark:text-[#94A3B8]">
            <span className="text-xs font-semibold">Foto Bukti</span>
            <Camera className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white mt-2.5 tabular-nums tracking-tight">
            <AnimatedNumber value={photoCount} />
          </p>
          <div className="mt-3 h-2 w-full rounded-full bg-[#E8EEF9] dark:bg-[#17233E] overflow-hidden">
            <div
              className="anim-bar-x anim-bar-gloss h-full rounded-full bg-gradient-to-r from-[#1E40AF] to-[#EA580C] transition-all duration-500"
              style={{ width: `${photoCount > 0 ? Math.min(100, Math.round((photoCount / Math.max(visits.length * 4, photoCount)) * 100)) : 0}%` }}
            />
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] mt-2 tabular-nums">
            Rata-rata {visits.length > 0 ? (photoCount / visits.length).toFixed(1) : '0'} foto/kunjungan
          </p>
        </div>
      </section>

      {/* Oval Charts Row 1 */}
      <div className="anim-fade-up-d2 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                Tren Kunjungan 6 Bulan Terakhir
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#8A9BB8] mt-0.5">
                Ketuk atau arahkan kursor ke batang oval untuk rincian per bulan.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#1E40AF] dark:text-[#FB923C] tabular-nums whitespace-nowrap">
              {total6Months} kunjungan
            </span>
          </div>

          <OvalVerticalBarChart data={monthlyTrend} />
        </section>

        <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
              {evalSummary.total > 0 ? 'Ringkasan Hasil Evaluasi' : 'Proporsi Status Laporan'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#8A9BB8] mt-0.5">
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

      {/* Oval Charts Row 2 */}
      <div className="anim-fade-up-d3 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <section className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                Sebaran Jenjang / Bentuk Satuan
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#8A9BB8] mt-0.5">
                TK, KB, SPS, TPA, PKBM &amp; SKB terdaftar di perangkat.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSchools}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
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
              color: JENJANG_META[j]?.color || '#1E40AF',
              gradientTo: JENJANG_META[j]?.gradientTo || '#3B82F6',
              onClick: onOpenSchools,
            }))}
          />
        </section>

        <section className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                Distribusi Jenis Kunjungan
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#8A9BB8] mt-0.5">
                Ketuk salah satu baris untuk langsung mencatat kunjungan baru.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline whitespace-nowrap shrink-0"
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
          <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9EEF7] dark:border-[#1E2B45]">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                Akses Cepat Kunjungan
              </h2>
            </div>
            <div className="divide-y divide-[#E9EEF7] dark:divide-[#1E2B45]">
              {VISIT_TYPES.map((vt) => (
                <button
                  key={vt.id}
                  type="button"
                  onClick={() => onStartVisit(vt.id)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#EEF3FF]/70 dark:hover:bg-[#152038] transition-all min-h-[58px] group"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] dark:text-white group-hover:text-[#1E40AF] dark:group-hover:text-[#60A5FA] transition-colors">
                      {vt.label}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#8A9BB8] mt-0.5 line-clamp-1">
                      {vt.ringkasan}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#EA580C] group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-gradient-to-br from-[#EEF3FF] to-[#FFF3EB] dark:from-[#122042] dark:to-[#29170D] border border-[#D1DDF7] dark:border-[#243761] p-5 space-y-3">
            <p className="text-xs font-bold text-[#1E40AF] dark:text-[#93C5FD]">
              Fitur Lapangan Terintegrasi
            </p>
            <div className="grid grid-cols-4 gap-2 text-[11px] text-[#0F172A] dark:text-[#EEF2F9]">
              <div className="flex flex-col gap-1 transition-transform hover:-translate-y-0.5">
                <MapPin className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                <span className="font-semibold leading-tight">GPS</span>
              </div>
              <div className="flex flex-col gap-1 transition-transform hover:-translate-y-0.5">
                <Mic className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C]" />
                <span className="font-semibold leading-tight">Dikte Suara</span>
              </div>
              <div className="flex flex-col gap-1 transition-transform hover:-translate-y-0.5">
                <Camera className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                <span className="font-semibold leading-tight">Foto Bukti</span>
              </div>
              <div className="flex flex-col gap-1 transition-transform hover:-translate-y-0.5">
                <PenTool className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C]" />
                <span className="font-semibold leading-tight">TTD &amp; PDF</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
              Kunjungan Terbaru
            </h2>
            {visits.length > 0 && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
              >
                Lihat Semua
              </button>
            )}
          </div>

          {recentVisits.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 relative min-h-[175px] bg-[#E5EBF7] dark:bg-[#152038] overflow-hidden group">
                <img
                  src={DESK_IMG}
                  alt="Meja kerja supervisi pendidikan dengan tablet dan papan catatan"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover absolute inset-0 transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-center gap-3">
                <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Belum ada dokumentasi kunjungan
                </h3>
                <p className="text-sm text-[#4E5D78] dark:text-[#94A3B8] leading-relaxed">
                  {schools.length === 0
                    ? 'Mulai dengan mengimpor file Excel Dapodik (TK/KB/SPS/TPA/PKBM/SKB) atau tambahkan satuan secara manual, lalu catat kunjungan pertama Anda.'
                    : 'Data satuan PAUD & Nonformal sudah siap. Pilih satuan dan mulai catat kunjungan pertama Anda untuk menerbitkan laporan PDF resmi.'}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {schools.length === 0 ? (
                    <button
                      type="button"
                      onClick={onOpenSchools}
                      className="anim-btn-sheen min-h-[44px] px-5 rounded-full bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] transition-colors"
                    >
                      Kelola Data Satuan
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStartVisit()}
                      className="anim-btn-sheen min-h-[44px] px-5 rounded-full bg-[#EA580C] text-white text-sm font-semibold hover:bg-[#C2410C] transition-colors"
                    >
                      Catat Kunjungan Pertama
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] divide-y divide-[#E9EEF7] dark:divide-[#1E2B45] overflow-hidden">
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
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#EEF3FF]/70 dark:hover:bg-[#152038] transition-all min-h-[72px] group"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white group-hover:text-[#1E40AF] dark:group-hover:text-[#60A5FA] truncate transition-colors">
                        {v.schoolSnapshot.nama}
                      </p>
                      <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] truncate">
                        {v.schoolSnapshot.bentukPendidikan} · {jenisLabel} · {formatIndonesianDateShort(v.tanggalKunjungan)} · {v.photos.length} foto
                      </p>
                      {v.nomorSuratTugas && (
                        <p className="text-[11px] font-mono text-[#64748B] dark:text-[#7C8DA8] truncate tabular-nums">
                          ST: {v.nomorSuratTugas}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          v.status === 'selesai'
                            ? 'text-[#1E40AF] dark:text-[#60A5FA]'
                            : 'text-[#EA580C] dark:text-[#FB923C]'
                        }`}
                      >
                        {v.status === 'selesai' ? 'Selesai' : 'Draft'}
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#EA580C] group-hover:translate-x-0.5 transition-all" />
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
