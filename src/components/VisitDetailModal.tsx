import React, { useState } from 'react';
import {
  X,
  FileDown,
  Share2,
  Pencil,
  Trash2,
  ExternalLink,
  Loader2,
  CloudUpload,
  FolderOpen,
  CheckCircle2,
} from 'lucide-react';
import type { InspectorSettings, VisitRecord } from '../types';
import { formatIndonesianDate } from '../lib/image';
import { formatCoords, formatDistance, getGoogleMapsUrl } from '../lib/geo';
import { generateVisitPDF, sharePDFFile, triggerBlobDownload } from '../lib/pdf';
import { formatSyncTime, isCloudConfigured } from '../lib/cloudSync';

interface VisitDetailModalProps {
  visit: VisitRecord;
  settings: InspectorSettings;
  onClose: () => void;
  onEdit: (visit: VisitRecord) => void;
  onDelete: (id: string) => void;
  onArchiveDrive: (visit: VisitRecord) => Promise<void>;
  onOpenSettings: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const VisitDetailModal: React.FC<VisitDetailModalProps> = ({
  visit,
  settings,
  onClose,
  onEdit,
  onDelete,
  onArchiveDrive,
  onOpenSettings,
  onNotify,
}) => {
  const [pdfBusy, setPdfBusy] = useState<'download' | 'share' | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const useReportNumber = settings.pdfFormat?.tampilkanNomorSurat !== false;
  const cloudReady = isCloudConfigured();

  const handleArchive = async () => {
    if (!cloudReady) {
      onNotify('info', 'Hubungkan Google Apps Script terlebih dahulu di menu Setelan.');
      onClose();
      onOpenSettings();
      return;
    }
    setArchiving(true);
    try {
      await onArchiveDrive(visit);
    } finally {
      setArchiving(false);
    }
  };

  const jenisLabel =
    visit.jenisKunjungan === 'Lainnya' && visit.jenisKunjunganLainnya
      ? visit.jenisKunjunganLainnya
      : visit.jenisKunjungan;

  const handleDownloadPDF = async () => {
    setPdfBusy('download');
    try {
      const { blob, filename } = await generateVisitPDF(visit, settings);
      triggerBlobDownload(blob, filename);
      onNotify('success', `Laporan PDF berhasil diunduh: ${filename}`);
    } catch (err) {
      onNotify('error', `Gagal membuat PDF: ${(err as Error).message}`);
    } finally {
      setPdfBusy(null);
    }
  };

  const handleSharePDF = async () => {
    setPdfBusy('share');
    try {
      const { blob, filename } = await generateVisitPDF(visit, settings);
      const mode = await sharePDFFile(blob, filename, `${visit.schoolSnapshot.nama} — ${jenisLabel}`);
      if (mode === 'downloaded') {
        onNotify('info', 'Perangkat belum mendukung berbagi langsung. File PDF telah diunduh.');
      }
    } catch (err) {
      onNotify('error', `Gagal membagikan PDF: ${(err as Error).message}`);
    } finally {
      setPdfBusy(null);
    }
  };

  const statusTone = (status: string) => {
    if (status === 'Baik') return 'text-[#1E40AF] dark:text-[#60A5FA] font-semibold';
    if (status === 'Perlu Perbaikan') return 'text-[#EA580C] dark:text-[#FB923C] font-semibold';
    if (status === 'Kritis') return 'text-[#B91C1C] dark:text-[#F87171] font-semibold';
    return 'text-[#4E5D78] dark:text-[#94A3B8]';
  };

  return (
    <div className="anim-backdrop-in fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="anim-modal-in w-full max-w-3xl max-h-[92vh] bg-[#F4F6FB] dark:bg-[#080D1B] rounded-t-3xl sm:rounded-3xl flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 bg-white dark:bg-[#0F172A] border-b border-[#DDE4F0] dark:border-[#1E2B45]">
          <div className="min-w-0">
            <p className="text-xs font-mono text-[#4E5D78] dark:text-[#94A3B8] tabular-nums">
              {useReportNumber && visit.nomorLaporan ? `${visit.nomorLaporan} · ` : ''}
              {visit.status === 'selesai' ? 'Selesai' : 'Draft'}
            </p>
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white truncate mt-0.5">
              {visit.schoolSnapshot.nama}
            </h2>
            <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
              {jenisLabel} · {formatIndonesianDate(visit.tanggalKunjungan)} · {visit.waktuKunjungan}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#4E5D78] dark:text-[#94A3B8] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] shrink-0"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={pdfBusy !== null}
              className="anim-btn-sheen min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] disabled:opacity-60 transition-colors"
            >
              {pdfBusy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              <span>Unduh PDF</span>
            </button>
            <button
              type="button"
              onClick={handleSharePDF}
              disabled={pdfBusy !== null}
              className="min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#0F172A] dark:text-[#EEF2F9] text-sm font-semibold hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] disabled:opacity-60 transition-colors"
            >
              {pdfBusy === 'share' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
              <span>Bagikan PDF</span>
            </button>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              {visit.cloudArchive ? (
                <>
                  <p className="text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Tersimpan di Google Drive</span>
                  </p>
                  <p className="text-[11px] text-[#4E5D78] dark:text-[#94A3B8] tabular-nums">
                    {formatSyncTime(visit.cloudArchive.uploadedAt)} · {visit.cloudArchive.uploadedPhotos} foto terarsip
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
                    Arsip Google Drive
                  </p>
                  <p className="text-[11px] text-[#4E5D78] dark:text-[#94A3B8]">
                    Kirim laporan PDF &amp; {visit.photos.length} foto bukti ke folder Drive dinas.
                  </p>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {visit.cloudArchive?.pdfUrl && (
                <a
                  href={visit.cloudArchive.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#EEF3FF] dark:hover:bg-[#162445] whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF Drive</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {visit.cloudArchive?.folderUrl && (
                <a
                  href={visit.cloudArchive.folderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#EEF3FF] dark:hover:bg-[#162445] whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Folder Drive</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="button"
                onClick={handleArchive}
                disabled={archiving || pdfBusy !== null}
                className="min-h-[38px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#FDBA74] dark:border-[#9A3412] bg-[#FFF3EB] dark:bg-[#2A160B] text-xs font-semibold text-[#C2410C] dark:text-[#FB923C] hover:bg-[#FFE7D6] dark:hover:bg-[#3A1E0E] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {archiving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
                <span>{visit.cloudArchive ? 'Kirim Ulang' : 'Arsipkan ke Drive'}</span>
              </button>
            </div>
          </div>

          <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Dasar Kegiatan / Kunjungan
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2.5 text-sm">
              <div className="sm:col-span-3">
                <dt className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Sub Kegiatan</dt>
                <dd className="font-medium text-[#0F172A] dark:text-white mt-0.5">
                  {visit.subKegiatan?.trim() || settings.defaultSubKegiatan?.trim() || '-'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Nomor Surat Tugas</dt>
                <dd className="font-medium text-[#0F172A] dark:text-white font-mono text-xs tabular-nums mt-0.5">
                  {visit.nomorSuratTugas?.trim() || settings.defaultNomorSuratTugas?.trim() || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Tanggal Surat Tugas</dt>
                <dd className="font-medium text-[#0F172A] dark:text-white mt-0.5">
                  {(visit.tanggalSuratTugas?.trim() || settings.defaultTanggalSuratTugas?.trim())
                    ? formatIndonesianDate(
                        visit.tanggalSuratTugas?.trim() || settings.defaultTanggalSuratTugas?.trim() || ''
                      )
                    : '-'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Identitas & Verifikasi Lokasi
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">NPSN / Jenjang</dt>
                <dd className="font-medium text-[#0F172A] dark:text-white font-mono tabular-nums">
                  {visit.schoolSnapshot.npsn} · {visit.schoolSnapshot.bentukPendidikan} ({visit.schoolSnapshot.statusSekolah})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Kepala Satuan</dt>
                <dd className="font-medium text-[#0F172A] dark:text-white">
                  {visit.kepalaSekolahNama || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Petugas Kunjungan</dt>
                <dd className="font-medium text-[#0F172A] dark:text-white">
                  {visit.namaPetugas || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Koordinat GPS</dt>
                <dd className="font-medium text-[#0F172A] dark:text-white font-mono text-xs tabular-nums flex items-center gap-2 flex-wrap">
                  {visit.lokasiGPS ? (
                    <>
                      <span>{formatCoords(visit.lokasiGPS.latitude, visit.lokasiGPS.longitude)}</span>
                      <a
                        href={getGoogleMapsUrl(visit.lokasiGPS.latitude, visit.lokasiGPS.longitude)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#1E40AF] dark:text-[#60A5FA] hover:underline font-sans"
                      >
                        Peta
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </>
                  ) : (
                    <span>Belum direkam</span>
                  )}
                </dd>
                {visit.lokasiGPS && (
                  <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5 tabular-nums">
                    {visit.lokasiGPS.accuracy === 0
                      ? 'Input manual koordinat'
                      : `Akurasi ±${visit.lokasiGPS.accuracy} m`}
                    {visit.lokasiGPS.distanceFromSchoolMeters !== undefined && (
                      <>
                        {' · '}
                        {formatDistance(visit.lokasiGPS.distanceFromSchoolMeters)} dari Dapodik (
                        {visit.lokasiGPS.isWithinRadius ? 'Sesuai lokasi' : 'Di luar radius'})
                      </>
                    )}
                  </p>
                )}
              </div>
            </dl>
            {visit.tujuanKunjungan && (
              <div className="pt-2 border-t border-[#E9EEF7] dark:border-[#1E2B45]">
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Tujuan Kunjungan</p>
                <p className="text-sm text-[#0F172A] dark:text-[#EEF2F9] mt-0.5 leading-relaxed">
                  {visit.tujuanKunjungan}
                </p>
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DDE4F0] dark:border-[#1E2B45]">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Hasil Evaluasi Lapangan
              </h3>
            </div>
            <div className="divide-y divide-[#E9EEF7] dark:divide-[#1E2B45]">
              {visit.evaluasiItems.map((item, idx) => (
                <div key={item.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-[#0F172A] dark:text-[#EEF2F9]">
                      <span className="text-[#4E5D78] dark:text-[#94A3B8] tabular-nums mr-1.5">
                        {idx + 1}.
                      </span>
                      {item.aspek}
                    </p>
                    {item.catatan && (
                      <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-1 leading-relaxed">
                        {item.catatan}
                      </p>
                    )}
                  </div>
                  <span className={`text-xs whitespace-nowrap shrink-0 ${statusTone(item.status)}`}>
                    {item.status === 'N/A' ? 'Belum dinilai' : item.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Catatan & Tindak Lanjut
            </h3>
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Temuan Utama</p>
                <p className="text-[#0F172A] dark:text-[#EEF2F9] mt-0.5 whitespace-pre-wrap leading-relaxed">
                  {visit.temuanUtama || '-'}
                </p>
              </div>
              <div className="pt-2 border-t border-[#E9EEF7] dark:border-[#1E2B45]">
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Rekomendasi</p>
                <p className="text-[#0F172A] dark:text-[#EEF2F9] mt-0.5 whitespace-pre-wrap leading-relaxed">
                  {visit.rekomendasi || '-'}
                </p>
              </div>
              <div className="pt-2 border-t border-[#E9EEF7] dark:border-[#1E2B45]">
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">Rencana Tindak Lanjut</p>
                <p className="text-[#0F172A] dark:text-[#EEF2F9] mt-0.5 whitespace-pre-wrap leading-relaxed">
                  {visit.rencanaTindakLanjut || '-'}
                </p>
                {visit.targetTindakLanjut && (
                  <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-1">
                    Target selesai: {formatIndonesianDate(visit.targetTindakLanjut)}
                  </p>
                )}
              </div>
            </div>
          </section>

          {visit.photos.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Dokumentasi Foto ({visit.photos.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visit.photos.map((p, idx) => (
                  <figure
                    key={p.id}
                    className="rounded-xl overflow-hidden border border-[#DDE4F0] dark:border-[#1E2B45] bg-[#F4F6FB] dark:bg-[#0B1222]"
                  >
                    <img
                      src={p.dataUrl}
                      alt={p.caption || `Foto dokumentasi ${idx + 1}`}
                      className="w-full h-44 object-cover bg-[#E3EAF6]"
                    />
                    <figcaption className="p-2.5 text-xs space-y-0.5">
                      <p className="font-semibold text-[#0F172A] dark:text-white">
                        Foto {idx + 1}
                      </p>
                      <p className="text-[#4E5D78] dark:text-[#94A3B8]">
                        {p.caption?.trim() || 'Tanpa keterangan'}
                      </p>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-4">
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white mb-3">
              Pengesahan Tanda Tangan Digital
            </h3>
            {(() => {
              const includeKepsek =
                visit.gunakanTtdKepsek ?? (settings.pdfFormat?.tampilkanTtdKepsek !== false);
              const rawScale =
                visit.tandaTanganPetugasScale ?? settings.tandaTanganPetugasScale ?? 100;
              const petugasSigScale = Math.min(
                1.6,
                Math.max(0.5, (Number.isFinite(rawScale) ? rawScale : 100) / 100)
              );
              const petugasImgH = Math.round(72 * petugasSigScale);
              const sigBoxMinH = includeKepsek ? Math.max(56, petugasImgH) : Math.max(36, petugasImgH);
              return (
                <>
                  <div
                    className={`grid grid-cols-1 gap-4 ${
                      includeKepsek ? 'sm:grid-cols-2' : 'sm:max-w-sm sm:mx-auto'
                    }`}
                  >
                    {includeKepsek && (
                      <div className="rounded-xl border border-[#DDE4F0] p-3 text-center bg-white text-[#0F172A]">
                        <p className="text-xs text-[#4E5D78] mb-0.5 leading-tight">
                          {visit.kepalaSekolahJabatan?.trim() ||
                            settings.pdfFormat?.labelTtdKiriJabatan ||
                            'Kepala Satuan Pendidikan'}
                        </p>
                        <div
                          className="flex items-center justify-center leading-none"
                          style={{ minHeight: `${sigBoxMinH}px` }}
                        >
                          {visit.tandaTanganKepsek ? (
                            <img
                              src={visit.tandaTanganKepsek}
                              alt="Tanda tangan Kepala Satuan"
                              className="block h-16 mx-auto object-contain"
                            />
                          ) : (
                            <span className="text-xs text-[#94A3B8]">
                              Belum ditandatangani
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold mt-0.5 pt-1 border-t border-[#DDE4F0] leading-tight">
                          {visit.kepalaSekolahNama || '-'}
                        </p>
                        <p className="text-xs text-[#4E5D78] font-mono tabular-nums leading-tight">
                          NIP. {visit.kepalaSekolahNip || '-'}
                        </p>
                      </div>
                    )}
                    <div className="rounded-xl border border-[#DDE4F0] p-3 text-center bg-white text-[#0F172A]">
                      <p className="text-xs text-[#4E5D78] mb-0.5 leading-tight">Petugas Kunjungan</p>
                      <div
                        className="flex items-center justify-center leading-none"
                        style={{ minHeight: `${sigBoxMinH}px` }}
                      >
                        {visit.tandaTanganPetugas ? (
                          <img
                            src={visit.tandaTanganPetugas}
                            alt="Tanda tangan Petugas"
                            style={{ height: `${petugasImgH}px` }}
                            className="block mx-auto max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-xs text-[#94A3B8]">
                            Belum ditandatangani
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold mt-0.5 pt-1 border-t border-[#DDE4F0] leading-tight">
                        {visit.namaPetugas || '-'}
                      </p>
                      <p className="text-xs text-[#4E5D78] font-mono tabular-nums leading-tight">
                        NIP. {visit.nipPetugas || '-'}
                      </p>
                    </div>
                  </div>
                  {!includeKepsek && (
                    <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] text-center mt-2.5">
                      TTD Kepala Satuan dinonaktifkan pada laporan ini.
                    </p>
                  )}
                </>
              );
            })()}
          </section>
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3.5 bg-white dark:bg-[#0F172A] border-t border-[#DDE4F0] dark:border-[#1E2B45] pb-safe">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[42px] px-3.5 inline-flex items-center gap-1.5 rounded-xl text-sm font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FDF2F2] dark:hover:bg-[#2A1414] transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDelete(visit.id)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B]"
              >
                Ya, Hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[42px] px-3 rounded-xl border border-[#DDE4F0] dark:border-[#263859] text-xs font-medium text-[#4E5D78] dark:text-[#94A3B8]"
              >
                Batal
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onEdit(visit)}
            className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-sm font-semibold text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] transition-colors"
          >
            <Pencil className="w-4 h-4" />
            <span>Edit Laporan</span>
          </button>
        </div>
      </div>
    </div>
  );
};
