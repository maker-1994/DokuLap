import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../lib/pwa';
import { InstallGuideModal } from './InstallGuideModal';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onNotify,
}) => {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-xs font-semibold whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Aplikasi terpasang</span>
        </div>
      );
    }
    return null;
  }

  return (
    <>
      {isInstallable ? (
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
      ) : (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={
            variant === 'card'
              ? 'min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E40AF]/30 dark:border-[#60A5FA]/30 bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] text-sm font-semibold hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] active:scale-[0.98] transition-all whitespace-nowrap shrink-0'
              : 'min-h-[40px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#243554] bg-white dark:bg-[#131D35] text-[#0F172A] dark:text-[#EEF2F9] text-xs font-medium hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Pasang</span>
        </button>
      )}

      {showGuide && (
        <InstallGuideModal
          initialPlatform={platform}
          isInstallable={isInstallable}
          onInstallNow={install}
          onClose={() => setShowGuide(false)}
          onNotify={onNotify}
        />
      )}
    </>
  );
};
