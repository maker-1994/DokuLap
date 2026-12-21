import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Maximize2, X, Check } from 'lucide-react';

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
}

const InnerCanvas: React.FC<InnerCanvasProps> = ({ value, onSave, heightClass, onClearRef }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(Boolean(value));
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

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

  useEffect(() => {
    if (onClearRef) onClearRef.current = clear;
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
    drawingRef.current = true;
    hasStrokeRef.current = true;
    lastPointRef.current = getPoint(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current || !lastPointRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const pt = getPoint(e);
    ctx.strokeStyle = '#13211B';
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
    lastPointRef.current = null;
    if (canvasRef.current && hasStrokeRef.current) {
      onSave(canvasRef.current.toDataURL('image/png'));
    }
  };

  return (
    <div className={`relative w-full ${heightClass} rounded-xl border border-dashed border-[#B7C6BF] bg-white overflow-hidden touch-none select-none`}>
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-crosshair block touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
      {!value && (
        <div className="pointer-events-none absolute inset-x-6 bottom-5 border-b border-[#DCE4E0]" />
      )}
    </div>
  );
};

export const SignaturePad: React.FC<SignaturePadProps> = ({ label, sublabel, value, onChange }) => {
  const [expanded, setExpanded] = useState(false);
  const [draftSig, setDraftSig] = useState<string | undefined>(value);
  const clearInlineRef = useRef<(() => void) | null>(null);
  const clearModalRef = useRef<(() => void) | null>(null);

  const openModal = () => {
    setDraftSig(value);
    setExpanded(true);
  };

  const saveModal = () => {
    onChange(draftSig);
    setExpanded(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#12201A] dark:text-white">{label}</p>
          {sublabel && <p className="text-xs text-[#52615B] dark:text-[#96ABA2] truncate">{sublabel}</p>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={openModal}
            className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-xs font-medium text-[#12201A] dark:text-[#EBF2EE] hover:bg-[#F5F7F6] dark:hover:bg-[#1C2C26] transition-colors whitespace-nowrap shrink-0"
            title="Perbesar area tanda tangan"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Perbesar</span>
          </button>
          <button
            type="button"
            onClick={() => clearInlineRef.current?.()}
            disabled={!value}
            className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-xs font-medium text-[#52615B] dark:text-[#96ABA2] hover:text-[#B91C1C] dark:hover:text-[#F87171] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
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
      />

      <p className="text-xs text-[#52615B] dark:text-[#96ABA2]">
        {value ? 'Tanda tangan telah direkam.' : 'Goreskan tanda tangan di kotak putih di atas menggunakan jari atau stylus.'}
      </p>

      {expanded && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#F5F7F6] dark:bg-[#121D19] rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#12201A] dark:text-white">{label}</h3>
                {sublabel && <p className="text-xs text-[#52615B] dark:text-[#96ABA2]">{sublabel}</p>}
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#DFE6E2]/60 dark:hover:bg-[#1C2C26] text-[#12201A] dark:text-white"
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
            />

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => clearModalRef.current?.()}
                className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#16231E] text-sm font-medium text-[#52615B] dark:text-[#96ABA2] hover:text-[#B91C1C]"
              >
                <Eraser className="w-4 h-4" />
                Bersihkan
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#16231E] text-sm font-medium text-[#12201A] dark:text-[#EBF2EE]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={saveModal}
                  className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#0F5C4D] dark:bg-[#15806B] text-white text-sm font-semibold hover:bg-[#0B463B] transition-colors"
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
