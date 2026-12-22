import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../lib/pwa';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'card'
            ? 'anim-btn-sheen min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1E40AF] to-[#2563EB] text-white text-sm font-semibold hover:from-[#173082] hover:to-[#1E40AF] active:scale-[0.98] transition-all whitespace-nowrap shrink-0'
            : 'min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-[#1E40AF]/25 dark:border-[#60A5FA]/30 bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-xs font-semibold hover:bg-[#DFE9FF] active:scale-95 transition-all whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-4 h-4" />
        <span>Pasang</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E40AF]/30 dark:border-[#60A5FA]/30 bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-sm font-semibold hover:bg-[#DFE9FF] transition-colors whitespace-nowrap shrink-0'
              : 'min-h-[40px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#243554] bg-white dark:bg-[#131D35] text-[#0F172A] dark:text-[#EEF2F9] text-xs font-medium transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Share className="w-3.5 h-3.5" />
          <span>Pasang</span>
        </button>

        {showIOSGuide && (
          <div className="anim-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
            <div className="anim-modal-in w-full max-w-sm rounded-2xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Pasang di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] -mt-2 -mr-2 flex items-center justify-center rounded-lg text-[#4E5D78] dark:text-[#94A3B8] hover:bg-[#F4F6FB] dark:hover:bg-[#152038]"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm text-[#4E5D78] dark:text-[#A0AEC0] space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Ketuk tombol <strong className="text-[#0F172A] dark:text-white">Bagikan (Share)</strong> di bilah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong className="text-[#0F172A] dark:text-white">Tambahkan ke Layar Utama</strong>.
                </li>
                <li>
                  Ketuk <strong className="text-[#0F172A] dark:text-white">Tambah</strong> untuk membuka aplikasi secara offline.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#173082] transition-colors"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
