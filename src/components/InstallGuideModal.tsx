import React, { useState } from 'react';
import {
  X,
  Smartphone,
  Laptop,
  Copy,
  Check,
  Download,
  Share,
  MoreVertical,
  RefreshCw,
} from 'lucide-react';
import { copyTextToClipboard, type DevicePlatform } from '../lib/pwa';

interface InstallGuideModalProps {
  initialPlatform?: DevicePlatform;
  isInstallable?: boolean;
  onInstallNow?: () => Promise<boolean>;
  onClose: () => void;
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  initialPlatform = 'android',
  isInstallable = false,
  onInstallNow,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<DevicePlatform>(initialPlatform);
  const [copied, setCopied] = useState(false);

  const appUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';

  const handleCopyUrl = async () => {
    const ok = await copyTextToClipboard(appUrl);
    if (ok) {
      setCopied(true);
      onNotify?.('success', 'Link aplikasi berhasil disalin. Kirim ke perangkat lain via WhatsApp/email.');
      setTimeout(() => setCopied(false), 2200);
    } else {
      onNotify?.('info', 'Salin alamat halaman ini secara manual dari bilah alamat browser.');
    }
  };

  return (
    <div className="anim-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="anim-modal-in w-full max-w-lg max-h-[90vh] bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#DDE4F0] dark:border-[#1E2B45]">
          <div>
            <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
              Panduan Instal DiLap-TiSu
            </h3>
            <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] mt-0.5">
              Pasang di HP, tablet, atau laptop agar bisa dibuka cepat &amp; offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mt-1 -mr-2 flex items-center justify-center rounded-xl text-[#4E5D78] dark:text-[#94A3B8] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847]"
            aria-label="Tutup panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Quick native install CTA if available */}
          {isInstallable && onInstallNow && (
            <button
              type="button"
              onClick={async () => {
                const accepted = await onInstallNow();
                if (accepted) onClose();
              }}
              className="anim-btn-sheen w-full min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1E40AF] to-[#2563EB] text-white text-sm font-semibold hover:from-[#173082] hover:to-[#1E40AF] transition-all shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Pasang Langsung di Perangkat Ini</span>
            </button>
          )}

          {/* Share URL Box */}
          {appUrl && (
            <div className="rounded-2xl bg-[#EEF3FF]/75 dark:bg-[#122042] border border-[#D1DDF7] dark:border-[#243761] p-3.5 space-y-2">
              <p className="text-[11px] font-semibold text-[#1E40AF] dark:text-[#93C5FD]">
                1. Bagikan / Buka Link Ini di Perangkat Lain
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={appUrl}
                  aria-label="Link aplikasi DiLap-TiSu"
                  className="flex-1 min-w-0 min-h-[38px] rounded-lg border border-[#C6D3E8] dark:border-[#2B3F63] bg-white dark:bg-[#0B1222] px-3 text-xs font-mono text-[#0F172A] dark:text-[#EEF2F9]"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] dark:bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#173082] whitespace-nowrap shrink-0 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Platform Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#E6ECF5] dark:bg-[#152038]">
            {(
              [
                { id: 'android', label: 'Android', Icon: Smartphone },
                { id: 'ios', label: 'iPhone / iPad', Icon: Share },
                { id: 'desktop', label: 'Laptop / PC', Icon: Laptop },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-[#0B1222] text-[#1E40AF] dark:text-[#60A5FA] shadow-sm'
                      : 'text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Step List */}
          <div key={tab} className="anim-row-enter space-y-2.5 text-sm text-[#0F172A] dark:text-[#EEF2F9]">
            {tab === 'android' && (
              <ol className="space-y-2.5 list-decimal list-inside text-[13px] leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                <li>
                  Buka link aplikasi menggunakan browser <strong className="text-[#0F172A] dark:text-white">Google Chrome</strong> atau <strong className="text-[#0F172A] dark:text-white">Microsoft Edge</strong>.
                </li>
                <li>
                  Ketuk tombol <strong className="text-[#0F172A] dark:text-white">Pasang</strong> di pojok kanan atas aplikasi, atau ketuk menu <MoreVertical className="w-3.5 h-3.5 inline -mt-0.5" /> (titik tiga) di kanan atas Chrome.
                </li>
                <li>
                  Pilih <strong className="text-[#0F172A] dark:text-white">Instal aplikasi</strong> atau <strong className="text-[#0F172A] dark:text-white">Tambahkan ke layar utama</strong>.
                </li>
                <li>
                  Konfirmasi <strong className="text-[#0F172A] dark:text-white">Instal</strong>. Ikon <strong>DiLap-TiSu</strong> akan muncul di layar utama HP Anda dan bisa dibuka tanpa internet.
                </li>
              </ol>
            )}

            {tab === 'ios' && (
              <ol className="space-y-2.5 list-decimal list-inside text-[13px] leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                <li>
                  Buka link aplikasi wajib menggunakan browser <strong className="text-[#0F172A] dark:text-white">Safari</strong> (bukan browser dalam WhatsApp).
                </li>
                <li>
                  Ketuk tombol <strong className="text-[#0F172A] dark:text-white">Bagikan (Share)</strong> <Share className="w-3.5 h-3.5 inline -mt-0.5" /> di bagian bawah/atas layar.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong className="text-[#0F172A] dark:text-white">Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                </li>
                <li>
                  Ketuk <strong className="text-[#0F172A] dark:text-white">Tambah</strong>. Aplikasi DiLap-TiSu siap digunakan layar penuh seperti aplikasi asli.
                </li>
              </ol>
            )}

            {tab === 'desktop' && (
              <ol className="space-y-2.5 list-decimal list-inside text-[13px] leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                <li>
                  Buka link aplikasi menggunakan <strong className="text-[#0F172A] dark:text-white">Google Chrome</strong> atau <strong className="text-[#0F172A] dark:text-white">Microsoft Edge</strong> di Windows/Mac.
                </li>
                <li>
                  Klik ikon <strong className="text-[#0F172A] dark:text-white">Instal DiLap-TiSu</strong> (ikon layar/unduh) di sisi kanan bilah alamat browser, atau lewat menu <strong className="text-[#0F172A] dark:text-white">⋮ → Simpan &amp; bagikan → Instal halaman sebagai aplikasi</strong>.
                </li>
                <li>
                  Klik <strong className="text-[#0F172A] dark:text-white">Instal</strong>. Aplikasi akan berjalan di jendela terpisah dan tersedia di Start Menu / Dock.
                </li>
              </ol>
            )}
          </div>

          {/* Sync reminder on new device */}
          <div className="rounded-2xl bg-[#FFF3EB] dark:bg-[#2A160B] border border-[#FDBA74]/80 dark:border-[#9A3412] p-3.5 flex items-start gap-2.5 text-xs text-[#9A3412] dark:text-[#FED7AA] leading-relaxed">
            <RefreshCw className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Menghubungkan Data di Perangkat Baru</p>
              <p className="mt-0.5">
                Setelah terpasang, buka menu <strong>Setelan → Sinkronisasi Cloud (Database &amp; Drive)</strong>, masukkan <strong>URL Web App (<code className="font-mono">/exec</code>)</strong> dan <strong>Kode Akses</strong> yang sama, lalu klik <strong>Tarik Ulang Semua</strong> agar seluruh data satuan pendidikan langsung masuk otomatis tanpa login Google.
              </p>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#DDE4F0] dark:border-[#1E2B45] bg-[#F7F9FC] dark:bg-[#0B1222]">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[42px] rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] transition-colors"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
};
