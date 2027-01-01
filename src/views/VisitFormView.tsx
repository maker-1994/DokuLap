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
  Copy,
  CheckCheck,
  ArrowLeft,
  ArrowRight,
  ZoomIn,
  X,
  Eye,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import {
  JENJANG_OPTIONS,
  type EvaluationItem,
  type EvaluationStatus,
  type GPSLocation,
  type InspectorSettings,
  type JenjangPAUD,
  type School,
  type VisitPhoto,
  type VisitRecord,
  type VisitType,
} from '../types';
import { createEvaluationItemsForType, VISIT_TYPES } from '../data/instruments';
import {
  captureCurrentGPS,
  createManualGPS,
  formatCoords,
  formatDistance,
  getGoogleMapsUrl,
  parseCoordinatePair,
  recalculateGPSDistance,
} from '../lib/geo';
import { currentTimeHHMM, formatIndonesianDate, processAndCompressPhoto, todayISO } from '../lib/image';
import { generateVisitPDF, sharePDFFile, triggerBlobDownload } from '../lib/pdf';
import { copyTextToClipboard } from '../lib/pwa';
import { SignaturePad } from '../components/SignaturePad';
import { appendTranscript, VoiceInputButton } from '../components/VoiceInputButton';
import { ReportPreviewModal } from '../components/ReportPreviewModal';

interface VisitFormViewProps {
  schools: School[];
  settings: InspectorSettings;
  editingVisit?: VisitRecord | null;
  presetType?: VisitType;
  presetSchool?: School | null;
  newlyAddedSchool?: School | null;
  onConsumeNewSchool?: () => void;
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

const SCHOOL_SIGNER_PRESETS = [
  'Kepala Satuan Pendidikan',
  'Plt. Kepala Satuan',
  'Wakil Kepala',
  'Guru / Pendidik',
  'Pengelola / Operator',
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
  newlyAddedSchool,
  onConsumeNewSchool,
  onSaveVisit,
  onOpenAddSchool,
  onCancel,
  onNotify,
}) => {
  const useReportNumber = settings.pdfFormat?.tampilkanNomorSurat !== false;
  const [step, setStep] = useState<number>(1);
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolJenjangFilter, setSchoolJenjangFilter] = useState<'Semua' | JenjangPAUD>('Semua');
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
  const [tanggalSuratTugas, setTanggalSuratTugas] = useState(
    editingVisit?.tanggalSuratTugas ?? settings.defaultTanggalSuratTugas ?? ''
  );
  const [lokasiGPS, setLokasiGPS] = useState<GPSLocation | undefined>(editingVisit?.lokasiGPS);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [gpsCopied, setGpsCopied] = useState(false);
  const [showManualGPS, setShowManualGPS] = useState(false);
  const [manualCoordInput, setManualCoordInput] = useState('');

  const [evaluasiItems, setEvaluasiItems] = useState<EvaluationItem[]>(
    editingVisit?.evaluasiItems ?? createEvaluationItemsForType(initialType)
  );
  const [customAspect, setCustomAspect] = useState('');
  const [temuanUtama, setTemuanUtama] = useState(editingVisit?.temuanUtama ?? '');
  const [rekomendasi, setRekomendasi] = useState(editingVisit?.rekomendasi ?? '');
  const [rencanaTindakLanjut, setRencanaTindakLanjut] = useState(editingVisit?.rencanaTindakLanjut ?? '');
  const [targetTindakLanjut, setTargetTindakLanjut] = useState(editingVisit?.targetTindakLanjut ?? '');

  const [photos, setPhotos] = useState<VisitPhoto[]>(editingVisit?.photos ?? []);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [draggingPhoto, setDraggingPhoto] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<VisitPhoto | null>(null);
  const [showLivePreview, setShowLivePreview] = useState(false);

  const [gunakanTtdKepsek, setGunakanTtdKepsek] = useState<boolean>(
    editingVisit?.gunakanTtdKepsek ?? (settings.pdfFormat?.tampilkanTtdKepsek !== false)
  );
  const defaultSchoolSignerRole =
    settings.pdfFormat?.labelTtdKiriJabatan?.trim() || 'Kepala Satuan Pendidikan';
  const [kepalaSekolahJabatan, setKepalaSekolahJabatan] = useState(
    editingVisit?.kepalaSekolahJabatan ?? defaultSchoolSignerRole
  );
  const [kepalaSekolahNama, setKepalaSekolahNama] = useState(
    editingVisit?.kepalaSekolahNama ?? presetSchool?.kepalaSekolah ?? ''
  );
  const [kepalaSekolahNip, setKepalaSekolahNip] = useState(
    editingVisit?.kepalaSekolahNip ?? presetSchool?.nipKepalaSekolah ?? ''
  );
  const [editingSchoolSigner, setEditingSchoolSigner] = useState<boolean>(
    Boolean(!editingVisit && !presetSchool?.kepalaSekolah)
  );
  const [tandaTanganKepsek, setTandaTanganKepsek] = useState<string | undefined>(
    editingVisit?.tandaTanganKepsek
  );
  const [tandaTanganPetugas, setTandaTanganPetugas] = useState<string | undefined>(
    editingVisit?.tandaTanganPetugas ?? settings.tandaTanganPetugasDefault
  );
  const [tandaTanganPetugasScale, setTandaTanganPetugasScale] = useState<number>(
    editingVisit?.tandaTanganPetugasScale ?? settings.tandaTanganPetugasScale ?? 100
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
    return schools
      .filter((s) => {
        if (schoolJenjangFilter !== 'Semua' && s.bentukPendidikan !== schoolJenjangFilter) {
          return false;
        }
        if (!q) return true;
        return (
          s.nama.toLowerCase().includes(q) ||
          s.npsn.toLowerCase().includes(q) ||
          s.kecamatan.toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [schools, schoolSearch, schoolJenjangFilter]);

  const buildRecord = (status: 'draft' | 'selesai'): VisitRecord => {
    if (!selectedSchool) {
      throw new Error('Pilih satuan pendidikan terlebih dahulu.');
    }
    return {
      id: reportId,
      nomorLaporan: useReportNumber ? nomorLaporan.trim() : '',
      subKegiatan: subKegiatan.trim(),
      nomorSuratTugas: nomorSuratTugas.trim(),
      tanggalSuratTugas: tanggalSuratTugas.trim(),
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
      gunakanTtdKepsek,
      kepalaSekolahJabatan: kepalaSekolahJabatan.trim() || defaultSchoolSignerRole,
      kepalaSekolahNama: kepalaSekolahNama.trim(),
      kepalaSekolahNip: kepalaSekolahNip.trim(),
      tandaTanganKepsek,
      tandaTanganPetugas,
      tandaTanganPetugasScale,
      status,
      cloudArchive: editingVisit?.cloudArchive,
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
    tanggalSuratTugas,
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
    gunakanTtdKepsek,
    kepalaSekolahJabatan,
    kepalaSekolahNama,
    kepalaSekolahNip,
    tandaTanganKepsek,
    tandaTanganPetugas,
  ]);

  const handleSelectSchool = (school: School) => {
    setSelectedSchool(school);
    setKepalaSekolahJabatan(defaultSchoolSignerRole);
    setKepalaSekolahNama(school.kepalaSekolah || '');
    setKepalaSekolahNip(school.nipKepalaSekolah || '');
    setEditingSchoolSigner(!school.kepalaSekolah);
    setShowSchoolPicker(false);
    setSchoolSearch('');
    if (!editingVisit && useReportNumber) {
      setNomorLaporan(
        makeReportNumber(settings.pdfFormat?.prefixNomorSurat || 'DKL', tanggalKunjungan, school.npsn)
      );
    }
    if (lokasiGPS) {
      setLokasiGPS(
        recalculateGPSDistance(
          lokasiGPS,
          school.lintang,
          school.bujur,
          settings.radiusVerifikasiMeter
        )
      );
    }
  };

  useEffect(() => {
    if (!newlyAddedSchool) return;
    handleSelectSchool(newlyAddedSchool);
    onNotify('success', `${newlyAddedSchool.nama} otomatis dipilih untuk kunjungan ini.`);
    onConsumeNewSchool?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newlyAddedSchool]);

  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto]);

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
      setShowManualGPS(false);
      onNotify('success', `Lokasi GPS berhasil direkam (akurasi ±${loc.accuracy} m).`);
    } catch (err) {
      setGpsError((err as Error).message);
      onNotify('error', (err as Error).message);
    } finally {
      setGpsBusy(false);
    }
  };

  const handleApplyManualGPS = () => {
    const parsed = parseCoordinatePair(manualCoordInput);
    if (!parsed) {
      setGpsError('Format koordinat tidak valid. Contoh: -6.914744, 107.609810');
      onNotify('error', 'Format koordinat tidak valid. Gunakan: Lintang, Bujur');
      return;
    }
    const loc = createManualGPS(
      parsed.latitude,
      parsed.longitude,
      selectedSchool?.lintang,
      selectedSchool?.bujur,
      settings.radiusVerifikasiMeter
    );
    setLokasiGPS(loc);
    setGpsError('');
    setShowManualGPS(false);
    setManualCoordInput('');
    onNotify('success', 'Koordinat manual berhasil diterapkan.');
  };

  const handleUseSchoolDapodikCoords = () => {
    if (
      !selectedSchool ||
      typeof selectedSchool.lintang !== 'number' ||
      typeof selectedSchool.bujur !== 'number' ||
      (selectedSchool.lintang === 0 && selectedSchool.bujur === 0)
    ) {
      return;
    }
    const loc = createManualGPS(
      selectedSchool.lintang,
      selectedSchool.bujur,
      selectedSchool.lintang,
      selectedSchool.bujur,
      settings.radiusVerifikasiMeter
    );
    setLokasiGPS(loc);
    setGpsError('');
    setShowManualGPS(false);
    onNotify('success', 'Koordinat acuan Dapodik diterapkan.');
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

  const handleMarkAllBaik = () => {
    setEvaluasiItems((prev) => prev.map((it) => ({ ...it, status: 'Baik' })));
    onNotify('info', 'Semua aspek evaluasi ditandai "Baik". Sesuaikan butir yang perlu catatan.');
  };

  const handleCopyGPS = async () => {
    if (!lokasiGPS) return;
    const ok = await copyTextToClipboard(`${lokasiGPS.latitude.toFixed(6)}, ${lokasiGPS.longitude.toFixed(6)}`);
    if (ok) {
      setGpsCopied(true);
      onNotify('success', 'Koordinat GPS berhasil disalin.');
      setTimeout(() => setGpsCopied(false), 1800);
    } else {
      onNotify('error', 'Tidak dapat menyalin koordinat di perangkat ini.');
    }
  };

  const processPhotoFiles = async (files: File[]) => {
    const imageFiles = files.filter(
      (f) =>
        f.type.startsWith('image/') ||
        (!f.type && /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name))
    );
    if (imageFiles.length === 0) {
      onNotify('error', 'Hanya file gambar (JPG, PNG, WebP) yang dapat dilampirkan.');
      return;
    }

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
      for (const file of imageFiles) {
        const watermarkLines = settings.watermarkFoto
          ? [
              selectedSchool ? `${selectedSchool.nama} (${selectedSchool.npsn})` : 'DokuLap',
              nowStr,
              lokasiGPS
                ? lokasiGPS.accuracy === 0
                  ? `GPS: ${lokasiGPS.latitude.toFixed(6)}, ${lokasiGPS.longitude.toFixed(6)} (Manual)`
                  : `GPS: ${lokasiGPS.latitude.toFixed(6)}, ${lokasiGPS.longitude.toFixed(6)} (±${lokasiGPS.accuracy}m)`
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

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    await processPhotoFiles(files);
  };

  const handlePhotoDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingPhoto(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;
    await processPhotoFiles(files);
  };

  const movePhoto = (index: number, direction: -1 | 1) => {
    setPhotos((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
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

  const evalSummary = useMemo(() => {
    const total = evaluasiItems.length;
    const baik = evaluasiItems.filter((i) => i.status === 'Baik').length;
    const perlu = evaluasiItems.filter((i) => i.status === 'Perlu Perbaikan').length;
    const kritis = evaluasiItems.filter((i) => i.status === 'Kritis').length;
    const assessed = baik + perlu + kritis;
    return {
      total,
      baik,
      perlu,
      kritis,
      assessed,
      percent: total > 0 ? Math.round((assessed / total) * 100) : 0,
    };
  }, [evaluasiItems]);

  const missingCaptionCount = useMemo(
    () => photos.filter((p) => !p.caption.trim()).length,
    [photos]
  );

  const stepDone: Record<number, boolean> = {
    1: Boolean(selectedSchool && lokasiGPS),
    2: evalSummary.assessed > 0 || Boolean(temuanUtama.trim()),
    3: photos.length > 0,
    4: Boolean((!gunakanTtdKepsek || tandaTanganKepsek) && tandaTanganPetugas),
  };

  const completionChecklist = [
    {
      label: 'Satuan Pendidikan',
      detail: selectedSchool ? selectedSchool.nama : 'Belum dipilih',
      done: Boolean(selectedSchool),
      step: 1,
    },
    {
      label: 'Koordinat GPS',
      detail: lokasiGPS
        ? lokasiGPS.accuracy === 0
          ? 'Input manual koordinat'
          : `Akurasi ±${lokasiGPS.accuracy} m`
        : 'Belum direkam',
      done: Boolean(lokasiGPS),
      step: 1,
    },
    {
      label: 'Evaluasi / Temuan',
      detail: `${evalSummary.assessed}/${evalSummary.total} aspek dinilai`,
      done: evalSummary.assessed > 0 || Boolean(temuanUtama.trim()),
      step: 2,
    },
    {
      label: 'Foto Dokumentasi',
      detail:
        photos.length === 0
          ? 'Belum ada foto'
          : missingCaptionCount > 0
            ? `${photos.length} foto (${missingCaptionCount} tanpa keterangan)`
            : `${photos.length} foto lengkap keterangan`,
      done: photos.length > 0,
      step: 3,
    },
    {
      label: 'TTD Kepala Satuan',
      detail: !gunakanTtdKepsek
        ? 'Tidak digunakan'
        : tandaTanganKepsek
          ? 'Sudah ditandatangani'
          : 'Belum ditandatangani',
      done: !gunakanTtdKepsek || Boolean(tandaTanganKepsek),
      step: 4,
    },
    {
      label: 'TTD Petugas',
      detail: tandaTanganPetugas ? 'Sudah ditandatangani' : 'Belum ditandatangani',
      done: Boolean(tandaTanganPetugas),
      step: 4,
    },
  ];

  const goToStep = (target: number) => {
    const clamped = Math.max(1, Math.min(4, target));
    if (clamped > 1 && !selectedSchool) {
      setStep(1);
      setShowSchoolPicker(true);
      onNotify('error', 'Pilih satuan pendidikan terlebih dahulu sebelum melanjutkan.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setStep(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const previewRecord = useMemo(() => {
    if (!showLivePreview || !selectedSchool) return null;
    try {
      return buildRecord(editingVisit?.status === 'selesai' ? 'selesai' : 'draft');
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showLivePreview, selectedSchool, nomorLaporan, subKegiatan, nomorSuratTugas, tanggalSuratTugas, jenisKunjungan, jenisLainnya, tanggalKunjungan, waktuKunjungan, namaPetugas, nipPetugas, jabatanPetugas, tujuanKunjungan, lokasiGPS, evaluasiItems, temuanUtama, rekomendasi, rencanaTindakLanjut, targetTindakLanjut, photos, gunakanTtdKepsek, kepalaSekolahJabatan, kepalaSekolahNama, kepalaSekolahNip, tandaTanganKepsek, tandaTanganPetugas]);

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
                onClick={() => goToStep(s.id)}
                className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold transition-all active:scale-[0.98] whitespace-nowrap truncate flex items-center justify-center gap-1 ${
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
        <div key="step-1" className="space-y-4 anim-row-enter">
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelCls}>Nomor Surat Tugas</label>
                  <input
                    type="text"
                    value={nomorSuratTugas}
                    onChange={(e) => setNomorSuratTugas(e.target.value)}
                    placeholder="Contoh: 094/125/BID.PAUD-PNF/2026"
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Tanggal Surat Tugas</label>
                  <input
                    type="date"
                    value={tanggalSuratTugas}
                    onChange={(e) => setTanggalSuratTugas(e.target.value)}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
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

                {schools.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(['Semua', ...JENJANG_OPTIONS] as const).map((opt) => {
                      const active = schoolJenjangFilter === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setSchoolJenjangFilter(opt)}
                          className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-[#1E40AF] dark:bg-[#2563EB] text-white border-[#1E40AF] dark:border-[#2563EB]'
                              : 'bg-[#F4F6FB] dark:bg-[#0B1222] text-[#4E5D78] dark:text-[#94A3B8] border-[#DDE4F0] dark:border-[#243554] hover:border-[#1E40AF]/50'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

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
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCopyGPS}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] transition-colors"
                    >
                      {gpsCopied ? (
                        <Check className="w-3.5 h-3.5 text-[#1E40AF] dark:text-[#60A5FA]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{gpsCopied ? 'Disalin' : 'Salin'}</span>
                    </button>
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
                </div>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] tabular-nums">
                  {lokasiGPS.accuracy === 0
                    ? 'Input manual koordinat'
                    : `Akurasi ±${lokasiGPS.accuracy} meter`}{' '}
                  · Direkam pukul{' '}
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

            <div className="pt-0.5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={() => setShowManualGPS((v) => !v)}
                className="text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] underline-offset-2 hover:underline"
              >
                {showManualGPS ? 'Tutup input manual koordinat' : 'Input manual koordinat (cadangan)'}
              </button>
              {selectedSchool &&
                typeof selectedSchool.lintang === 'number' &&
                typeof selectedSchool.bujur === 'number' &&
                !(selectedSchool.lintang === 0 && selectedSchool.bujur === 0) && (
                  <button
                    type="button"
                    onClick={handleUseSchoolDapodikCoords}
                    className="text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:underline"
                  >
                    Pakai titik Dapodik
                  </button>
                )}
            </div>

            {showManualGPS && (
              <div className="rounded-xl bg-[#F4F6FB] dark:bg-[#0B1222] border border-[#DDE4F0] dark:border-[#1E2B45] p-3 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={manualCoordInput}
                  onChange={(e) => setManualCoordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyManualGPS();
                    }
                  }}
                  placeholder="Tempel dari Google Maps, contoh: -6.914744, 107.609810"
                  className={`${inputCls} font-mono text-xs flex-1`}
                />
                <button
                  type="button"
                  onClick={handleApplyManualGPS}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#173082] whitespace-nowrap shrink-0"
                >
                  Terapkan
                </button>
              </div>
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
        <div key="step-2" className="space-y-4 anim-row-enter">
          <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#DDE4F0] dark:border-[#1E2B45] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    Instrumen: {jenisKunjungan}
                  </h2>
                  <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                    Nilai setiap aspek dan ketuk ikon mikrofon untuk mendikte catatan lapangan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleMarkAllBaik}
                    className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#EEF3FF] dark:bg-[#162445] border border-[#1E40AF]/25 dark:border-[#60A5FA]/30 text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] active:scale-[0.97] transition-all whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Tandai Semua Baik</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyTemplate}
                    className="min-h-[36px] px-3 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-xs font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] whitespace-nowrap"
                  >
                    Muat Ulang Template
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium">
                  <span className="text-[#0F172A] dark:text-white tabular-nums">
                    Progres Penilaian: <strong>{evalSummary.assessed}</strong> / {evalSummary.total} aspek ({evalSummary.percent}%)
                  </span>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="text-[#1E40AF] dark:text-[#60A5FA]">Baik: {evalSummary.baik}</span>
                    <span className="text-[#EA580C] dark:text-[#FB923C]">Perlu: {evalSummary.perlu}</span>
                    <span className="text-[#B91C1C] dark:text-[#FCA5A5]">Kritis: {evalSummary.kritis}</span>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-[#E6ECF5] dark:bg-[#17233E] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1E40AF] to-[#EA580C] transition-all duration-300"
                    style={{ width: `${evalSummary.percent}%` }}
                  />
                </div>
              </div>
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
                          className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-semibold transition-all active:scale-[0.97] whitespace-nowrap ${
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

            <div className="p-4 sm:px-5 bg-[#F7F9FC] dark:bg-[#0C1426] border-t border-[#DDE4F0] dark:border-[#1E2B45] flex flex-wrap sm:flex-nowrap items-center gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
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
                  placeholder="Tambah butir evaluasi khusus (ketik atau mic)..."
                  className={`${inputCls} flex-1 min-w-0`}
                />
                <VoiceInputButton
                  compact
                  onTranscript={(txt) =>
                    setCustomAspect((prev) => appendTranscript(prev, txt))
                  }
                  onError={(msg) => onNotify('error', msg)}
                />
              </div>
              <button
                type="button"
                onClick={addCustomEvalItem}
                className="min-h-[44px] px-4 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] active:scale-[0.98] transition-all shrink-0"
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
        <div key="step-3" className="space-y-4 anim-row-enter">
          <section className={`${cardCls} space-y-4`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Ambil / Unggah Foto Bukti Kunjungan
                </h2>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
                  Foto otomatis dikompresi agar hemat penyimpanan offline
                  {settings.watermarkFoto ? ' dan dilengkapi watermark waktu serta koordinat GPS.' : '.'}{' '}
                  Isi keterangan pada setiap foto yang dilampirkan.
                </p>
              </div>
              {photos.length > 0 && (
                <span className="text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] tabular-nums shrink-0">
                  {photos.length} Foto
                </span>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDraggingPhoto(true);
              }}
              onDragLeave={() => setDraggingPhoto(false)}
              onDrop={handlePhotoDrop}
              className={`rounded-2xl border-2 border-dashed p-3.5 sm:p-4 transition-all ${
                draggingPhoto
                  ? 'border-[#1E40AF] dark:border-[#60A5FA] bg-[#EEF3FF]/70 dark:bg-[#162445]/60 scale-[1.01]'
                  : 'border-[#D6DFEE] dark:border-[#263859] bg-[#F7F9FC]/70 dark:bg-[#0B1222]/60'
              }`}
            >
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={photoBusy}
                  className="min-h-[50px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] active:scale-[0.98] disabled:opacity-60 transition-all whitespace-nowrap"
                >
                  {photoBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  <span>Buka Kamera</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={photoBusy}
                  className="min-h-[50px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-[#0F172A] dark:text-[#EEF2F9] text-sm font-semibold hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] active:scale-[0.98] disabled:opacity-60 transition-all whitespace-nowrap"
                >
                  <ImagePlus className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                  <span>Pilih Galeri</span>
                </button>
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] text-center mt-2.5">
                {draggingPhoto
                  ? 'Lepaskan file gambar di sini untuk langsung mengompresi & melampirkan'
                  : 'Anda juga dapat menyeret & melepas (drag-and-drop) beberapa foto sekaligus ke area ini.'}
              </p>
            </div>

            {photos.length > 0 && missingCaptionCount > 0 && (
              <div className="rounded-xl bg-[#FFF7ED] dark:bg-[#2E1A0D] border border-[#FDBA74]/60 dark:border-[#9A3412] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#C2410C] dark:text-[#FDBA74]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  <strong className="tabular-nums">{missingCaptionCount}</strong> foto belum memiliki keterangan. Tambahkan deskripsi singkat agar lampiran PDF lebih informatif.
                </span>
              </div>
            )}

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
                    className="rounded-xl border border-[#DDE4F0] dark:border-[#1E2B45] bg-[#F7F9FC] dark:bg-[#0B1222] overflow-hidden flex flex-col anim-row-enter"
                  >
                    <div className="relative bg-[#E3EAF6] dark:bg-[#17233E] group">
                      <button
                        type="button"
                        onClick={() => setLightboxPhoto(photo)}
                        className="block w-full text-left focus:outline-none"
                        aria-label={`Perbesar Foto ${idx + 1}`}
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.caption || `Foto ${idx + 1}`}
                          className="w-full h-48 object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0F172A]/70 text-white text-[11px] font-medium backdrop-blur-sm opacity-90 group-hover:opacity-100">
                          <ZoomIn className="w-3.5 h-3.5" />
                          Perbesar
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                        className="absolute top-2.5 right-2.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0F172A]/80 text-white hover:bg-[#B91C1C] transition-colors"
                        aria-label={`Hapus Foto ${idx + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                        <span className="font-semibold text-[#0F172A] dark:text-white tabular-nums">
                          Foto {idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          {photos.length > 1 && (
                            <>
                              <button
                                type="button"
                                onClick={() => movePhoto(idx, -1)}
                                disabled={idx === 0}
                                className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-md border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0F172A] text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] disabled:opacity-35"
                                title="Geser ke kiri / sebelumnya"
                                aria-label={`Geser Foto ${idx + 1} ke sebelumnya`}
                              >
                                <ArrowLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => movePhoto(idx, 1)}
                                disabled={idx === photos.length - 1}
                                className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-md border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0F172A] text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] disabled:opacity-35"
                                title="Geser ke kanan / berikutnya"
                                aria-label={`Geser Foto ${idx + 1} ke berikutnya`}
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <span className="tabular-nums ml-1">
                            {new Date(photo.takenAt).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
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
                          className={`flex-1 min-h-[38px] rounded-lg border bg-white dark:bg-[#0F172A] px-3 text-xs text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF] ${
                            photo.caption.trim()
                              ? 'border-[#DDE4F0] dark:border-[#263859]'
                              : 'border-[#FDBA74]/80 dark:border-[#9A3412]'
                          }`}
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
        <div key="step-4" className="space-y-4 anim-row-enter">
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
              <label className="flex items-start gap-3 cursor-pointer select-none pb-3 border-b border-[#DDE4F0] dark:border-[#1E2B45]">
                <input
                  type="checkbox"
                  checked={gunakanTtdKepsek}
                  onChange={(e) => setGunakanTtdKepsek(e.target.checked)}
                  className="mt-0.5 h-5 w-5 accent-[#1E40AF] shrink-0"
                />
                <span className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-white leading-snug">
                  Gunakan Tanda Tangan Kepala Sekolah / Satuan
                  <span className="block text-[11px] font-normal text-[#64748B] dark:text-[#8A9BB8] mt-0.5">
                    Matikan jika laporan hanya ditandatangani oleh Petugas Kunjungan.
                  </span>
                </span>
              </label>

              {!gunakanTtdKepsek ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#2B3F63] bg-white/60 dark:bg-[#0F172A]/60 px-3.5 py-3 text-xs text-[#4E5D78] dark:text-[#94A3B8] leading-relaxed">
                  Kolom tanda tangan pihak sekolah tidak ditampilkan pada laporan PDF maupun pratinjau. Laporan akan disahkan langsung oleh <strong>Petugas Kunjungan</strong>.
                </div>
              ) : (() => {
                const activeRole = kepalaSekolahJabatan.trim() || defaultSchoolSignerRole;
                const isCustomized =
                  Boolean(selectedSchool) &&
                  (kepalaSekolahNama.trim() !== (selectedSchool?.kepalaSekolah || '').trim() ||
                    kepalaSekolahNip.trim() !== (selectedSchool?.nipKepalaSekolah || '').trim() ||
                    activeRole !== defaultSchoolSignerRole);

                const handleResetSchoolSigner = () => {
                  if (!selectedSchool) return;
                  setKepalaSekolahJabatan(defaultSchoolSignerRole);
                  setKepalaSekolahNama(selectedSchool.kepalaSekolah || '');
                  setKepalaSekolahNip(selectedSchool.nipKepalaSekolah || '');
                  onNotify('info', 'Data penandatangan dikembalikan ke data master satuan.');
                };

                return (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                            {activeRole}
                          </span>
                          {isCustomized && (
                            <span className="text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C]">
                              • Disesuaikan
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#EEF2F9] truncate">
                          {kepalaSekolahNama.trim() || 'Nama penandatangan belum diisi'}
                        </p>
                        <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] font-mono tabular-nums">
                          NIP. {kepalaSekolahNip.trim() || '-'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isCustomized && (
                          <button
                            type="button"
                            onClick={handleResetSchoolSigner}
                            className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-xs font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Reset</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingSchoolSigner((v) => !v)}
                          className={`min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                            editingSchoolSigner
                              ? 'border-[#1E40AF] dark:border-[#60A5FA] bg-[#1E40AF] dark:bg-[#2563EB] text-white'
                              : 'border-[#1E40AF]/30 dark:border-[#60A5FA]/35 bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363]'
                          }`}
                        >
                          {editingSchoolSigner ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Selesai Edit</span>
                            </>
                          ) : (
                            <>
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8]">
                      Gunakan tombol <strong>Edit</strong> jika Kepala Satuan tidak ada di tempat / diwakilkan (tidak mengubah data master satuan).
                    </p>

                    {editingSchoolSigner && (
                      <div className="rounded-xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#243554] p-3.5 space-y-3 anim-row-enter">
                        <div className="space-y-2">
                          <label className={labelCls}>Jabatan Penandatangan</label>
                          <input
                            type="text"
                            value={kepalaSekolahJabatan}
                            onChange={(e) => setKepalaSekolahJabatan(e.target.value)}
                            placeholder="Kepala Satuan Pendidikan / Plt. / Wakil / Guru"
                            className={inputCls}
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {SCHOOL_SIGNER_PRESETS.map((preset) => {
                              const selected = activeRole.toLowerCase() === preset.toLowerCase();
                              return (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => setKepalaSekolahJabatan(preset)}
                                  className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                                    selected
                                      ? 'bg-[#1E40AF] dark:bg-[#2563EB] text-white border-[#1E40AF] dark:border-[#2563EB]'
                                      : 'bg-[#F4F6FB] dark:bg-[#0B1222] text-[#4E5D78] dark:text-[#94A3B8] border-[#DDE4F0] dark:border-[#243554] hover:border-[#1E40AF]/50'
                                  }`}
                                >
                                  {preset}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className={labelCls}>Nama Lengkap Penandatangan</label>
                            <input
                              type="text"
                              value={kepalaSekolahNama}
                              onChange={(e) => setKepalaSekolahNama(e.target.value)}
                              placeholder="Nama lengkap & gelar"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>NIP (Opsional)</label>
                            <input
                              type="text"
                              value={kepalaSekolahNip}
                              onChange={(e) => setKepalaSekolahNip(e.target.value)}
                              placeholder="Isi '-' atau kosongkan jika non-ASN"
                              className={`${inputCls} font-mono tabular-nums`}
                            />
                          </div>
                        </div>

                        {selectedSchool && isCustomized && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={handleResetSchoolSigner}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:underline"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Kembalikan ke Data Sekolah</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <SignaturePad
                      label={`Tanda Tangan ${activeRole}`}
                      sublabel={kepalaSekolahNama || selectedSchool?.nama}
                      value={tandaTanganKepsek}
                      onChange={setTandaTanganKepsek}
                    />
                  </>
                );
              })()}
            </div>

            <div className="rounded-xl bg-[#F4F6FB] dark:bg-[#0B1222] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 space-y-3.5">
              {settings.tandaTanganPetugasDefault &&
                tandaTanganPetugas !== settings.tandaTanganPetugasDefault && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setTandaTanganPetugas(settings.tandaTanganPetugasDefault);
                        setTandaTanganPetugasScale(settings.tandaTanganPetugasScale ?? 100);
                        onNotify('info', 'Tanda tangan default petugas diterapkan.');
                      }}
                      className="min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#1E40AF]/30 dark:border-[#60A5FA]/35 bg-[#EEF3FF] dark:bg-[#162445] text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Gunakan TTD Default</span>
                    </button>
                  </div>
                )}
              <SignaturePad
                label="Tanda Tangan Petugas Kunjungan"
                sublabel={namaPetugas || jabatanPetugas}
                value={tandaTanganPetugas}
                onChange={(sig) => {
                  setTandaTanganPetugas(sig);
                  setTandaTanganPetugasScale(
                    sig && sig === settings.tandaTanganPetugasDefault
                      ? (settings.tandaTanganPetugasScale ?? 100)
                      : 100
                  );
                }}
              />
            </div>
          </section>

          <section className={`${cardCls} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Checklist Kelengkapan & Terbit PDF
                </h2>
                <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
                  Ketuk salah satu item untuk melengkapi langsung pada langkah terkait.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] tabular-nums">
                {completionChecklist.filter((c) => c.done).length} / {completionChecklist.length} Siap
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {completionChecklist.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => goToStep(item.step)}
                  className={`text-left rounded-xl border p-3 transition-all active:scale-[0.98] flex items-start gap-2.5 ${
                    item.done
                      ? 'border-[#1E40AF]/25 dark:border-[#60A5FA]/30 bg-[#EEF3FF]/50 dark:bg-[#162445]/50'
                      : 'border-[#FDBA74]/60 dark:border-[#9A3412]/70 bg-[#FFF7ED]/60 dark:bg-[#2E1A0D]/50 hover:border-[#EA580C]'
                  }`}
                >
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F172A] dark:text-white truncate">
                      {item.label}
                    </p>
                    <p className="text-[11px] text-[#4E5D78] dark:text-[#94A3B8] truncate">
                      {item.detail}
                    </p>
                  </div>
                </button>
              ))}
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1 border-t border-[#E9EEF7] dark:border-[#1E2B45]">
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (!selectedSchool) {
                    goToStep(1);
                    return;
                  }
                  setShowLivePreview(true);
                }}
                disabled={pdfBusy !== null}
                className="min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-[#0F172A] dark:text-[#EEF2F9] text-sm font-semibold hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] active:scale-[0.98] transition-all"
              >
                <Eye className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                <span>Preview Laporan</span>
              </button>
              <button
                type="button"
                onClick={() => handleGeneratePDFNow('download')}
                disabled={pdfBusy !== null || saving}
                className="min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] active:scale-[0.98] disabled:opacity-60 transition-all"
              >
                {pdfBusy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                <span>Simpan & Unduh PDF</span>
              </button>
              <button
                type="button"
                onClick={() => handleGeneratePDFNow('share')}
                disabled={pdfBusy !== null || saving}
                className="min-h-[48px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E40AF]/35 dark:border-[#60A5FA]/35 bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-sm font-semibold hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] active:scale-[0.98] disabled:opacity-60 transition-all"
              >
                {pdfBusy === 'share' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span>Simpan & Bagikan</span>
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
              onClick={() => goToStep(step - 1)}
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
            onClick={() => goToStep(step + 1)}
            className="min-h-[44px] px-5 inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] active:scale-[0.98] transition-all"
          >
            <span>Lanjutkan</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleSave('selesai')}
            disabled={saving || pdfBusy !== null}
            className="min-h-[44px] px-5 inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] dark:bg-white text-white dark:text-[#080D1B] text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Simpan Selesai</span>
          </button>
        )}
      </div>

      {/* Lightbox modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#050811]/90 backdrop-blur-sm flex items-center justify-center p-4 anim-backdrop-in"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl bg-[#0F172A] border border-white/10 overflow-hidden shadow-2xl anim-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              className="absolute top-3 right-3 z-10 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-black/60 text-white hover:bg-[#B91C1C] transition-colors"
              aria-label="Tutup tampilan foto"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxPhoto.dataUrl}
              alt={lightboxPhoto.caption || 'Foto dokumentasi'}
              className="w-full max-h-[75vh] object-contain bg-black"
            />
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#CBD5E1] border-t border-white/10">
              <span className="font-medium text-white">
                {lightboxPhoto.caption?.trim() || 'Tanpa keterangan'}
              </span>
              <span className="tabular-nums text-[#94A3B8]">
                {new Date(lightboxPhoto.takenAt).toLocaleString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Live Report Preview Modal */}
      {showLivePreview && previewRecord && (
        <ReportPreviewModal
          settings={settings}
          visitOverride={previewRecord}
          onClose={() => setShowLivePreview(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
