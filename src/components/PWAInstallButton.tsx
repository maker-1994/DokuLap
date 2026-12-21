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
            ? 'min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5C4D] dark:bg-[#15806B] text-white text-sm font-semibold hover:bg-[#0B463B] transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-[#0F5C4D]/25 dark:border-[#6EE7C8]/30 bg-[#E7F2EF] dark:bg-[#18332B] text-[#0F5C4D] dark:text-[#6EE7C8] text-xs font-semibold hover:bg-[#d7eae5] transition-colors whitespace-nowrap shrink-0'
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
              ? 'min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#0F5C4D]/30 dark:border-[#6EE7C8]/30 bg-[#E7F2EF] dark:bg-[#18332B] text-[#0F5C4D] dark:text-[#6EE7C8] text-sm font-semibold hover:bg-[#d7eae5] transition-colors whitespace-nowrap shrink-0'
              : 'min-h-[40px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-[#12201A] dark:text-[#EBF2EE] text-xs font-medium transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Share className="w-3.5 h-3.5" />
          <span>Pasang</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#121D19] p-6 shadow-xl space-y-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-bold text-[#12201A] dark:text-white">
                  Pasang di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] -mt-2 -mr-2 flex items-center justify-center rounded-lg text-[#52615B] dark:text-[#96ABA2] hover:bg-[#F5F7F6] dark:hover:bg-[#1C2C26]"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm text-[#52615B] dark:text-[#A4B8AF] space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Ketuk tombol <strong className="text-[#12201A] dark:text-white">Bagikan (Share)</strong> di bilah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong className="text-[#12201A] dark:text-white">Tambahkan ke Layar Utama</strong>.
                </li>
                <li>
                  Ketuk <strong className="text-[#12201A] dark:text-white">Tambah</strong> untuk membuka aplikasi secara offline.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#0F5C4D] dark:bg-[#15806B] text-white text-sm font-semibold hover:bg-[#0B463B] transition-colors"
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
