import React, { useEffect, useRef, useState } from 'react';
import {
  Save,
  Download,
  Upload,
  HardDrive,
  Wifi,
  WifiOff,
  ImagePlus,
  Trash2,
  Eye,
  FileDown,
  Loader2,
  Smartphone,
} from 'lucide-react';
import type { InspectorSettings } from '../types';
import { DEFAULT_PDF_FORMAT, estimateStorageUsage } from '../lib/db';
import { exportFullBackup, importFullBackup } from '../lib/backup';
import { useOnlineStatus, usePWAInstall } from '../lib/pwa';
import { createSampleVisitForPreview, generateVisitPDF, triggerBlobDownload } from '../lib/pdf';
import { SignaturePad } from '../components/SignaturePad';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { ThemeToggle } from '../components/ThemeToggle';
import { CloudSyncCard } from '../components/CloudSyncCard';
import { ReportPreviewModal } from '../components/ReportPreviewModal';
import { InstallGuideModal } from '../components/InstallGuideModal';

interface SettingsViewProps {
  settings: InspectorSettings;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSaveSettings: (next: InspectorSettings) => Promise<void>;
  onAfterRestore: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const ACCENT_PRESETS = [
  { label: 'Biru Royal', hex: '#1E40AF' },
  { label: 'Oranye', hex: '#EA580C' },
  { label: 'Navy', hex: '#1E3A5F' },
  { label: 'Hitam Dinas', hex: '#1F2937' },
  { label: 'Emerald', hex: '#0F5C4D' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  theme,
  onToggleTheme,
  onSaveSettings,
  onAfterRestore,
  onNotify,
}) => {
  const [form, setForm] = useState<InspectorSettings>({
    ...settings,
    pdfFormat: { ...DEFAULT_PDF_FORMAT, ...(settings.pdfFormat || {}) },
  });
  const [saving, setSaving] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{ usageMB: number; quotaMB: number } | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const isOnline = useOnlineStatus();
  const { isInstallable, platform, install } = usePWAInstall();

  useEffect(() => {
    setForm({
      ...settings,
      pdfFormat: { ...DEFAULT_PDF_FORMAT, ...(settings.pdfFormat || {}) },
    });
  }, [settings]);

  useEffect(() => {
    estimateStorageUsage().then(setStorageInfo);
  }, []);

  const updatePdf = <K extends keyof InspectorSettings['pdfFormat']>(
    key: K,
    value: InspectorSettings['pdfFormat'][K]
  ) => {
    setForm((prev) => ({
      ...prev,
      pdfFormat: { ...DEFAULT_PDF_FORMAT, ...prev.pdfFormat, [key]: value },
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onNotify('error', 'Logo harus berupa file gambar PNG atau JPG.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 420;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          updatePdf('logoDataUrl', canvas.toDataURL('image/png'));
          onNotify('success', 'Logo perangkat daerah berhasil dimuat.');
        }
      };
      img.onerror = () => onNotify('error', 'Gagal membaca gambar logo.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePreviewPDF = () => {
    setShowPreview(true);
  };

  const handleDownloadSample = async () => {
    setPreviewBusy(true);
    try {
      const sample = createSampleVisitForPreview(form);
      const { blob, filename } = await generateVisitPDF(sample, form);
      triggerBlobDownload(blob, `Contoh_${filename}`);
      onNotify('success', 'Contoh laporan PDF berhasil diunduh.');
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(form);
      onNotify('success', 'Pengaturan profil & format laporan dinas berhasil disimpan.');
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await importFullBackup(file);
      await onAfterRestore();
      onNotify('success', `Backup dipulihkan: ${res.schools} satuan & ${res.visits} kunjungan.`);
    } catch (err) {
      onNotify('error', (err as Error).message);
    }
  };

  const cardCls =
    'rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-5 sm:p-6';
  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-[#D6DFEE] dark:border-[#243554] bg-white dark:bg-[#080D1B] px-3.5 text-sm text-[#0F172A] dark:text-[#EEF2F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1E40AF] dark:focus:border-[#60A5FA] focus:ring-2 focus:ring-[#1E40AF]/15 disabled:opacity-50';
  const labelCls = 'block text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8] mb-1.5';

  const fmt = form.pdfFormat;

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white">
          Pengaturan & Format Dinas
        </h1>
        <p className="text-sm text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
          Sesuaikan tampilan, kop surat, nomor surat, logo perangkat daerah, serta cadangan offline.
        </p>
      </div>

      {/* Appearance, Offline & Install card */}
      <section className={`${cardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
            {isOnline ? (
              <Wifi className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
            ) : (
              <WifiOff className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C]" />
            )}
            <span>{isOnline ? 'Terhubung ke jaringan' : 'Mode Offline Aktif'}</span>
          </p>
          <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] flex items-center gap-1.5 tabular-nums">
            <HardDrive className="w-3.5 h-3.5" />
            {storageInfo
              ? `Penyimpanan lokal: ${storageInfo.usageMB} MB dari ~${storageInfo.quotaMB} MB`
              : 'Seluruh data tersimpan aman di penyimpanan lokal (IndexedDB).'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} showLabel />
          <button
            type="button"
            onClick={() => setShowInstallGuide(true)}
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#D1DDF7] dark:border-[#243761] bg-[#EEF3FF] dark:bg-[#162445] text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] transition-colors whitespace-nowrap"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Panduan Instal</span>
          </button>
          <PWAInstallButton variant="card" onNotify={onNotify} />
        </div>
      </section>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Kop Surat & Logo Perangkat Daerah */}
        <section className={`${cardCls} space-y-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Kop Surat & Logo Perangkat Daerah
              </h2>
              <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
                Urutan kop: Alamat → No. Telepon → Laman & Email (1 baris) dengan 1 garis tegas.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePreviewPDF}
                className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-xs font-semibold hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Laporan</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSample}
                disabled={previewBusy}
                className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-[#0F172A] dark:text-[#EEF2F9] text-xs font-medium hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Contoh</span>
              </button>
            </div>
          </div>

          {/* Logo Upload Box */}
          <div className="rounded-xl bg-[#F4F6FB] dark:bg-[#0B1222] border border-[#DDE4F0] dark:border-[#1E2B45] p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-20 h-20 rounded-xl border border-dashed border-[#B6C4DC] dark:border-[#334A73] bg-white flex items-center justify-center overflow-hidden shrink-0">
              {fmt.logoDataUrl ? (
                <img
                  src={fmt.logoDataUrl}
                  alt="Logo Perangkat Daerah"
                  className="max-w-full max-h-full object-contain p-1"
                />
              ) : (
                <span className="text-[11px] text-[#94A3B8] text-center px-1">Belum ada logo</span>
              )}
            </div>
            <div className="flex-1 space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] dark:bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#173082] whitespace-nowrap"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>{fmt.logoDataUrl ? 'Ganti Logo' : 'Unggah Logo Daerah'}</span>
                </button>
                {fmt.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => updatePdf('logoDataUrl', undefined)}
                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#DDE4F0] dark:border-[#2B3F63] bg-white dark:bg-[#131D35] text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FDF2F2] dark:hover:bg-[#2A1414]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                <label className="whitespace-nowrap">Lebar Logo di PDF:</label>
                <input
                  type="range"
                  min={14}
                  max={30}
                  value={fmt.logoWidthMm}
                  onChange={(e) => updatePdf('logoWidthMm', Number(e.target.value))}
                  className="flex-1 accent-[#1E40AF]"
                />
                <span className="font-mono tabular-nums text-[#0F172A] dark:text-white font-semibold w-11 text-right">
                  {fmt.logoWidthMm} mm
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>Baris 1 Kop (Instansi Induk)</label>
              <input
                type="text"
                value={form.instansiInduk}
                onChange={(e) => setForm({ ...form, instansiInduk: e.target.value })}
                placeholder="PEMERINTAH KABUPATEN ..."
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Baris 2 Kop (Nama Perangkat Daerah)</label>
              <input
                type="text"
                value={form.namaInstansi}
                onChange={(e) => setForm({ ...form, namaInstansi: e.target.value })}
                placeholder="DINAS PENDIDIKAN"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Baris 3 Kop (Bidang / Unit Kerja — Opsional)</label>
            <input
              type="text"
              value={fmt.subJudulInstansi}
              onChange={(e) => updatePdf('subJudulInstansi', e.target.value)}
              placeholder="BIDANG PEMBINAAN PAUD DAN PENDIDIKAN NONFORMAL"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Alamat Kantor</label>
            <input
              type="text"
              value={form.alamatInstansi}
              onChange={(e) => setForm({ ...form, alamatInstansi: e.target.value })}
              placeholder="Jl. Contoh Pendidikan No. 1, Kompleks Perkantoran"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>No. Telepon (Baris di bawah alamat)</label>
            <input
              type="text"
              value={form.telpInstansi ?? ''}
              onChange={(e) => setForm({ ...form, telpInstansi: e.target.value })}
              placeholder="(021) 1234567"
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>Laman / Website (1 baris dengan Email)</label>
              <input
                type="text"
                value={form.lamanInstansi ?? ''}
                onChange={(e) => setForm({ ...form, lamanInstansi: e.target.value })}
                placeholder="https://disdik.daerah.go.id"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Email (1 baris dengan Laman)</label>
              <input
                type="email"
                value={form.emailInstansi ?? ''}
                onChange={(e) => setForm({ ...form, emailInstansi: e.target.value })}
                placeholder="disdik@daerah.go.id"
                className={inputCls}
              />
            </div>
          </div>

          {/* Live visual miniature Kop Preview */}
          <div className="rounded-xl bg-white border border-[#DDE4F0] p-4 text-[#0F172A]">
            <p className="text-[10px] font-medium text-[#64748B] mb-2">
              Contoh Susunan Kop Surat (1 garis tegas):
            </p>
            <div className={`flex items-center gap-3 ${fmt.perataanKop === 'center' ? 'justify-center' : 'justify-start'}`}>
              {fmt.logoDataUrl && (
                <img
                  src={fmt.logoDataUrl}
                  alt="Preview logo"
                  className="w-10 h-10 object-contain shrink-0"
                />
              )}
              <div className={`leading-tight ${fmt.perataanKop === 'center' ? 'text-center' : 'text-left'}`}>
                <p className="text-[10px] font-bold uppercase tracking-wide">{form.instansiInduk || 'PEMERINTAH DAERAH'}</p>
                <p className="text-xs font-bold uppercase" style={{ color: fmt.warnaAksen }}>
                  {form.namaInstansi || 'DINAS PENDIDIKAN'}
                </p>
                {fmt.subJudulInstansi && (
                  <p className="text-[9px] font-bold uppercase text-[#0F172A]">{fmt.subJudulInstansi}</p>
                )}
                <p className="text-[9px] text-[#475569] mt-0.5">{form.alamatInstansi || '-'}</p>
                {form.telpInstansi && (
                  <p className="text-[9px] text-[#475569]">Telp. {form.telpInstansi}</p>
                )}
                {(form.lamanInstansi || form.emailInstansi) && (
                  <p className="text-[9px] text-[#475569]">
                    {[
                      form.lamanInstansi ? `Laman: ${form.lamanInstansi}` : '',
                      form.emailInstansi ? `Email: ${form.emailInstansi}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-2.5 h-[3px] w-full" style={{ backgroundColor: fmt.warnaAksen }} />
          </div>
        </section>

        {/* Format & Tata Letak Laporan PDF Dinas */}
        <section className={`${cardCls} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Format &amp; Tata Letak Laporan PDF Dinas
              </h2>
              <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
                Coba lihat hasil tata letak lengkap menggunakan data contoh sebelum mencetak laporan.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePreviewPDF}
              className="anim-btn-sheen min-h-[40px] px-4 inline-flex items-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#173082] whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              <span>Preview dengan Data Contoh</span>
            </button>
          </div>

          <div>
            <label className={labelCls}>Judul Dokumen Laporan</label>
            <input
              type="text"
              value={fmt.judulLaporan}
              onChange={(e) => updatePdf('judulLaporan', e.target.value)}
              placeholder="LAPORAN DOKUMENTASI KUNJUNGAN LAPANGAN"
              className={inputCls}
            />
          </div>

          {/* Toggle Nomor Surat */}
          <div className="rounded-xl bg-[#F4F6FB] dark:bg-[#0B1222] border border-[#DDE4F0] dark:border-[#1E2B45] p-3.5 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fmt.tampilkanNomorSurat !== false}
                onChange={(e) => updatePdf('tampilkanNomorSurat', e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-[#1E40AF]"
              />
              <span className="text-sm font-semibold text-[#0F172A] dark:text-white">
                Gunakan & tampilkan Nomor Surat pada laporan
                <span className="block text-xs font-normal text-[#4E5D78] dark:text-[#94A3B8]">
                  Matikan jika laporan dinas Anda tidak mencantumkan nomor surat.
                </span>
              </span>
            </label>
            {fmt.tampilkanNomorSurat !== false && (
              <div>
                <label className={labelCls}>Prefix Nomor Surat</label>
                <input
                  type="text"
                  value={fmt.prefixNomorSurat}
                  onChange={(e) => updatePdf('prefixNomorSurat', e.target.value)}
                  placeholder="DKL / 421.1"
                  className={`${inputCls} font-mono`}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className={labelCls}>Ukuran Kertas</label>
              <select
                value={fmt.ukuranKertas}
                onChange={(e) => updatePdf('ukuranKertas', e.target.value as 'a4' | 'f4')}
                className={inputCls}
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="f4">F4 / Folio (215 × 330 mm)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Perataan Kop Surat</label>
              <select
                value={fmt.perataanKop}
                onChange={(e) => updatePdf('perataanKop', e.target.value as 'center' | 'left')}
                className={inputCls}
              >
                <option value="center">Rata Tengah</option>
                <option value="left">Rata Kiri (sebelah logo)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Susunan Lampiran Foto</label>
              <select
                value={fmt.kolomFoto}
                onChange={(e) => updatePdf('kolomFoto', Number(e.target.value) === 3 ? 3 : 2)}
                className={inputCls}
              >
                <option value={2}>2 × 2 Grid — 4 Foto / Halaman (Besar)</option>
                <option value={3}>3 Kolom — Ringkas</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Warna Garis Kop & Header Tabel</label>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_PRESETS.map((p) => {
                const active = fmt.warnaAksen.toLowerCase() === p.hex.toLowerCase();
                return (
                  <button
                    key={p.hex}
                    type="button"
                    onClick={() => updatePdf('warnaAksen', p.hex)}
                    className={`min-h-[38px] px-3 inline-flex items-center gap-2 rounded-lg border text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#1E40AF] dark:border-[#60A5FA] bg-[#EEF3FF] dark:bg-[#162445] text-[#0F172A] dark:text-white'
                        : 'border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#4E5D78] dark:text-[#94A3B8]'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: p.hex }} />
                    <span>{p.label}</span>
                  </button>
                );
              })}
              <input
                type="color"
                value={fmt.warnaAksen}
                onChange={(e) => updatePdf('warnaAksen', e.target.value)}
                className="h-[38px] w-12 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] cursor-pointer p-1"
                title="Pilih warna kustom"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Label Atas TTD Kiri</label>
              <input
                type="text"
                value={fmt.labelTtdKiriAtas}
                onChange={(e) => updatePdf('labelTtdKiriAtas', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jabatan TTD Kiri</label>
              <input
                type="text"
                value={fmt.labelTtdKiriJabatan}
                onChange={(e) => updatePdf('labelTtdKiriJabatan', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Label Atas TTD Kanan</label>
              <input
                type="text"
                value={fmt.labelTtdKananAtas}
                onChange={(e) => updatePdf('labelTtdKananAtas', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-[#4E5D78] dark:text-[#94A3B8]">
              Bagian yang Ditampilkan di Laporan
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs text-[#0F172A] dark:text-[#EEF2F9]">
              {(
                [
                  ['tampilkanGPS', 'Verifikasi GPS'],
                  ['tampilkanEvaluasi', 'Tabel Evaluasi'],
                  ['tampilkanTindakLanjut', 'Tindak Lanjut'],
                  ['tampilkanFoto', 'Lampiran Foto'],
                  ['tampilkanTtdKepsek', 'TTD Kepala Sekolah'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#243554] px-3 py-2.5 cursor-pointer bg-[#F7F9FC] dark:bg-[#0B1222]"
                >
                  <input
                    type="checkbox"
                    checked={key === 'tampilkanTtdKepsek' ? fmt[key] !== false : Boolean(fmt[key])}
                    onChange={(e) => updatePdf(key, e.target.checked)}
                    className="h-4 w-4 accent-[#1E40AF]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls}>Catatan Kaki (Footer PDF)</label>
            <input
              type="text"
              value={fmt.catatanKaki}
              onChange={(e) => updatePdf('catatanKaki', e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2.5 cursor-pointer select-none text-sm text-[#0F172A] dark:text-[#EEF2F9]">
              <input
                type="checkbox"
                checked={fmt.tampilkanTembusan}
                onChange={(e) => updatePdf('tampilkanTembusan', e.target.checked)}
                className="h-4 w-4 accent-[#1E40AF]"
              />
              <span>Tampilkan daftar Tembusan di bawah tanda tangan</span>
            </label>
            {fmt.tampilkanTembusan && (
              <textarea
                rows={3}
                value={fmt.isiTembusan}
                onChange={(e) => updatePdf('isiTembusan', e.target.value)}
                className="w-full rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#0B1222] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#EEF2F9] focus:outline-none focus:border-[#1E40AF]"
              />
            )}
          </div>
        </section>

        {/* Inspector default profile */}
        <section className={`${cardCls} space-y-4`}>
          <div>
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Profil Petugas Kunjungan
            </h2>
            <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
              Otomatis mengisi nama, NIP, jabatan, dan tanda tangan pada kunjungan baru.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>Nama Lengkap</label>
              <input
                type="text"
                value={form.namaPetugas}
                onChange={(e) => setForm({ ...form, namaPetugas: e.target.value })}
                placeholder="Nama lengkap & gelar"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>NIP</label>
              <input
                type="text"
                value={form.nipPetugas}
                onChange={(e) => setForm({ ...form, nipPetugas: e.target.value })}
                placeholder="Opsional"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>Jabatan</label>
              <input
                type="text"
                value={form.jabatanPetugas}
                onChange={(e) => setForm({ ...form, jabatanPetugas: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Radius Verifikasi GPS (meter)</label>
              <input
                type="number"
                min={50}
                max={2000}
                value={form.radiusVerifikasiMeter}
                onChange={(e) =>
                  setForm({
                    ...form,
                    radiusVerifikasiMeter: Math.max(50, Number(e.target.value) || 250),
                  })
                }
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#E9EEF7] dark:border-[#1E2B45] space-y-3.5">
            <div>
              <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                Dasar Kegiatan / Kunjungan Default (Opsional)
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#8A9BB8] mt-0.5">
                Otomatis terisi sebagai poin pertama (Bagian A) saat membuat laporan kunjungan baru.
              </p>
            </div>
            <div>
              <label className={labelCls}>Sub Kegiatan Default</label>
              <input
                type="text"
                value={form.defaultSubKegiatan ?? ''}
                onChange={(e) => setForm({ ...form, defaultSubKegiatan: e.target.value })}
                placeholder="Pembinaan Kelembagaan dan Manajemen PAUD & Nonformal"
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className={labelCls}>Nomor Surat Tugas Default</label>
                <input
                  type="text"
                  value={form.defaultNomorSuratTugas ?? ''}
                  onChange={(e) => setForm({ ...form, defaultNomorSuratTugas: e.target.value })}
                  placeholder="094/125/BID.PAUD-PNF/2026"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Tanggal Surat Default</label>
                <input
                  type="date"
                  value={form.defaultTanggalSuratTugas ?? ''}
                  onChange={(e) => setForm({ ...form, defaultTanggalSuratTugas: e.target.value })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            </div>
          </div>

          <label className="flex items-start gap-3 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.watermarkFoto}
              onChange={(e) => setForm({ ...form, watermarkFoto: e.target.checked })}
              className="mt-0.5 h-5 w-5 accent-[#1E40AF]"
            />
            <span className="text-sm text-[#0F172A] dark:text-[#EEF2F9]">
              Sematkan watermark waktu, nama satuan & titik GPS pada foto
              <span className="block text-xs text-[#4E5D78] dark:text-[#94A3B8]">
                Membantu keaslian bukti dokumentasi saat dicetak ke laporan PDF.
              </span>
            </span>
          </label>

          <div className="pt-2 border-t border-[#E9EEF7] dark:border-[#1E2B45]">
            <SignaturePad
              label="Tanda Tangan Default Petugas"
              sublabel="Goreskan langsung atau unggah file JPG/PNG — otomatis digunakan saat membuat laporan baru"
              value={form.tandaTanganPetugasDefault}
              onChange={(sig) =>
                setForm({
                  ...form,
                  tandaTanganPetugasDefault: sig,
                  tandaTanganPetugasScale: sig ? (form.tandaTanganPetugasScale ?? 100) : 100,
                })
              }
              allowUpload
              onUploadSuccess={(msg) => onNotify('success', msg)}
              onUploadError={(msg) => onNotify('error', msg)}
              scalePct={form.tandaTanganPetugasScale ?? 100}
              onScaleChange={(pct) => setForm({ ...form, tandaTanganPetugasScale: pct })}
              previewName={form.namaPetugas}
              previewNip={form.nipPetugas}
              previewRole={form.jabatanPetugas}
            />
          </div>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto min-h-[48px] px-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] disabled:opacity-60 transition-colors shadow-sm"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Semua Pengaturan'}</span>
        </button>
      </form>

      {/* Cloud Sync (Database & Drive via Apps Script) */}
      <CloudSyncCard
        cardCls={cardCls}
        inputCls={inputCls}
        labelCls={labelCls}
        onAfterSync={onAfterRestore}
        onNotify={onNotify}
      />

      {/* Backup & restore */}
      <section className={`${cardCls} space-y-3.5`}>
        <div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
            Cadangkan & Pulihkan Data
          </h2>
          <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
            Ekspor seluruh data satuan PAUD &amp; Nonformal, riwayat kunjungan, foto, logo dinas, dan tanda tangan ke satu file JSON.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={async () => {
              await exportFullBackup();
              onNotify('success', 'File cadangan data DokuLap berhasil diunduh.');
            }}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-sm font-semibold text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847]"
          >
            <Download className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
            <span>Unduh Cadangan (JSON)</span>
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestore}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-sm font-semibold text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847]"
          >
            <Upload className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
            <span>Pulihkan Cadangan</span>
          </button>
        </div>
      </section>

      {/* Live Report Preview Modal (Paper + Real PDF) */}
      {showPreview && (
        <ReportPreviewModal
          settings={form}
          onClose={() => setShowPreview(false)}
          onNotify={onNotify}
        />
      )}

      {/* Multi-device Install Guide Modal */}
      {showInstallGuide && (
        <InstallGuideModal
          initialPlatform={platform}
          isInstallable={isInstallable}
          onInstallNow={install}
          onClose={() => setShowInstallGuide(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
