import React, { useState } from 'react';
import {
  Cloud,
  RefreshCw,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  FolderOpen,
} from 'lucide-react';
import {
  formatSyncTime,
  loadCloudConfig,
  saveCloudConfig,
  syncSchoolsWithSheets,
  testCloudConnection,
  type CloudSyncConfig,
} from '../lib/cloudSync';

interface CloudSyncCardProps {
  cardCls: string;
  inputCls: string;
  labelCls: string;
  onAfterSync: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const CloudSyncCard: React.FC<CloudSyncCardProps> = ({
  cardCls,
  inputCls,
  labelCls,
  onAfterSync,
  onNotify,
}) => {
  const [config, setConfig] = useState<CloudSyncConfig>(() => loadCloudConfig());
  const [showCode, setShowCode] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connInfo, setConnInfo] = useState<string | null>(null);

  const updateField = <K extends keyof CloudSyncConfig>(key: K, value: CloudSyncConfig[K]) => {
    const next = { ...config, [key]: value };
    setConfig(next);
    saveCloudConfig(next);
  };

  const handleTest = async () => {
    setTesting(true);
    setConnInfo(null);
    try {
      const info = await testCloudConnection(config);
      const updated = loadCloudConfig();
      setConfig(updated);
      const msg = `Terhubung ke "${info.spreadsheetName}" (${info.totalSchools} satuan) & folder "${info.driveFolderName}".`;
      setConnInfo(msg);
      onNotify('success', msg);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  };

  const handleSync = async (forceFullPull = false) => {
    setSyncing(true);
    try {
      saveCloudConfig(config);
      const res = await syncSchoolsWithSheets(config, { forceFullPull });
      setConfig(loadCloudConfig());
      await onAfterSync();
      onNotify(
        'success',
        forceFullPull
          ? `Tarik ulang selesai: ${res.pulled} satuan diperbarui dari Database.`
          : `Sinkronisasi selesai: ${res.pulled} ditarik, ${res.pushed} dikirim, ${res.deleted} dihapus.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const hasNonExecUrl =
    config.webAppUrl.trim().length > 0 && !/\/exec(\?.*)?$/i.test(config.webAppUrl.trim());

  return (
    <section className={`${cardCls} space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
            <span>Sinkronisasi Cloud (Database &amp; Drive)</span>
          </h2>
          <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-1 leading-relaxed">
            Akses master data satuan pendidikan lintas perangkat <strong>tanpa login akun Google</strong>, dan arsipkan laporan PDF beserta foto bukti langsung ke Google Drive.
          </p>
        </div>
        {config.driveFolderUrl && (
          <a
            href={config.driveFolderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#243554] text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#EEF3FF] dark:hover:bg-[#162445] whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Drive</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="sm:col-span-2">
          <label className={labelCls}>URL Web App Apps Script</label>
          <input
            type="url"
            value={config.webAppUrl}
            onChange={(e) => updateField('webAppUrl', e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className={`${inputCls} font-mono text-xs`}
          />
          {hasNonExecUrl && (
            <p className="text-[11px] text-[#EA580C] dark:text-[#FB923C] mt-1 font-medium">
              Pastikan menggunakan URL deployment yang berakhiran <code className="font-mono">/exec</code> (bukan <code className="font-mono">/dev</code>).
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className={labelCls}>Kode Akses / PIN Tim</label>
          <div className="relative">
            <input
              type={showCode ? 'text' : 'password'}
              value={config.accessCode}
              onChange={(e) => updateField('accessCode', e.target.value)}
              placeholder="Sesuai ACCESS_CODE pada Properti skrip Apps Script"
              className={`${inputCls} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#4E5D78] dark:text-[#94A3B8] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847]"
              aria-label={showCode ? 'Sembunyikan kode akses' : 'Tampilkan kode akses'}
            >
              {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] mt-1">
            Kode ini disimpan lokal di perangkat (tidak ikut diekspor dalam file cadangan JSON).
          </p>
        </div>
      </div>

      <div className="space-y-2.5 pt-1">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={config.autoSyncSchools}
            onChange={(e) => updateField('autoSyncSchools', e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded accent-[#1E40AF]"
          />
          <span className="text-xs text-[#0F172A] dark:text-[#EEF2F9] leading-relaxed">
            <strong>Sinkronisasi otomatis master satuan</strong> saat aplikasi dibuka atau kembali online.
          </span>
        </label>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={config.autoArchiveOnFinish}
            onChange={(e) => updateField('autoArchiveOnFinish', e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded accent-[#EA580C]"
          />
          <span className="text-xs text-[#0F172A] dark:text-[#EEF2F9] leading-relaxed">
            <strong>Otomatis arsipkan PDF &amp; foto ke Google Drive</strong> saat laporan kunjungan disimpan sebagai selesai (ketika online).
          </span>
        </label>
      </div>

      {connInfo && (
        <div className="rounded-xl bg-[#EEF3FF] dark:bg-[#162445] border border-[#1E40AF]/20 dark:border-[#60A5FA]/25 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#1E40AF] dark:text-[#93C5FD]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{connInfo}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || syncing}
            className="min-h-[42px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-xs font-semibold text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] disabled:opacity-60 transition-colors"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />}
            <span>Uji Koneksi</span>
          </button>

          <button
            type="button"
            onClick={() => handleSync(false)}
            disabled={syncing || testing}
            className="anim-btn-sheen min-h-[42px] px-4 inline-flex items-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#173082] disabled:opacity-60 transition-colors"
          >
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span>Sinkronkan Satuan</span>
          </button>

          <button
            type="button"
            onClick={() => handleSync(true)}
            disabled={syncing || testing}
            className="min-h-[42px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#FDBA74] dark:border-[#9A3412] bg-[#FFF3EB] dark:bg-[#2A160B] text-xs font-semibold text-[#C2410C] dark:text-[#FB923C] hover:bg-[#FFE7D6] dark:hover:bg-[#3A1E0E] disabled:opacity-60 transition-colors"
            title="Tarik ulang seluruh data dari Database termasuk data yang diedit langsung"
          >
            <span>Tarik Ulang Semua</span>
          </button>
        </div>

        <span className="text-[11px] font-mono text-[#64748B] dark:text-[#8A9BB8] tabular-nums">
          Sinkron terakhir: {formatSyncTime(config.lastSyncedAt)}
        </span>
      </div>

      <p className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] leading-relaxed border-t border-[#DDE4F0] dark:border-[#1E2B45] pt-3">
        Skrip siap pakai &amp; panduan lengkap tersedia di folder repository <code className="font-mono text-[#1E40AF] dark:text-[#60A5FA]">google-apps-script/Code.gs</code> dan <code className="font-mono text-[#1E40AF] dark:text-[#60A5FA]">PANDUAN_SETUP.md</code>.
      </p>
    </section>
  );
};
