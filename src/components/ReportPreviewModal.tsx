import React, { useEffect, useMemo, useState } from 'react';
import { X, FileDown, FileText, Eye, Loader2 } from 'lucide-react';
import type { InspectorSettings, VisitRecord } from '../types';
import { DEFAULT_PDF_FORMAT } from '../lib/db';
import { createSampleVisitForPreview, generateVisitPDF, triggerBlobDownload } from '../lib/pdf';
import { formatCoords, formatDistance } from '../lib/geo';
import { formatIndonesianDate } from '../lib/image';

interface ReportPreviewModalProps {
  settings: InspectorSettings;
  visitOverride?: VisitRecord;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ReportPreviewModal: React.FC<ReportPreviewModalProps> = ({
  settings,
  visitOverride,
  onClose,
  onNotify,
}) => {
  const [mode, setMode] = useState<'paper' | 'pdf'>('paper');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const fmt = useMemo(
    () => ({ ...DEFAULT_PDF_FORMAT, ...(settings.pdfFormat || {}) }),
    [settings.pdfFormat]
  );
  const sample = useMemo(
    () => visitOverride ?? createSampleVisitForPreview(settings),
    [visitOverride, settings]
  );
  const isLive = Boolean(visitOverride);

  useEffect(() => {
    let active = true;
    let localUrl: string | null = null;
    if (mode !== 'pdf') return;

    const buildPdf = async () => {
      setLoadingPdf(true);
      try {
        const { blob } = await generateVisitPDF(sample, settings);
        if (!active) return;
        localUrl = URL.createObjectURL(blob);
        setPdfUrl(localUrl);
      } catch (err) {
        if (active) {
          onNotify('error', `Gagal membuat pratinjau PDF: ${(err as Error).message}`);
        }
      } finally {
        if (active) setLoadingPdf(false);
      }
    };

    void buildPdf();
    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [mode, sample, settings, onNotify]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const { blob, filename } = await generateVisitPDF(sample, settings);
      triggerBlobDownload(blob, isLive ? filename : `Contoh_${filename}`);
      onNotify('success', isLive ? 'Laporan PDF berhasil diunduh.' : 'Contoh laporan PDF berhasil diunduh.');
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  const accent = fmt.warnaAksen || '#1E40AF';
  const s = sample.schoolSnapshot;
  const fullAddress = [s.alamat, s.desaKelurahan, s.kecamatan, s.kabupatenKota, s.provinsi]
    .filter(Boolean)
    .join(', ');
  const countBaik = sample.evaluasiItems.filter((i) => i.status === 'Baik').length;
  const countPerbaikan = sample.evaluasiItems.filter((i) => i.status === 'Perlu Perbaikan').length;
  const countKritis = sample.evaluasiItems.filter((i) => i.status === 'Kritis').length;
  const includeKepsekSig = sample.gunakanTtdKepsek ?? (fmt.tampilkanTtdKepsek !== false);
  const hasPhotoPage = fmt.tampilkanFoto && sample.photos.length > 0;
  const photosPerPage = fmt.kolomFoto === 3 ? 9 : 4;
  const photoPages: VisitRecord['photos'][] = [];
  if (hasPhotoPage) {
    for (let i = 0; i < sample.photos.length; i += photosPerPage) {
      photoPages.push(sample.photos.slice(i, i + photosPerPage));
    }
  }
  const totalPages = 1 + photoPages.length;

  // Dynamic section letter numbering matching pdf.ts
  let secIdx = 0;
  const nextLetter = () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const ch = letters[secIdx] || '';
    secIdx += 1;
    return ch;
  };

  const footerLeft =
    fmt.tampilkanNomorSurat !== false && sample.nomorLaporan
      ? `${fmt.catatanKaki || 'DokuLap'}  ·  ${sample.nomorLaporan}`
      : fmt.catatanKaki || 'DokuLap';

  const paperMaxW = fmt.ukuranKertas === 'f4' ? 'max-w-[820px]' : 'max-w-[794px]';

  const webEmailLine = [
    settings.lamanInstansi?.trim() ? `Laman: ${settings.lamanInstansi.trim()}` : '',
    settings.emailInstansi?.trim() ? `Email: ${settings.emailInstansi.trim()}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');

  return (
    <div className="anim-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="anim-modal-in w-full max-w-5xl h-[92vh] bg-[#E6ECF5] dark:bg-[#0B1222] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-[#CBD5E1] dark:border-[#1E2B45]">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-white dark:bg-[#0F172A] border-b border-[#DDE4F0] dark:border-[#1E2B45]">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
              {isLive
                ? `Preview Laporan (${fmt.ukuranKertas.toUpperCase()} — ${sample.schoolSnapshot.nama})`
                : `Preview Format Laporan (${fmt.ukuranKertas.toUpperCase()} — Data Contoh)`}
            </h3>
            <p className="text-[11px] text-[#4E5D78] dark:text-[#94A3B8] truncate">
              {isLive
                ? 'Periksa seluruh isi laporan sebelum mengunduh atau membagikan PDF.'
                : 'Menampilkan pengaturan terbaru Anda termasuk kop surat, dasar kegiatan, evaluasi, tanda tangan & lampiran foto.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-0.5 rounded-xl bg-[#EEF3FF] dark:bg-[#152038] border border-[#D1DDF7] dark:border-[#243761]">
              <button
                type="button"
                onClick={() => setMode('paper')}
                className={`min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'paper'
                    ? 'bg-white dark:bg-[#0B1222] text-[#1E40AF] dark:text-[#60A5FA] shadow-sm'
                    : 'text-[#4E5D78] dark:text-[#94A3B8]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Tampilan Kertas</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('pdf')}
                className={`min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'pdf'
                    ? 'bg-white dark:bg-[#0B1222] text-[#1E40AF] dark:text-[#60A5FA] shadow-sm'
                    : 'text-[#4E5D78] dark:text-[#94A3B8]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF Asli</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#173082] disabled:opacity-60 whitespace-nowrap"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isLive ? 'Unduh PDF' : 'Unduh Contoh PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[#4E5D78] dark:text-[#94A3B8] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847]"
              aria-label="Tutup pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {mode === 'pdf' ? (
          <div className="flex-1 flex flex-col bg-[#E6ECF5] dark:bg-[#080D1B] overflow-hidden">
            {loadingPdf ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-sm text-[#4E5D78] dark:text-[#94A3B8]">
                <Loader2 className="w-6 h-6 animate-spin text-[#1E40AF] dark:text-[#60A5FA]" />
                <span>Menyiapkan file PDF contoh...</span>
              </div>
            ) : pdfUrl ? (
              <>
                <div className="px-4 py-2 bg-[#FFF3EB] dark:bg-[#2A160B] border-b border-[#FDBA74]/60 dark:border-[#9A3412]/60 text-[11px] text-[#9A3412] dark:text-[#FDBA74] flex items-center justify-between gap-2">
                  <span>Jika PDF tidak tampil di browser ponsel, gunakan tab <strong>Tampilan Kertas</strong> atau tombol <strong>Unduh Contoh PDF</strong>.</span>
                </div>
                <iframe
                  src={pdfUrl}
                  title="Pratinjau PDF Asli"
                  className="w-full flex-1 bg-[#E6ECF5]"
                />
              </>
            ) : null}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-6">
            {/* ==================== PAGE 1 ==================== */}
            <article
              className={`${paperMaxW} mx-auto bg-white text-[#0F172A] shadow-xl rounded-sm border border-[#CBD5E1] px-5 sm:px-10 pt-7 sm:pt-9 pb-6 sm:pb-8 flex flex-col justify-between min-h-[960px]`}
            >
              <div className="space-y-4">
                {/* KOP SURAT RESMI */}
                <header>
                  <div
                    className={`flex items-center gap-4 ${
                      fmt.perataanKop === 'left' ? 'justify-start' : 'justify-center'
                    }`}
                  >
                    {fmt.logoDataUrl && (
                      <img
                        src={fmt.logoDataUrl}
                        alt="Logo Perangkat Daerah"
                        style={{ width: `${Math.min(84, Math.max(46, (fmt.logoWidthMm || 19) * 3.1))}px` }}
                        className="h-auto object-contain shrink-0"
                      />
                    )}
                    <div
                      className={`leading-snug min-w-0 ${
                        fmt.perataanKop === 'left' ? 'text-left' : 'text-center'
                      }`}
                    >
                      <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                        {(settings.instansiInduk || 'PEMERINTAH DAERAH').toUpperCase()}
                      </p>
                      <p
                        className="text-sm sm:text-lg font-extrabold uppercase tracking-tight"
                        style={{ color: accent }}
                      >
                        {(settings.namaInstansi || 'DINAS PENDIDIKAN').toUpperCase()}
                      </p>
                      {fmt.subJudulInstansi?.trim() && (
                        <p className="text-[10px] sm:text-[11px] font-bold uppercase text-[#0F172A]">
                          {fmt.subJudulInstansi.trim().toUpperCase()}
                        </p>
                      )}
                      <div className="text-[9px] sm:text-[10px] text-[#475569] mt-0.5 space-y-0.5">
                        {settings.alamatInstansi?.trim() && <p>{settings.alamatInstansi.trim()}</p>}
                        {settings.telpInstansi?.trim() && <p>Telp. {settings.telpInstansi.trim()}</p>}
                        {webEmailLine && <p>{webEmailLine}</p>}
                      </div>
                    </div>
                  </div>
                  {/* Single thick Kop separator line */}
                  <div className="mt-3 h-[3.5px] w-full" style={{ backgroundColor: accent }} />
                </header>

                {/* JUDUL DOKUMEN */}
                <div className="text-center pt-1 pb-1">
                  <h4 className="inline-block text-xs sm:text-sm font-bold uppercase tracking-wide text-[#0F172A] border-b border-[#0F172A] pb-0.5 px-2">
                    {(fmt.judulLaporan || 'LAPORAN DOKUMENTASI KUNJUNGAN LAPANGAN').toUpperCase()}
                  </h4>
                  {fmt.tampilkanNomorSurat !== false && sample.nomorLaporan && (
                    <p className="text-[11px] text-[#0F172A] mt-1 font-medium">
                      Nomor : {sample.nomorLaporan}
                    </p>
                  )}
                  <p className="text-[10px] sm:text-[11px] italic text-[#475569] mt-0.5">
                    Jenis Kegiatan: {sample.jenisKunjungan}
                  </p>
                </div>

                {/* A. DASAR KEGIATAN / KUNJUNGAN */}
                <section className="space-y-1.5">
                  <h5 className="flex items-center gap-2 text-[11px] font-bold text-[#0F172A] border-b border-[#CBD5E1] pb-1">
                    <span className="inline-block w-1 h-3.5 shrink-0" style={{ backgroundColor: accent }} />
                    <span>{nextLetter()}. DASAR KEGIATAN / KUNJUNGAN</span>
                  </h5>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[10px] sm:text-[11px]">
                      <tbody>
                        <tr>
                          <td
                            className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-center px-1.5 py-1.5 w-[5%]"
                            style={{ color: accent }}
                          >
                            1.
                          </td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5 w-[16%]">
                            Sub Kegiatan
                          </td>
                          <td colSpan={3} className="border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[#0F172A]">
                            {sample.subKegiatan?.trim() || settings.defaultSubKegiatan?.trim() || '-'}
                          </td>
                        </tr>
                        <tr>
                          <td
                            className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-center px-1.5 py-1.5"
                            style={{ color: accent }}
                          >
                            2.
                          </td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">
                            Surat Tugas
                          </td>
                          <td className="border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[#0F172A] font-mono w-[44%]">
                            {sample.nomorSuratTugas?.trim() || settings.defaultNomorSuratTugas?.trim() || '-'}
                          </td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5 w-[15%] whitespace-nowrap">
                            Tanggal Surat
                          </td>
                          <td className="border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[#0F172A] w-[20%] whitespace-nowrap">
                            {(sample.tanggalSuratTugas?.trim() || settings.defaultTanggalSuratTugas?.trim())
                              ? formatIndonesianDate(
                                  sample.tanggalSuratTugas?.trim() || settings.defaultTanggalSuratTugas?.trim() || ''
                                )
                              : '-'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* B. IDENTITAS SATUAN PENDIDIKAN */}
                <section className="space-y-1.5">
                  <h5 className="flex items-center gap-2 text-[11px] font-bold text-[#0F172A] border-b border-[#CBD5E1] pb-1">
                    <span className="inline-block w-1 h-3.5 shrink-0" style={{ backgroundColor: accent }} />
                    <span>{nextLetter()}. IDENTITAS SATUAN PENDIDIKAN</span>
                  </h5>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[10px] sm:text-[11px]">
                      <tbody>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5 w-[20%]">Nama Satuan</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5 w-[30%]">{s.nama}</td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5 w-[18%]">NPSN</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5 w-[32%] font-mono">{s.npsn}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Jenjang / Status</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5">{s.bentukPendidikan} / {s.statusSekolah}</td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Akreditasi</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5">{s.akreditasi}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Kepala Satuan</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5">{sample.kepalaSekolahNama}</td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">NIP Kepala</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5 font-mono">{sample.kepalaSekolahNip}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Telepon</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5">{s.telepon}</td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Email</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5">{s.email}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Alamat Lengkap</td>
                          <td colSpan={3} className="border border-[#CBD5E1] px-2 py-1.5">{fullAddress}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* C. PELAKSANAAN KUNJUNGAN & GPS */}
                <section className="space-y-1.5">
                  <h5 className="flex items-center gap-2 text-[11px] font-bold text-[#0F172A] border-b border-[#CBD5E1] pb-1">
                    <span className="inline-block w-1 h-3.5 shrink-0" style={{ backgroundColor: accent }} />
                    <span>
                      {nextLetter()}. {fmt.tampilkanGPS ? 'PELAKSANAAN KUNJUNGAN & VERIFIKASI LOKASI (GPS)' : 'PELAKSANAAN KUNJUNGAN'}
                    </span>
                  </h5>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[10px] sm:text-[11px]">
                      <tbody>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5 w-[20%]">Hari / Tanggal</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5 w-[30%]">
                            {formatIndonesianDate(sample.tanggalKunjungan)} · Pukul {sample.waktuKunjungan}
                          </td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5 w-[18%]">Jenis Kegiatan</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5 w-[32%]">{sample.jenisKunjungan}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Nama Petugas</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5">{sample.namaPetugas}</td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">NIP Petugas</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5 font-mono">{sample.nipPetugas}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Jabatan</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5">{sample.jabatanPetugas}</td>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Status Dokumen</td>
                          <td className="border border-[#CBD5E1] px-2 py-1.5">Selesai / Final</td>
                        </tr>
                        {fmt.tampilkanGPS && sample.lokasiGPS && (
                          <tr>
                            <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Koordinat GPS</td>
                            <td className="border border-[#CBD5E1] px-2 py-1.5 font-mono">
                              {formatCoords(sample.lokasiGPS.latitude, sample.lokasiGPS.longitude)}
                            </td>
                            <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Verifikasi Lokasi</td>
                            <td className="border border-[#CBD5E1] px-2 py-1.5 font-bold text-[#1E40AF]">
                              {formatDistance(sample.lokasiGPS.distanceFromSchoolMeters ?? 0)} dari titik Dapodik (Terverifikasi)
                            </td>
                          </tr>
                        )}
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2 py-1.5">Tujuan Kunjungan</td>
                          <td colSpan={3} className="border border-[#CBD5E1] px-2 py-1.5">{sample.tujuanKunjungan}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* D. HASIL PENGAMATAN & EVALUASI */}
                {fmt.tampilkanEvaluasi && (
                  <section className="space-y-1.5">
                    <h5 className="flex items-center gap-2 text-[11px] font-bold text-[#0F172A] border-b border-[#CBD5E1] pb-1">
                      <span className="inline-block w-1 h-3.5 shrink-0" style={{ backgroundColor: accent }} />
                      <span>{nextLetter()}. HASIL PENGAMATAN &amp; EVALUASI LAPANGAN</span>
                    </h5>
                    <div className="grid grid-cols-4 border border-[#CBD5E1] text-[10px] font-bold text-center">
                      <div className="py-1.5 bg-[#F1F5F9] text-[#0F172A] border-r border-[#CBD5E1]">
                        Total Aspek : {sample.evaluasiItems.length}
                      </div>
                      <div className="py-1.5 bg-[#EEF3FF] text-[#1E40AF] border-r border-[#CBD5E1]">
                        Baik : {countBaik}
                      </div>
                      <div className="py-1.5 bg-[#FFF3EB] text-[#C2410C] border-r border-[#CBD5E1]">
                        Perlu Perbaikan : {countPerbaikan}
                      </div>
                      <div className="py-1.5 bg-[#FEF2F2] text-[#B91C1C]">
                        Kritis : {countKritis}
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-[10px] sm:text-[11px]">
                        <thead>
                          <tr style={{ backgroundColor: accent }} className="text-white">
                            <th className="border border-[#CBD5E1] py-1.5 px-2 w-[7%]">No.</th>
                            <th className="border border-[#CBD5E1] py-1.5 px-2 w-[38%] text-left">Aspek Pengamatan</th>
                            <th className="border border-[#CBD5E1] py-1.5 px-2 w-[17%]">Kondisi</th>
                            <th className="border border-[#CBD5E1] py-1.5 px-2 text-left">Catatan Lapangan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sample.evaluasiItems.map((item, idx) => (
                            <tr key={item.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                              <td className="border border-[#CBD5E1] px-2 py-1.5 text-center">{idx + 1}</td>
                              <td className="border border-[#CBD5E1] px-2 py-1.5">{item.aspek}</td>
                              <td
                                className={`border border-[#CBD5E1] px-2 py-1.5 text-center font-bold ${
                                  item.status === 'Baik'
                                    ? 'text-[#1E40AF]'
                                    : item.status === 'Perlu Perbaikan'
                                      ? 'text-[#C2410C]'
                                      : 'text-[#B91C1C]'
                                }`}
                              >
                                {item.status}
                              </td>
                              <td className="border border-[#CBD5E1] px-2 py-1.5">{item.catatan}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* E. TEMUAN, REKOMENDASI & TINDAK LANJUT */}
                {fmt.tampilkanTindakLanjut && (
                  <section className="space-y-1.5">
                    <h5 className="flex items-center gap-2 text-[11px] font-bold text-[#0F172A] border-b border-[#CBD5E1] pb-1">
                      <span className="inline-block w-1 h-3.5 shrink-0" style={{ backgroundColor: accent }} />
                      <span>{nextLetter()}. TEMUAN UTAMA, REKOMENDASI &amp; TINDAK LANJUT</span>
                    </h5>
                    <table className="w-full border-collapse text-[10px] sm:text-[11px]">
                      <tbody>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2.5 py-2 w-[26%] align-top">Temuan Utama</td>
                          <td className="border border-[#CBD5E1] px-2.5 py-2">{sample.temuanUtama}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2.5 py-2 align-top">Rekomendasi / Saran</td>
                          <td className="border border-[#CBD5E1] px-2.5 py-2">{sample.rekomendasi}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2.5 py-2 align-top">Rencana Tindak Lanjut</td>
                          <td className="border border-[#CBD5E1] px-2.5 py-2">{sample.rencanaTindakLanjut}</td>
                        </tr>
                        <tr>
                          <td className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold px-2.5 py-2 align-top">Target Penyelesaian</td>
                          <td className="border border-[#CBD5E1] px-2.5 py-2">
                            {formatIndonesianDate(sample.targetTindakLanjut)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </section>
                )}

                {/* BLOK PENGESAHAN RESMI */}
                <section className="pt-3 space-y-2 text-[10px] sm:text-[11px]">
                  <div className="grid grid-cols-2 gap-6 text-center">
                    <div />
                    <p>{s.kabupatenKota}, {formatIndonesianDate(sample.tanggalKunjungan)}</p>
                  </div>
                  {(() => {
                    const rawScale =
                      sample.tandaTanganPetugasScale ?? settings.tandaTanganPetugasScale ?? 100;
                    const petugasSigScale = Math.min(
                      1.6,
                      Math.max(0.5, (Number.isFinite(rawScale) ? rawScale : 100) / 100)
                    );
                    const petugasImgH = Math.round(56 * petugasSigScale);
                    const sigBoxH = Math.max(includeKepsekSig ? 44 : 26, petugasImgH);
                    return (
                      <div className="grid grid-cols-2 gap-6 text-center">
                        {includeKepsekSig ? (
                          <div className="space-y-0 leading-tight">
                            <p>{fmt.labelTtdKiriAtas || 'Mengetahui,'}</p>
                            <p className="font-bold">
                              {sample.kepalaSekolahJabatan?.trim() || fmt.labelTtdKiriJabatan || 'Kepala Satuan Pendidikan'}
                            </p>
                            <div
                              className="flex items-center justify-center my-0 leading-none"
                              style={{ height: `${sigBoxH}px` }}
                            >
                              {sample.tandaTanganKepsek && (
                                <img src={sample.tandaTanganKepsek} alt="Tanda tangan contoh kepala satuan" className="block max-h-12 object-contain" />
                              )}
                            </div>
                            <p className="font-bold underline underline-offset-2">{sample.kepalaSekolahNama}</p>
                            <p className="text-[10px] text-[#475569]">NIP. {sample.kepalaSekolahNip}</p>
                          </div>
                        ) : (
                          <div />
                        )}
                        <div className="space-y-0 leading-tight">
                          <p>{fmt.labelTtdKananAtas || 'Petugas yang Melaksanakan,'}</p>
                          <p className="font-bold">{sample.jabatanPetugas}</p>
                          <div
                            className="flex items-center justify-center my-0 leading-none"
                            style={{ height: `${sigBoxH}px` }}
                          >
                            {sample.tandaTanganPetugas && (
                              <img
                                src={sample.tandaTanganPetugas}
                                alt="Tanda tangan petugas"
                                style={{ height: `${petugasImgH}px` }}
                                className="block max-w-full object-contain"
                              />
                            )}
                          </div>
                          <p className="font-bold underline underline-offset-2">{sample.namaPetugas}</p>
                          <p className="text-[10px] text-[#475569]">NIP. {sample.nipPetugas}</p>
                        </div>
                      </div>
                    );
                  })()}

                  {fmt.tampilkanTembusan && fmt.isiTembusan.trim() && (
                    <div className="pt-4 text-[10px]">
                      <p className="font-bold underline underline-offset-2">Tembusan:</p>
                      <p className="whitespace-pre-line text-[#475569] mt-1 leading-relaxed">
                        {fmt.isiTembusan.trim()}
                      </p>
                    </div>
                  )}
                </section>
              </div>

              {/* FOOTER HALAMAN 1 */}
              <footer className="mt-8 pt-2 border-t border-[#CBD5E1] flex items-center justify-between gap-2 text-[9px] text-[#475569]">
                <span className="truncate">{footerLeft}</span>
                <span className="font-bold shrink-0">Halaman 1 dari {totalPages}</span>
              </footer>
            </article>

            {/* ==================== LAMPIRAN FOTO (4 FOTO BESAR / HALAMAN) ==================== */}
            {photoPages.map((pagePhotos, pageIdx) => {
              const pageNumber = pageIdx + 2;
              const startIndex = pageIdx * photosPerPage;
              const headingTitle =
                pageIdx === 0
                  ? `${nextLetter()}. DOKUMENTASI FOTO LAPANGAN (${sample.photos.length} FOTO)`
                  : 'DOKUMENTASI FOTO LAPANGAN (LANJUTAN)';
              return (
                <article
                  key={`photo-page-${pageIdx}`}
                  className={`${paperMaxW} mx-auto bg-white text-[#0F172A] shadow-xl rounded-sm border border-[#CBD5E1] ${
                    fmt.kolomFoto === 3 ? 'px-5 sm:px-10' : 'px-4 sm:px-7'
                  } pt-5 pb-6 sm:pb-7 flex flex-col justify-between min-h-[540px]`}
                >
                  <div className="space-y-3.5">
                    {/* Continuation top hairline */}
                    <div className="h-[2px] w-full" style={{ backgroundColor: accent }} />

                    {/* Formal Lampiran Header on first attachment page */}
                    {pageIdx === 0 && (
                      <div className="flex justify-end">
                        <div className="text-[10px] text-[#475569] min-w-[240px] space-y-0.5">
                          <p className="font-bold text-[#0F172A]">LAMPIRAN LAPORAN KUNJUNGAN</p>
                          {fmt.tampilkanNomorSurat !== false && sample.nomorLaporan && (
                            <p>Nomor : {sample.nomorLaporan}</p>
                          )}
                          <p>Tanggal : {formatIndonesianDate(sample.tanggalKunjungan)}</p>
                          <p>Satuan : {s.nama} ({s.npsn})</p>
                        </div>
                      </div>
                    )}

                    <section className="space-y-3">
                      <h5 className="flex items-center gap-2 text-[11px] font-bold text-[#0F172A] border-b border-[#CBD5E1] pb-1">
                        <span className="inline-block w-1 h-3.5 shrink-0" style={{ backgroundColor: accent }} />
                        <span>{headingTitle}</span>
                      </h5>

                      <div
                        className={`grid ${
                          fmt.kolomFoto === 3
                            ? 'grid-cols-1 sm:grid-cols-3 gap-3'
                            : 'grid-cols-1 sm:grid-cols-2 gap-3.5'
                        }`}
                      >
                        {pagePhotos.map((photo, localIdx) => {
                          const globalIdx = startIndex + localIdx;
                          return (
                            <figure
                              key={photo.id}
                              className="rounded border border-[#CBD5E1] overflow-hidden bg-white flex flex-col"
                            >
                              <div
                                className={`${
                                  fmt.kolomFoto === 3 ? 'p-1.5 h-[145px]' : 'p-1.5 h-[220px] sm:h-[245px]'
                                } bg-white flex items-center justify-center`}
                              >
                                <img
                                  src={photo.dataUrl}
                                  alt={photo.caption}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <figcaption className="bg-[#F1F5F9] border-t border-[#CBD5E1] px-2.5 py-2 text-[10px] space-y-0.5">
                                <p className="font-bold text-[#0F172A] line-clamp-2">
                                  Gambar {globalIdx + 1}.{' '}
                                  <span className="font-normal">
                                    {photo.caption?.trim() || 'Dokumentasi lapangan'}
                                  </span>
                                </p>
                                <p className="text-[9px] text-[#475569] font-mono">
                                  {new Date(photo.takenAt).toLocaleString('id-ID', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                  {fmt.kolomFoto !== 3 && photo.latitude !== undefined && photo.longitude !== undefined
                                    ? `  ·  ${photo.latitude.toFixed(5)}, ${photo.longitude.toFixed(5)}`
                                    : ''}
                                </p>
                              </figcaption>
                            </figure>
                          );
                        })}
                      </div>
                    </section>
                  </div>

                  {/* FOOTER HALAMAN LAMPIRAN */}
                  <footer className="mt-6 pt-2 border-t border-[#CBD5E1] flex items-center justify-between gap-2 text-[9px] text-[#475569]">
                    <span className="truncate">{footerLeft}</span>
                    <span className="font-bold shrink-0">Halaman {pageNumber} dari {totalPages}</span>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
