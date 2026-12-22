import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Crosshair,
  ExternalLink,
  Search,
  Plus,
  Camera,
  ImagePlus,
  Trash2,
  CheckCircle2,
  FileDown,
  Share2,
  Save,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  Check,
} from 'lucide-react';
import type {
  EvaluationItem,
  EvaluationStatus,
  GPSLocation,
  InspectorSettings,
  School,
  VisitPhoto,
  VisitRecord,
  VisitType,
} from '../types';
import { createEvaluationItemsForType, PHOTO_CATEGORIES, VISIT_TYPES } from '../data/instruments';
import { captureCurrentGPS, formatCoords, formatDistance, getGoogleMapsUrl } from '../lib/geo';
import { currentTimeHHMM, formatIndonesianDate, processAndCompressPhoto, todayISO } from '../lib/image';
import { generateVisitPDF, sharePDFFile, triggerBlobDownload } from '../lib/pdf';
import { SignaturePad } from '../components/SignaturePad';
import { appendTranscript, VoiceInputButton } from '../components/VoiceInputButton';

interface VisitFormViewProps {
  schools: School[];
  settings: InspectorSettings;
  editingVisit?: VisitRecord | null;
  presetType?: VisitType;
  presetSchool?: School | null;
  onSaveVisit: (visit: VisitRecord, silent?: boolean) => Promise<void>;
  onOpenAddSchool: () => void;
  onCancel: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const STEPS = [
  { id: 1, label: 'Satuan & GPS' },
  { id: 2, label: 'Evaluasi' },
  { id: 3, label: 'Foto Bukti' },
  { id: 4, label: 'TTD & PDF' },
] as const;

function makeReportNumber(prefix: string, dateIso: string, npsn?: string): string {
  const cleanPrefix = (prefix || 'DKL').trim();
  const compact = (dateIso || todayISO()).replace(/-/g, '');
  const code = (npsn || 'PAUD').replace(/[^a-zA-Z0-9]/g, '').slice(-4) || '0000';
  const rand = Math.floor(100 + Math.random() * 900);
  return `${cleanPrefix}/${compact}/${code}-${rand}`;
}

export const VisitFormView: React.FC<VisitFormViewProps> = ({
  schools,
  settings,
  editingVisit,
  presetType,
  presetSchool,
  onSaveVisit,
  onOpenAddSchool,
  onCancel,
  onNotify,
}) => {
  const useReportNumber = settings.pdfFormat?.tampilkanNomorSurat !== false;
  const [step, setStep] = useState<number>(1);
  const [schoolSearch, setSchoolSearch] = useState('');
  const [selectedSchool, setSelectedSchool] = useState<School | null>(
    editingVisit?.schoolSnapshot ?? presetSchool ?? null
  );
  const [showSchoolPicker, setShowSchoolPicker] = useState<boolean>(!editingVisit && !presetSchool);

  const initialType: VisitType = editingVisit?.jenisKunjungan ?? presetType ?? 'Monitoring Pembelajaran';
  const [jenisKunjungan, setJenisKunjungan] = useState<VisitType>(initialType);
  const [jenisLainnya, setJenisLainnya] = useState(editingVisit?.jenisKunjunganLainnya ?? '');
  const [tanggalKunjungan, setTanggalKunjungan] = useState(editingVisit?.tanggalKunjungan ?? todayISO());
  const [waktuKunjungan, setWaktuKunjungan] = useState(editingVisit?.waktuKunjungan ?? currentTimeHHMM());
  const [namaPetugas, setNamaPetugas] = useState(editingVisit?.namaPetugas ?? settings.namaPetugas);
  const [nipPetugas, setNipPetugas] = useState(editingVisit?.nipPetugas ?? settings.nipPetugas);
  const [jabatanPetugas, setJabatanPetugas] = useState(editingVisit?.jabatanPetugas ?? settings.jabatanPetugas);
  const [tujuanKunjungan, setTujuanKunjungan] = useState(editingVisit?.tujuanKunjungan ?? '');
  const [subKegiatan, setSubKegiatan] = useState(
    editingVisit?.subKegiatan ?? settings.defaultSubKegiatan ?? ''
  );
  const [nomorSuratTugas, setNomorSuratTugas] = useState(
    editingVisit?.nomorSuratTugas ?? settings.defaultNomorSuratTugas ?? ''
  );
  const [lokasiGPS, setLokasiGPS] = useState<GPSLocation | undefined>(editingVisit?.lokasiGPS);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const [evaluasiItems, setEvaluasiItems] = useState<EvaluationItem[]>(
    editingVisit?.evaluasiItems ?? createEvaluationItemsForType(initialType)
  );
  const [customAspect, setCustomAspect] = useState('');
  const [temuanUtama, setTemuanUtama] = useState(editingVisit?.temuanUtama ?? '');
  const [rekomendasi, setRekomendasi] = useState(editingVisit?.rekomendasi ?? '');
  const [rencanaTindakLanjut, setRencanaTindakLanjut] = useState(editingVisit?.rencanaTindakLanjut ?? '');
  const [targetTindakLanjut, setTargetTindakLanjut] = useState(editingVisit?.targetTindakLanjut ?? '');

  const [photos, setPhotos] = useState<VisitPhoto[]>(editingVisit?.photos ?? []);
  const [photoKategori, setPhotoKategori] = useState(PHOTO_CATEGORIES[0]);
  const [photoBusy, setPhotoBusy] = useState(false);

  const [kepalaSekolahNama, setKepalaSekolahNama] = useState(
    editingVisit?.kepalaSekolahNama ?? presetSchool?.kepalaSekolah ?? ''
  );
  const [kepalaSekolahNip, setKepalaSekolahNip] = useState(
    editingVisit?.kepalaSekolahNip ?? presetSchool?.nipKepalaSekolah ?? ''
  );
  const [tandaTanganKepsek, setTandaTanganKepsek] = useState<string | undefined>(
    editingVisit?.tandaTanganKepsek
  );
  const [tandaTanganPetugas, setTandaTanganPetugas] = useState<string | undefined>(
    editingVisit?.tandaTanganPetugas ?? settings.tandaTanganPetugasDefault
  );

  const [saving, setSaving] = useState(false);
  const [lastAutosaved, setLastAutosaved] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState<'download' | 'share' | null>(null);
  const [reportId] = useState(editingVisit?.id ?? `vis-${Date.now()}`);
  const [nomorLaporan, setNomorLaporan] = useState(
    editingVisit?.nomorLaporan ??
      makeReportNumber(settings.pdfFormat?.prefixNomorSurat || 'DKL', todayISO(), presetSchool?.npsn)
  );

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const didMountRef = useRef(false);

  const filteredSchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return schools.slice(0, 30);
    return schools
      .filter(
        (s) =>
          s.nama.toLowerCase().includes(q) ||
          s.npsn.toLowerCase().includes(q) ||
          s.kecamatan.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [schools, schoolSearch]);

  const buildRecord = (status: 'draft' | 'selesai'): VisitRecord => {
    if (!selectedSchool) {
      throw new Error('Pilih satuan pendidikan terlebih dahulu.');
    }
    return {
      id: reportId,
      nomorLaporan: useReportNumber ? nomorLaporan.trim() : '',
      subKegiatan: subKegiatan.trim(),
      nomorSuratTugas: nomorSuratTugas.trim(),
      schoolId: selectedSchool.id,
      schoolSnapshot: selectedSchool,
      jenisKunjungan,
      jenisKunjunganLainnya: jenisKunjungan === 'Lainnya' ? jenisLainnya.trim() : undefined,
      tanggalKunjungan,
      waktuKunjungan,
      namaPetugas: namaPetugas.trim(),
      nipPetugas: nipPetugas.trim(),
      jabatanPetugas: jabatanPetugas.trim(),
      tujuanKunjungan: tujuanKunjungan.trim(),
      lokasiGPS,
      evaluasiItems,
      temuanUtama: temuanUtama.trim(),
      rekomendasi: rekomendasi.trim(),
      rencanaTindakLanjut: rencanaTindakLanjut.trim(),
      targetTindakLanjut,
      photos,
      kepalaSekolahNama: kepalaSekolahNama.trim(),
      kepalaSekolahNip: kepalaSekolahNip.trim(),
      tandaTanganKepsek,
      tandaTanganPetugas,
      status,
      createdAt: editingVisit?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  };

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (!selectedSchool) return;
    const timer = setTimeout(() => {
      try {
        const rec = buildRecord(editingVisit?.status === 'selesai' ? 'selesai' : 'draft');
        onSaveVisit(rec, true).then(() => {
          setLastAutosaved(
            new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
          );
        });
      } catch {
        // ignore silent autosave failure
      }
    }, 2200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedSchool,
    nomorLaporan,
    subKegiatan,
    nomorSuratTugas,
    jenisKunjungan,
    jenisLainnya,
    tanggalKunjungan,
    waktuKunjungan,
    namaPetugas,
    nipPetugas,
    jabatanPetugas,
    tujuanKunjungan,
    lokasiGPS,
    evaluasiItems,
    temuanUtama,
    rekomendasi,
    rencanaTindakLanjut,
    targetTindakLanjut,
    photos,
    kepalaSekolahNama,
    kepalaSekolahNip,
    tandaTanganKepsek,
    tandaTanganPetugas,
  ]);

  const handleSelectSchool = (school: School) => {
    setSelectedSchool(school);
    setKepalaSekolahNama(school.kepalaSekolah || '');
    setKepalaSekolahNip(school.nipKepalaSekolah || '');
    setShowSchoolPicker(false);
    setSchoolSearch('');
    if (lokasiGPS && school.lintang !== undefined && school.bujur !== undefined) {
      captureCurrentGPS(school.lintang, school.bujur, settings.radiusVerifikasiMeter)
        .then(setLokasiGPS)
        .catch(() => {});
    }
  };

  const handleChangeVisitType = (nextType: VisitType) => {
    setJenisKunjungan(nextType);
    const hasEdits = evaluasiItems.some((i) => i.status !== 'N/A' || i.catatan.trim() !== '');
    if (!hasEdits) {
      setEvaluasiItems(createEvaluationItemsForType(nextType));
    }
  };

  const handleApplyTemplate = () => {
    setEvaluasiItems(createEvaluationItemsForType(jenisKunjungan));
    onNotify('info', `Checklist diperbarui sesuai instrumen ${jenisKunjungan}.`);
  };

  const handleCaptureGPS = async () => {
    setGpsBusy(true);
    setGpsError('');
    try {
      const loc = await captureCurrentGPS(
        selectedSchool?.lintang,
        selectedSchool?.bujur,
        settings.radiusVerifikasiMeter
      );
      setLokasiGPS(loc);
      onNotify('success', `Lokasi GPS berhasil direkam (akurasi ±${loc.accuracy} m).`);
    } catch (err) {
      setGpsError((err as Error).message);
      onNotify('error', (err as Error).message);
    } finally {
      setGpsBusy(false);
    }
  };

  const updateEvalItem = (id: string, patch: Partial<EvaluationItem>) => {
    setEvaluasiItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const addCustomEvalItem = () => {
    const label = customAspect.trim();
    if (!label) return;
    setEvaluasiItems((prev) => [
      ...prev,
      { id: `ev-custom-${Date.now()}`, aspek: label, status: 'N/A', catatan: '' },
    ]);
    setCustomAspect('');
  };

  const removeEvalItem = (id: string) => {
    setEvaluasiItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setPhotoBusy(true);
    try {
      const nowStr = new Date().toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const added: VisitPhoto[] = [];
      for (const file of files) {
        const watermarkLines = settings.watermarkFoto
          ? [
              selectedSchool ? `${selectedSchool.nama} (${selectedSchool.npsn})` : 'DiLap-TiSu',
              `${photoKategori} · ${nowStr}`,
              lokasiGPS
                ? `GPS: ${lokasiGPS.latitude.toFixed(6)}, ${lokasiGPS.longitude.toFixed(6)} (±${lokasiGPS.accuracy}m)`
                : 'GPS: Belum direkam',
            ]
          : undefined;

        const dataUrl = await processAndCompressPhoto(file, {
          maxWidth: 1280,
          quality: 0.78,
          watermarkText: watermarkLines,
        });

        added.push({
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          caption: '',
          kategori: photoKategori,
          takenAt: new Date().toISOString(),
          latitude: lokasiGPS?.latitude,
          longitude: lokasiGPS?.longitude,
        });
      }

      setPhotos((prev) => [...prev, ...added]);
      onNotify('success', `${added.length} foto berhasil dikompresi & dilampirkan.`);
    } catch (err) {
      onNotify('error', `Gagal memproses foto: ${(err as Error).message}`);
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSave = async (status: 'draft' | 'selesai') => {
    if (!selectedSchool) {
      setStep(1);
      setShowSchoolPicker(true);
      onNotify('error', 'Silakan pilih satuan pendidikan terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const rec = buildRecord(status);
      await onSaveVisit(rec, false);
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePDFNow = async (mode: 'download' | 'share') => {
    if (!selectedSchool) {
      setStep(1);
      onNotify('error', 'Silakan pilih satuan pendidikan terlebih dahulu.');
      return;
    }
    setPdfBusy(mode);
    try {
      const rec = buildRecord('selesai');
      await onSaveVisit(rec, true);
      const { blob, filename } = await generateVisitPDF(rec, settings);
      if (mode === 'download') {
        triggerBlobDownload(blob, filename);
        onNotify('success', `Laporan disimpan & PDF diunduh: ${filename}`);
      } else {
        const res = await sharePDFFile(blob, filename, `${selectedSchool.nama} — ${jenisKunjungan}`);
        if (res === 'downloaded') {
          onNotify('info', 'Laporan disimpan & file PDF telah diunduh.');
        }
      }
    } catch (err) {
      onNotify('error', `Gagal membuat PDF: ${(err as Error).message}`);
    } finally {
      setPdfBusy(null);
    }
  };

  const stepDone: Record<number, boolean> = {
    1: Boolean(selectedSchool && lokasiGPS),
    2: evaluasiItems.some((i) => i.status !== 'N/A') || Boolean(temuanUtama.trim()),
    3: photos.length > 0,
    4: Boolean(tandaTanganKepsek),
  };

  const cardCls =
    'rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-5 sm:p-6';
  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-[#D6DFEE] dark:border-[#243554] bg-white dark:bg-[#080D1B] px-3.5 text-sm text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1E40AF] dark:focus:border-[#60A5FA] focus:ring-2 focus:ring-[#1E40AF]/15';
  const labelCls = 'block text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8] mb-1.5';

  const statusButtons: { value: EvaluationStatus; label: string; activeCls: string }[] = [
    { value: 'Baik', label: 'Baik', activeCls: 'bg-[#1E40AF] text-white border-[#1E40AF]' },
    { value: 'Perlu Perbaikan', label: 'Perlu Perbaikan', activeCls: 'bg-[#EA580C] text-white border-[#EA580C]' },
    { value: 'Kritis', label: 'Kritis', activeCls: 'bg-[#B91C1C] text-white border-[#B91C1C]' },
  ];

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white">
              {editingVisit ? 'Edit Dokumentasi Lapangan' : 'Catat Kunjungan Baru'}
            </h1>
            <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] font-mono tabular-nums mt-0.5 truncate">
              {useReportNumber && nomorLaporan ? `Nomor: ${nomorLaporan}` : 'Tanpa Nomor Surat'}
              {selectedSchool ? ` · ${selectedSchool.nama}` : ''}
              {lastAutosaved ? ` · Tersimpan ${lastAutosaved}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-xs font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white whitespace-nowrap shrink-0"
          >
            Tutup
          </button>
        </div>

        {/* Stepper segmented control */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#E6ECF5] dark:bg-[#152038]">
          {STEPS.map((s) => {
            const active = step === s.id;
            const done = stepDone[s.id];
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap truncate flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-white dark:bg-[#0B1222] text-[#1E40AF] dark:text-[#60A5FA] shadow-sm'
                    : 'text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {done && !active ? (
                  <Check className="w-3.5 h-3.5 text-[#1E40AF] dark:text-[#60A5FA] shrink-0" />
                ) : (
                  <span className="tabular-nums">{s.id}.</span>
                )}
                <span className="hidden sm:inline">{s.label}</span>
                <span className="sm:hidden">{s.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1 */}
      {step === 1 && (
        <div className="space-y-4">
          <section className={`${cardCls} space-y-4`}>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                1. Dasar Kegiatan / Kunjungan
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#8A9BB8] mt-0.5">
                Ditampilkan sebagai poin pertama (Bagian A) pada laporan resmi PDF.
              </p>
            </div>
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8]">
                    Sub Kegiatan
                  </label>
                  <VoiceInputButton
                    onTranscript={(txt) => setSubKegiatan((prev) => appendTranscript(prev, txt))}
                    onError={(msg) => onNotify('error', msg)}
                  />
                </div>
                <input
                  type="text"
                  value={subKegiatan}
                  onChange={(e) => setSubKegiatan(e.target.value)}
                  placeholder="Contoh: Pembinaan Kelembagaan dan Manajemen PAUD & Nonformal"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Nomor Surat Tugas</label>
                <input
                  type="text"
                  value={nomorSuratTugas}
                  onChange={(e) => setNomorSuratTugas(e.target.value)}
                  placeholder="Contoh: 094/125/BID.PAUD-PNF/2026"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          </section>

          <section className={`${cardCls} space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Satuan Pendidikan (TK/KB/SPS/TPA/PKBM/SKB) *
              </h2>
              <div className="flex items-center gap-2">
                {selectedSchool && !showSchoolPicker && (
                  <button
                    type="button"
                    onClick={() => setShowSchoolPicker(true)}
                    className="text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                  >
                    Ganti
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenAddSchool}
                  className="min-h-[36px] px-3 inline-flex items-center gap-1 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-xs font-medium text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Manual
                </button>
              </div>
            </div>

            {selectedSchool && !showSchoolPicker ? (
              <div className="rounded-xl bg-[#F4F6FB] dark:bg-[#0B1222] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 space-y-1">
                <p className="text-base font-bold text-[#0F172A] dark:text-white">
                  {selectedSchool.nama}
                </p>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] font-mono tabular-nums">
                  NPSN {selectedSchool.npsn} · {selectedSchool.bentukPendidikan} · {selectedSchool.statusSekolah}
                  {selectedSchool.akreditasi ? ` · Akreditasi ${selectedSchool.akreditasi}` : ''}
                </p>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                  {[selectedSchool.alamat, selectedSchool.kecamatan, selectedSchool.kabupatenKota]
                    .filter(Boolean)
                    .join(', ') || 'Alamat belum tercatat'}
                </p>
                {selectedSchool.kepalaSekolah && (
                  <p className="text-xs text-[#0F172A] dark:text-[#EEF2F9] pt-1">
                    Kepala Satuan: <span className="font-medium">{selectedSchool.kepalaSekolah}</span>
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={schoolSearch}
                    onChange={(e) => setSchoolSearch(e.target.value)}
                    placeholder="Cari nama satuan PAUD & Nonformal, NPSN, atau kecamatan..."
                    className={`${inputCls} pl-10`}
                  />
                </div>

                {schools.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#C6D3E8] dark:border-[#2B3F63] bg-[#F7F9FC] dark:bg-[#0B1222] p-5 text-center space-y-2">
                    <p className="text-sm font-medium text-[#0F172A] dark:text-white">
                      Belum ada data satuan pendidikan tersimpan.
                    </p>
                    <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                      Impor file Excel Dapodik di menu Sekolah atau ketuk Manual di atas.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto rounded-xl border border-[#DDE4F0] dark:border-[#1E2B45] divide-y divide-[#E9EEF7] dark:divide-[#1E2B45]">
                    {filteredSchools.length === 0 ? (
                      <p className="p-4 text-sm text-[#4E5D78] dark:text-[#94A3B8] text-center">
                        Tidak ditemukan satuan dengan kata kunci tersebut.
                      </p>
                    ) : (
                      filteredSchools.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSelectSchool(s)}
                          className="w-full px-4 py-3 text-left hover:bg-[#EEF3FF]/50 dark:hover:bg-[#17233E] transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F172A] dark:text-white truncate">
                              {s.nama}
                            </p>
                            <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] font-mono tabular-nums truncate">
                              {s.npsn} · {s.bentukPendidikan} · {s.kecamatan || s.kabupatenKota || s.statusSekolah}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* GPS Card */}
          <section className={`${cardCls} space-y-3.5`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                  Verifikasi Lokasi GPS Kunjungan
                </h2>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
                  Pastikan Anda berada di lokasi satuan pendidikan saat merekam titik koordinat.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCaptureGPS}
                disabled={gpsBusy}
                className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {gpsBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crosshair className="w-4 h-4" />}
                <span>{lokasiGPS ? 'Perbarui Titik GPS' : 'Ambil Lokasi GPS'}</span>
              </button>
            </div>

            {gpsError && (
              <div className="rounded-xl bg-[#FDF2F2] dark:bg-[#2B1414] border border-[#F5CACA] dark:border-[#5C2424] p-3 flex items-start gap-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{gpsError}</span>
              </div>
            )}

            {lokasiGPS ? (
              <div className="rounded-xl bg-[#F4F6FB] dark:bg-[#0B1222] border border-[#DDE4F0] dark:border-[#1E2B45] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-mono font-semibold text-[#0F172A] dark:text-white tabular-nums">
                    {formatCoords(lokasiGPS.latitude, lokasiGPS.longitude)}
                  </p>
                  <a
                    href={getGoogleMapsUrl(lokasiGPS.latitude, lokasiGPS.longitude)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:underline"
                  >
                    Buka di Peta
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] tabular-nums">
                  Akurasi ±{lokasiGPS.accuracy} meter · Direkam pukul{' '}
                  {new Date(lokasiGPS.capturedAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
                {lokasiGPS.distanceFromSchoolMeters !== undefined && (
                  <p
                    className={`text-xs font-semibold flex items-center gap-1.5 ${
                      lokasiGPS.isWithinRadius
                        ? 'text-[#1E40AF] dark:text-[#60A5FA]'
                        : 'text-[#EA580C] dark:text-[#FB923C]'
                    }`}
                  >
                    {lokasiGPS.isWithinRadius ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      Jarak {formatDistance(lokasiGPS.distanceFromSchoolMeters)} dari koordinat Dapodik (
                      {lokasiGPS.isWithinRadius
                        ? `Terverifikasi dalam radius ${settings.radiusVerifikasiMeter} m`
                        : `Di luar radius acuan ${settings.radiusVerifikasiMeter} m`}
                      )
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#94A3B8]">
                Koordinat GPS belum direkam. Ketuk tombol Ambil Lokasi GPS saat berada di lokasi.
              </p>
            )}
          </section>

          {/* Visit details */}
          <section className={`${cardCls} space-y-4`}>
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Rincian & Jenis Kunjungan
            </h2>

            {useReportNumber && (
              <div>
                <label className={labelCls}>Nomor Surat / Laporan (Opsional)</label>
                <input
                  type="text"
                  value={nomorLaporan}
                  onChange={(e) => setNomorLaporan(e.target.value)}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {VISIT_TYPES.map((vt) => {
                const active = jenisKunjungan === vt.id;
                return (
                  <button
                    key={vt.id}
                    type="button"
                    onClick={() => handleChangeVisitType(vt.id)}
                    className={`text-left rounded-xl border p-3 transition-colors ${
                      active
                        ? 'border-[#1E40AF] dark:border-[#60A5FA] bg-[#EEF3FF]/70 dark:bg-[#162445]'
                        : 'border-[#DDE4F0] dark:border-[#243554] bg-white dark:bg-[#0B1222] hover:bg-[#F4F6FB] dark:hover:bg-[#152038]'
                    }`}
                  >
                    <p
                      className={`text-sm font-semibold ${
                        active
                          ? 'text-[#1E40AF] dark:text-[#60A5FA]'
                          : 'text-[#0F172A] dark:text-white'
                      }`}
                    >
                      {vt.label}
                    </p>
                    <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5 line-clamp-1">
                      {vt.ringkasan}
                    </p>
                  </button>
                );
              })}
            </div>

            {jenisKunjungan === 'Lainnya' && (
              <div>
                <label className={labelCls}>Sebutkan Jenis Kunjungan</label>
                <input
                  type="text"
                  value={jenisLainnya}
                  onChange={(e) => setJenisLainnya(e.target.value)}
                  placeholder="Misal: Verifikasi Izin Operasional / Pendampingan Akreditasi"
                  className={inputCls}
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className={labelCls}>Tanggal</label>
                <input
                  type="date"
                  value={tanggalKunjungan}
                  onChange={(e) => setTanggalKunjungan(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Waktu</label>
                <input
                  type="time"
                  value={waktuKunjungan}
                  onChange={(e) => setWaktuKunjungan(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div className="col-span-2">
                <label className={labelCls}>Nama Petugas</label>
                <input
                  type="text"
                  value={namaPetugas}
                  onChange={(e) => setNamaPetugas(e.target.value)}
                  placeholder="Nama lengkap petugas"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>NIP Petugas</label>
                <input
                  type="text"
                  value={nipPetugas}
                  onChange={(e) => setNipPetugas(e.target.value)}
                  placeholder="Opsional"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Jabatan</label>
                <input
                  type="text"
                  value={jabatanPetugas}
                  onChange={(e) => setJabatanPetugas(e.target.value)}
                  placeholder="Penilik / Pengawas PAUD & PNF"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8]">
                  Uraian Tujuan / Agenda Kunjungan
                </label>
                <VoiceInputButton
                  onTranscript={(txt) => setTujuanKunjungan((prev) => appendTranscript(prev, txt))}
                  onError={(msg) => onNotify('error', msg)}
                />
              </div>
              <textarea
                rows={2}
                value={tujuanKunjungan}
                onChange={(e) => setTujuanKunjungan(e.target.value)}
                placeholder="Ketik atau gunakan tombol Dikte Suara untuk mengisi tujuan kunjungan..."
                className="w-full rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0B1222] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15"
              />
            </div>
          </section>
        </div>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#DDE4F0] dark:border-[#1E2B45] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Instrumen: {jenisKunjungan}
                </h2>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                  Nilai setiap aspek dan ketuk ikon mikrofon untuk mendikte catatan lapangan.
                </p>
              </div>
              <button
                type="button"
                onClick={handleApplyTemplate}
                className="min-h-[36px] px-3 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-xs font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] whitespace-nowrap"
              >
                Muat Ulang Template
              </button>
            </div>

            <div className="divide-y divide-[#E9EEF7] dark:divide-[#1E2B45]">
              {evaluasiItems.map((item, idx) => (
                <div key={item.id} className="p-4 sm:px-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-[#0F172A] dark:text-[#EEF2F9] leading-snug">
                      <span className="text-[#4E5D78] dark:text-[#94A3B8] tabular-nums mr-1.5">
                        {idx + 1}.
                      </span>
                      {item.aspek}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeEvalItem(item.id)}
                      className="min-h-[36px] min-w-[36px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-[#B91C1C]"
                      aria-label="Hapus aspek"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {statusButtons.map((btn) => {
                      const active = item.status === btn.value;
                      return (
                        <button
                          key={btn.value}
                          type="button"
                          onClick={() =>
                            updateEvalItem(item.id, { status: active ? 'N/A' : btn.value })
                          }
                          className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? btn.activeCls
                              : 'border-[#DDE4F0] dark:border-[#263859] bg-[#F4F6FB] dark:bg-[#0B1222] text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          {btn.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.catatan}
                      onChange={(e) => updateEvalItem(item.id, { catatan: e.target.value })}
                      placeholder="Catatan kondisi lapangan (ketik atau tekan ikon mic)..."
                      className="flex-1 min-h-[38px] rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-[#F7F9FC] dark:bg-[#0B1222] px-3 text-xs text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
                    />
                    <VoiceInputButton
                      compact
                      onTranscript={(txt) =>
                        updateEvalItem(item.id, { catatan: appendTranscript(item.catatan, txt) })
                      }
                      onError={(msg) => onNotify('error', msg)}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 sm:px-5 bg-[#F7F9FC] dark:bg-[#0C1426] border-t border-[#DDE4F0] dark:border-[#1E2B45] flex gap-2">
              <input
                type="text"
                value={customAspect}
                onChange={(e) => setCustomAspect(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomEvalItem();
                  }
                }}
                placeholder="Tambah butir evaluasi khusus..."
                className={`${inputCls} flex-1`}
              />
              <button
                type="button"
                onClick={addCustomEvalItem}
                className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah</span>
              </button>
            </div>
          </section>

          <section className={`${cardCls} space-y-4`}>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Uraian Evaluasi & Rekomendasi
              </h2>
              <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
                Gunakan tombol Dikte Suara (Bahasa Indonesia) untuk mengisi uraian lebih cepat di lapangan.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8]">
                  Temuan Utama
                </label>
                <VoiceInputButton
                  onTranscript={(txt) => setTemuanUtama((prev) => appendTranscript(prev, txt))}
                  onError={(msg) => onNotify('error', msg)}
                />
              </div>
              <textarea
                rows={3}
                value={temuanUtama}
                onChange={(e) => setTemuanUtama(e.target.value)}
                placeholder="Uraikan temuan penting, kelebihan, atau kendala yang diamati..."
                className="w-full rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0B1222] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8]">
                  Rekomendasi / Saran
                </label>
                <VoiceInputButton
                  onTranscript={(txt) => setRekomendasi((prev) => appendTranscript(prev, txt))}
                  onError={(msg) => onNotify('error', msg)}
                />
              </div>
              <textarea
                rows={3}
                value={rekomendasi}
                onChange={(e) => setRekomendasi(e.target.value)}
                placeholder="Saran perbaikan atau apresiasi untuk satuan pendidikan..."
                className="w-full rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0B1222] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8]">
                    Rencana Tindak Lanjut
                  </label>
                  <VoiceInputButton
                    onTranscript={(txt) =>
                      setRencanaTindakLanjut((prev) => appendTranscript(prev, txt))
                    }
                    onError={(msg) => onNotify('error', msg)}
                  />
                </div>
                <input
                  type="text"
                  value={rencanaTindakLanjut}
                  onChange={(e) => setRencanaTindakLanjut(e.target.value)}
                  placeholder="Langkah konkret yang akan ditindaklanjuti satuan/dinas"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Target Penyelesaian</label>
                <input
                  type="date"
                  value={targetTindakLanjut}
                  onChange={(e) => setTargetTindakLanjut(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* STEP 3 */}
      {step === 3 && (
        <div className="space-y-4">
          <section className={`${cardCls} space-y-4`}>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Ambil / Unggah Foto Bukti Kunjungan
              </h2>
              <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
                Foto otomatis dikompresi agar hemat penyimpanan offline
                {settings.watermarkFoto ? ' dan dilengkapi watermark waktu serta koordinat GPS.' : '.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Kategori Foto</label>
                <select
                  value={photoKategori}
                  onChange={(e) => setPhotoKategori(e.target.value)}
                  className={inputCls}
                >
                  {PHOTO_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 flex items-end gap-2.5">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFilesSelected}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFilesSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={photoBusy}
                  className="flex-1 min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {photoBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  <span>Buka Kamera</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={photoBusy}
                  className="flex-1 min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-[#0F172A] dark:text-[#EEF2F9] text-sm font-semibold hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <ImagePlus className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                  <span>Pilih Galeri</span>
                </button>
              </div>
            </div>

            {photos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#C6D3E8] dark:border-[#2B3F63] bg-[#F7F9FC] dark:bg-[#0B1222] p-8 text-center space-y-1.5">
                <Camera className="w-7 h-7 text-[#94A3B8] mx-auto" />
                <p className="text-sm font-medium text-[#0F172A] dark:text-white">
                  Belum ada foto dokumentasi
                </p>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                  Disarankan melampirkan tampak depan satuan, kegiatan bermain-belajar, APE, atau kondisi sanitasi ramah anak.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                {photos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="rounded-xl border border-[#DDE4F0] dark:border-[#1E2B45] bg-[#F7F9FC] dark:bg-[#0B1222] overflow-hidden flex flex-col"
                  >
                    <div className="relative bg-[#E3EAF6] dark:bg-[#17233E]">
                      <img
                        src={photo.dataUrl}
                        alt={photo.caption || photo.kategori}
                        className="w-full h-48 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                        className="absolute top-2.5 right-2.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0F172A]/80 text-white hover:bg-[#B91C1C] transition-colors"
                        aria-label="Hapus foto"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                        <span className="font-semibold text-[#0F172A] dark:text-white">
                          {idx + 1}. {photo.kategori}
                        </span>
                        <span className="tabular-nums">
                          {new Date(photo.takenAt).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={photo.caption}
                          onChange={(e) =>
                            setPhotos((prev) =>
                              prev.map((p) =>
                                p.id === photo.id ? { ...p, caption: e.target.value } : p
                              )
                            )
                          }
                          placeholder="Keterangan foto (atau tekan ikon mic)..."
                          className="flex-1 min-h-[38px] rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0F172A] px-3 text-xs text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
                        />
                        <VoiceInputButton
                          compact
                          onTranscript={(txt) =>
                            setPhotos((prev) =>
                              prev.map((p) =>
                                p.id === photo.id
                                  ? { ...p, caption: appendTranscript(p.caption, txt) }
                                  : p
                              )
                            )
                          }
                          onError={(msg) => onNotify('error', msg)}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* STEP 4 */}
      {step === 4 && (
        <div className="space-y-4">
          <section className={`${cardCls} space-y-5`}>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Pengesahan & Tanda Tangan Digital
              </h2>
              <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
                Minta Kepala Satuan menandatangani langsung di layar perangkat sebagai bukti kehadiran kunjungan.
              </p>
            </div>

            <div className="rounded-xl bg-[#F4F6FB] dark:bg-[#0B1222] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Nama Kepala Satuan</label>
                  <input
                    type="text"
                    value={kepalaSekolahNama}
                    onChange={(e) => setKepalaSekolahNama(e.target.value)}
                    placeholder="Nama lengkap & gelar"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>NIP Kepala Satuan</label>
                  <input
                    type="text"
                    value={kepalaSekolahNip}
                    onChange={(e) => setKepalaSekolahNip(e.target.value)}
                    placeholder="Opsional"
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              </div>
              <SignaturePad
                label="Tanda Tangan Kepala Satuan Pendidikan"
                sublabel={kepalaSekolahNama || selectedSchool?.nama}
                value={tandaTanganKepsek}
                onChange={setTandaTanganKepsek}
              />
            </div>

            <div className="rounded-xl bg-[#F4F6FB] dark:bg-[#0B1222] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 space-y-3.5">
              <SignaturePad
                label="Tanda Tangan Petugas Kunjungan"
                sublabel={namaPetugas || jabatanPetugas}
                value={tandaTanganPetugas}
                onChange={setTandaTanganPetugas}
              />
            </div>
          </section>

          <section className={`${cardCls} space-y-4`}>
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Ringkasan Sebelum Terbit PDF
            </h2>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <dt className="text-[#4E5D78] dark:text-[#94A3B8]">Satuan</dt>
                <dd className="font-semibold text-[#0F172A] dark:text-white truncate mt-0.5">
                  {selectedSchool?.nama || 'Belum dipilih'}
                </dd>
              </div>
              <div>
                <dt className="text-[#4E5D78] dark:text-[#94A3B8]">Tanggal</dt>
                <dd className="font-semibold text-[#0F172A] dark:text-white mt-0.5">
                  {formatIndonesianDate(tanggalKunjungan)}
                </dd>
              </div>
              <div>
                <dt className="text-[#4E5D78] dark:text-[#94A3B8]">GPS & Foto</dt>
                <dd className="font-semibold text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                  {lokasiGPS ? 'GPS Ada' : 'Tanpa GPS'} · {photos.length} Foto
                </dd>
              </div>
              <div>
                <dt className="text-[#4E5D78] dark:text-[#94A3B8]">Format Kertas</dt>
                <dd className="font-semibold text-[#0F172A] dark:text-white mt-0.5 uppercase">
                  {settings.pdfFormat?.ukuranKertas || 'A4'} · {settings.pdfFormat?.kolomFoto || 2} Kolom Foto
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleGeneratePDFNow('download')}
                disabled={pdfBusy !== null || saving}
                className="min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] disabled:opacity-60 transition-colors"
              >
                {pdfBusy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                <span>Simpan & Unduh Laporan PDF</span>
              </button>
              <button
                type="button"
                onClick={() => handleGeneratePDFNow('share')}
                disabled={pdfBusy !== null || saving}
                className="min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E40AF]/35 dark:border-[#60A5FA]/35 bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-sm font-semibold hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] disabled:opacity-60 transition-colors"
              >
                {pdfBusy === 'share' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span>Simpan & Bagikan PDF</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Footer nav */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 pb-4">
        <div className="flex items-center gap-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-sm font-medium text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847]"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSave('draft')}
            disabled={saving || pdfBusy !== null}
            className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-sm font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Draft</span>
          </button>
        </div>

        {step < 4 ? (
          <button
            type="button"
            onClick={() => {
              if (step === 1 && !selectedSchool) {
                setShowSchoolPicker(true);
                onNotify('error', 'Pilih satuan pendidikan terlebih dahulu sebelum melanjutkan.');
                return;
              }
              setStep((s) => Math.min(4, s + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[44px] px-5 inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] transition-colors"
          >
            <span>Lanjutkan</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleSave('selesai')}
            disabled={saving || pdfBusy !== null}
            className="min-h-[44px] px-5 inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] dark:bg-white text-white dark:text-[#080D1B] text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Simpan Selesai</span>
          </button>
        )}
      </div>
    </div>
  );
};
