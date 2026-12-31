import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface SaveSuccessState {
  id: string;
  subtitle?: string;
}

interface SaveSuccessPopupProps {
  state: SaveSuccessState | null;
  onDismiss: () => void;
}

const BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export const SaveSuccessPopup: React.FC<SaveSuccessPopupProps> = ({ state, onDismiss }) => {
  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(onDismiss, 2500);
    return () => clearTimeout(timer);
  }, [state, onDismiss]);

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, onDismiss]);

  if (!state) return null;

  return (
    <div
      className="anim-backdrop-in fixed inset-0 z-[80] bg-[#0B153D]/45 dark:bg-black/65 backdrop-blur-[3px] flex items-center justify-center p-5"
      onClick={onDismiss}
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-labelledby="save-success-title"
    >
      <div
        key={state.id}
        onClick={(e) => e.stopPropagation()}
        className="anim-save-card relative w-full max-w-[336px] rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] shadow-[0_24px_60px_-20px_rgba(11,21,61,0.38)] overflow-hidden text-center"
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pemberitahuan simpan"
          className="absolute top-3 right-3 h-9 w-9 flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="px-7 pt-8 pb-6 space-y-4">
          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            {/* Soft outer expanding ring */}
            <span
              aria-hidden="true"
              className="anim-save-halo absolute inset-2 rounded-full border-2 border-[#1E40AF]/30 dark:border-[#60A5FA]/35"
            />

            {/* Crisp radial geometric burst lines */}
            <svg
              aria-hidden="true"
              viewBox="0 0 120 120"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {BURST_ANGLES.map((angle, idx) => (
                <line
                  key={angle}
                  x1="60"
                  y1="14"
                  x2="60"
                  y2="4"
                  stroke={idx % 2 === 0 ? '#EA580C' : '#1E40AF'}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  transform={`rotate(${angle} 60 60)`}
                  className="anim-save-burst"
                  style={{ animationDelay: `${160 + (idx % 2) * 35}ms` }}
                />
              ))}
            </svg>

            {/* Animated badge + self-drawing circle & checkmark */}
            <svg viewBox="0 0 88 88" className="w-[74px] h-[74px] relative z-10">
              <circle
                cx="44"
                cy="44"
                r="38"
                className="anim-save-fill fill-[#1E40AF] dark:fill-[#2563EB]"
              />
              <circle
                cx="44"
                cy="44"
                r="38"
                fill="none"
                stroke="#EA580C"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="240"
                strokeDashoffset="240"
                className="anim-save-circle"
                transform="rotate(-90 44 44)"
              />
              <path
                d="M27 45.5L38.5 57L61.5 32.5"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="56"
                strokeDashoffset="56"
                className="anim-save-check"
              />
            </svg>
          </div>

          <div className="space-y-1.5">
            <h2
              id="save-success-title"
              className="text-lg font-bold tracking-tight text-[#0F172A] dark:text-white text-balance"
            >
              Hore... Berhasil disimpan...
            </h2>
            {state.subtitle && (
              <p className="text-xs sm:text-[13px] text-[#4E5D78] dark:text-[#94A3B8] leading-relaxed">
                {state.subtitle}
              </p>
            )}
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[42px] px-7 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] dark:hover:bg-[#1D4ED8] active:scale-[0.97] transition-all"
            >
              Oke
            </button>
          </div>
        </div>

        <div className="h-[3px] w-full bg-[#EEF3FF] dark:bg-[#1A2847]">
          <div className="anim-save-progress h-full w-full bg-[#EA580C]" />
        </div>
      </div>
    </div>
  );
};
