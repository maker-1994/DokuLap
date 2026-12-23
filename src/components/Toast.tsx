import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDismiss, 4000);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const styles = {
    success: 'bg-gradient-to-r from-[#1E40AF] to-[#2563EB] text-white',
    error: 'bg-[#B91C1C] text-white',
    info: 'bg-[#EA580C] text-white',
  }[toast.type];

  const Icon = toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info;

  return (
    <div className="fixed top-16 sm:top-5 right-4 left-4 sm:left-auto sm:max-w-md z-[60] pointer-events-none">
      <div
        key={toast.id}
        role="status"
        className={`anim-toast-in pointer-events-auto relative overflow-hidden rounded-xl shadow-xl border border-white/15 ${styles}`}
      >
        <div className="flex items-start gap-3 px-4 py-3">
          <Icon className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm font-medium leading-snug flex-1">{toast.text}</p>
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 opacity-80 hover:opacity-100 p-0.5 transition-opacity"
            aria-label="Tutup pemberitahuan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="h-[3px] w-full bg-black/15">
          <div className="anim-toast-progress h-full w-full bg-white/70" />
        </div>
      </div>
    </div>
  );
};
