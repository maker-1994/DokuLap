import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Maximize2, X, Check, Undo2 } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  sublabel?: string;
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
}

function drawExisting(canvas: HTMLCanvasElement, dataUrl?: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.max(window.devicePixelRatio || 1, 1);
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, rect.width, rect.height);

  if (dataUrl) {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, rect.width, rect.height);
    };
    img.src = dataUrl;
  }
}

interface InnerCanvasProps {
  value?: string;
  onSave: (dataUrl: string | undefined) => void;
  heightClass: string;
  onClearRef?: React.MutableRefObject<(() => void) | null>;
  onUndoRef?: React.MutableRefObject<(() => void) | null>;
  onCanUndoChange?: (canUndo: boolean) => void;
}

const InnerCanvas: React.FC<InnerCanvasProps> = ({
  value,
  onSave,
  heightClass,
  onClearRef,
  onUndoRef,
  onCanUndoChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(Boolean(value));
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<Array<string | undefined>>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawExisting(canvas, value);
    hasStrokeRef.current = Boolean(value);

    const handleResize = () => {
      if (canvasRef.current && !drawingRef.current) {
        drawExisting(canvasRef.current, value);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [value]);

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (value) {
      historyRef.current = [...historyRef.current.slice(-9), value];
      onCanUndoChange?.(true);
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    hasStrokeRef.current = false;
    onSave(undefined);
  };

  const undo = () => {
    if (historyRef.current.length === 0) return;
    const prev = historyRef.current.pop();
    onCanUndoChange?.(historyRef.current.length > 0);
    hasStrokeRef.current = Boolean(prev);
    onSave(prev);
  };

  useEffect(() => {
    if (onClearRef) onClearRef.current = clear;
    if (onUndoRef) onUndoRef.current = undo;
  });

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    historyRef.current = [...historyRef.current.slice(-9), hasStrokeRef.current ? canvasRef.current?.toDataURL('image/png') : undefined];
    onCanUndoChange?.(true);
    drawingRef.current = true;
    setIsDrawing(true);
    hasStrokeRef.current = true;
    const pt = getPoint(e);
    lastPointRef.current = pt;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, e.pointerType === 'pen' ? 1.1 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current || !lastPointRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const pt = getPoint(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = e.pointerType === 'pen' ? 2.2 : 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setIsDrawing(false);
    lastPointRef.current = null;
    if (canvasRef.current && hasStrokeRef.current) {
      onSave(canvasRef.current.toDataURL('image/png'));
    }
  };

  return (
    <div
      className={`relative w-full ${heightClass} rounded-xl border border-dashed bg-white overflow-hidden touch-none select-none transition-colors ${
        isDrawing ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/20' : 'border-[#B6C4DC]'
      }`}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-crosshair block touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
      {!value && !isDrawing && (
        <div className="pointer-events-none absolute inset-x-6 bottom-5 border-b border-[#D6DFEE]" />
      )}
    </div>
  );
};

export const SignaturePad: React.FC<SignaturePadProps> = ({ label, sublabel, value, onChange }) => {
  const [expanded, setExpanded] = useState(false);
  const [draftSig, setDraftSig] = useState<string | undefined>(value);
  const [canUndoInline, setCanUndoInline] = useState(false);
  const [canUndoModal, setCanUndoModal] = useState(false);
  const clearInlineRef = useRef<(() => void) | null>(null);
  const undoInlineRef = useRef<(() => void) | null>(null);
  const clearModalRef = useRef<(() => void) | null>(null);
  const undoModalRef = useRef<(() => void) | null>(null);

  const openModal = () => {
    setDraftSig(value);
    setCanUndoModal(false);
    setExpanded(true);
  };

  const saveModal = () => {
    onChange(draftSig);
    setExpanded(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#0F172A] dark:text-white">{label}</p>
          {sublabel && <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] truncate">{sublabel}</p>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => undoInlineRef.current?.()}
            disabled={!canUndoInline}
            className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-xs font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            title="Batalkan goresan terakhir"
            aria-label="Urungkan goresan"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <button
            type="button"
            onClick={openModal}
            className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-xs font-medium text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#F4F6FB] dark:hover:bg-[#1A2847] transition-colors whitespace-nowrap shrink-0"
            title="Perbesar area tanda tangan"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Perbesar</span>
          </button>
          <button
            type="button"
            onClick={() => clearInlineRef.current?.()}
            disabled={!value}
            className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-xs font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#F87171] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Hapus</span>
          </button>
        </div>
      </div>

      <InnerCanvas
        value={value}
        onSave={onChange}
        heightClass="h-40"
        onClearRef={clearInlineRef}
        onUndoRef={undoInlineRef}
        onCanUndoChange={setCanUndoInline}
      />

      <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">
        {value ? 'Tanda tangan telah direkam.' : 'Goreskan tanda tangan di kotak putih di atas menggunakan jari atau stylus.'}
      </p>

      {expanded && (
        <div className="anim-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="anim-modal-in w-full max-w-2xl bg-[#F4F6FB] dark:bg-[#0F172A] rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-white">{label}</h3>
                {sublabel && <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">{sublabel}</p>}
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#DDE4F0]/60 dark:hover:bg-[#1A2847] text-[#0F172A] dark:text-white"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <InnerCanvas
              value={draftSig}
              onSave={setDraftSig}
              heightClass="h-64 sm:h-72"
              onClearRef={clearModalRef}
              onUndoRef={undoModalRef}
              onCanUndoChange={setCanUndoModal}
            />

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => undoModalRef.current?.()}
                  disabled={!canUndoModal}
                  className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-sm font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] disabled:opacity-40"
                >
                  <Undo2 className="w-4 h-4" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={() => clearModalRef.current?.()}
                  className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-sm font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#B91C1C]"
                >
                  <Eraser className="w-4 h-4" />
                  Bersihkan
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#152038] text-sm font-medium text-[#0F172A] dark:text-[#EEF2F9]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={saveModal}
                  className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#1E40AF] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#173082] transition-colors"
                >
                  <Check className="w-4 h-4" />
                  Simpan Tanda Tangan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
