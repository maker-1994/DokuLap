import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Maximize2, X, Check, Undo2, Upload, Minus, Plus, RotateCcw } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  sublabel?: string;
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  allowUpload?: boolean;
  onUploadSuccess?: (message: string) => void;
  onUploadError?: (message: string) => void;
  scalePct?: number;
  onScaleChange?: (pct: number) => void;
  previewName?: string;
  previewNip?: string;
  previewRole?: string;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const TARGET_SIG_W = 520;
const TARGET_SIG_H = 230;
const MIN_SIG_SCALE = 50;
const MAX_SIG_SCALE = 160;
const SIG_SCALE_PRESETS = [70, 85, 100, 125, 150];

function clampSigScale(pct: number): number {
  if (!Number.isFinite(pct)) return 100;
  return Math.min(MAX_SIG_SCALE, Math.max(MIN_SIG_SCALE, Math.round(pct)));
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
      const iw = img.naturalWidth || rect.width;
      const ih = img.naturalHeight || rect.height;
      const scale = Math.min(rect.width / iw, rect.height / ih);
      const drawW = iw * scale;
      const drawH = ih * scale;
      const drawX = (rect.width - drawW) / 2;
      const drawY = (rect.height - drawH) / 2;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    };
    img.src = dataUrl;
  }
}

async function processUploadedSignature(file: File, removeWhiteBg: boolean): Promise<string> {
  const isAllowedType =
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    (!file.type && /\.(png|jpe?g)$/i.test(file.name));

  if (!isAllowedType) {
    throw new Error('Format file harus JPG atau PNG.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file maksimal 5 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file tanda tangan.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gambar tanda tangan tidak valid atau rusak.'));
    el.src = rawDataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIG_W;
  canvas.height = TARGET_SIG_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Perangkat tidak mendukung pemrosesan gambar.');
  }

  ctx.clearRect(0, 0, TARGET_SIG_W, TARGET_SIG_H);
  const pad = 2;
  const maxW = TARGET_SIG_W - pad * 2;
  const maxH = TARGET_SIG_H - pad * 2;
  const iw = img.naturalWidth || maxW;
  const ih = img.naturalHeight || maxH;
  const ratio = Math.min(maxW / iw, maxH / ih);
  const drawW = iw * ratio;
  const drawH = ih * ratio;
  const drawX = (TARGET_SIG_W - drawW) / 2;
  const drawY = (TARGET_SIG_H - drawH) / 2;

  ctx.drawImage(img, drawX, drawH > 0 ? drawY : 0, drawW, drawH);

  if (removeWhiteBg) {
    const imageData = ctx.getImageData(0, 0, TARGET_SIG_W, TARGET_SIG_H);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum >= 220 && sat <= 32) {
        data[i + 3] = 0;
      } else if (lum >= 185 && sat <= 40) {
        const factor = (220 - lum) / 35;
        data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  // Trim excess transparent outer borders so the signature sits close to role & name
  const scan = ctx.getImageData(0, 0, TARGET_SIG_W, TARGET_SIG_H).data;
  let minX = TARGET_SIG_W;
  let minY = TARGET_SIG_H;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < TARGET_SIG_H; y++) {
    for (let x = 0; x < TARGET_SIG_W; x++) {
      if (scan[(y * TARGET_SIG_W + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX >= minX && maxY >= minY) {
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = cropW;
    cropCanvas.height = cropH;
    const cropCtx = cropCanvas.getContext('2d');
    if (cropCtx) {
      cropCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
      ctx.clearRect(0, 0, TARGET_SIG_W, TARGET_SIG_H);
      const fitScale = Math.min(maxW / cropW, maxH / cropH);
      const finalW = cropW * fitScale;
      const finalH = cropH * fitScale;
      ctx.drawImage(
        cropCanvas,
        (TARGET_SIG_W - finalW) / 2,
        (TARGET_SIG_H - finalH) / 2,
        finalW,
        finalH
      );
    }
  }

  return canvas.toDataURL('image/png');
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
    historyRef.current = [
      ...historyRef.current.slice(-9),
      hasStrokeRef.current ? canvasRef.current?.toDataURL('image/png') : undefined,
    ];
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

export const SignaturePad: React.FC<SignaturePadProps> = ({
  label,
  sublabel,
  value,
  onChange,
  allowUpload = false,
  onUploadSuccess,
  onUploadError,
  scalePct = 100,
  onScaleChange,
  previewName,
  previewNip,
  previewRole,
}) => {
  const safeScale = clampSigScale(scalePct);
  const [expanded, setExpanded] = useState(false);
  const [draftSig, setDraftSig] = useState<string | undefined>(value);
  const [canUndoInline, setCanUndoInline] = useState(false);
  const [canUndoModal, setCanUndoModal] = useState(false);
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const clearInlineRef = useRef<(() => void) | null>(null);
  const undoInlineRef = useRef<(() => void) | null>(null);
  const clearModalRef = useRef<(() => void) | null>(null);
  const undoModalRef = useRef<(() => void) | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openModal = () => {
    setDraftSig(value);
    setCanUndoModal(false);
    setExpanded(true);
  };

  const saveModal = () => {
    onChange(draftSig);
    setExpanded(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    setUploading(true);
    try {
      const processed = await processUploadedSignature(file, removeWhiteBg);
      onChange(processed);
      setCanUndoInline(false);
      onUploadSuccess?.('Gambar tanda tangan berhasil diunggah.');
    } catch (err) {
      const msg = (err as Error).message || 'Gagal mengunggah gambar tanda tangan.';
      setUploadError(msg);
      onUploadError?.(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#0F172A] dark:text-white">{label}</p>
          {sublabel && <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] truncate">{sublabel}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {allowUpload && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#1E40AF]/35 dark:border-[#60A5FA]/40 bg-[#EEF3FF] dark:bg-[#162445] text-xs font-semibold text-[#1E40AF] dark:text-[#93C5FD] hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                title="Unggah gambar tanda tangan (JPG/PNG)"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Memproses...' : 'Unggah JPG/PNG'}</span>
              </button>
            </>
          )}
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

      {uploadError && (
        <p className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">{uploadError}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8]">
          {value
            ? 'Tanda tangan telah direkam.'
            : allowUpload
              ? 'Goreskan tanda tangan di kotak putih atau unggah file JPG/PNG (maks. 5 MB).'
              : 'Goreskan tanda tangan di kotak putih di atas menggunakan jari atau stylus.'}
        </p>
        {allowUpload && (
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4E5D78] dark:text-[#94A3B8] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={removeWhiteBg}
              onChange={(e) => setRemoveWhiteBg(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#1E40AF]"
            />
            <span>Hapus latar putih otomatis saat unggah</span>
          </label>
        )}
      </div>

      {onScaleChange && value && (
        <div className="rounded-xl border border-[#DDE4F0] dark:border-[#263859] bg-[#F8FAFD] dark:bg-[#0D1528] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
                Ukuran Gambar TTD di Laporan
              </p>
              <p className="text-[11px] text-[#4E5D78] dark:text-[#94A3B8]">
                Atur skala tanda tangan agar proporsional di atas nama &amp; NIP.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#EEF3FF] dark:bg-[#162445] text-xs font-bold text-[#1E40AF] dark:text-[#93C5FD] tabular-nums">
                {safeScale}%
              </span>
              {safeScale !== 100 && (
                <button
                  type="button"
                  onClick={() => onScaleChange(100)}
                  className="min-h-[30px] px-2 inline-flex items-center gap-1 rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[11px] font-medium text-[#4E5D78] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] transition-colors"
                  title="Kembalikan ke ukuran standar 100%"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset 100%</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onScaleChange(clampSigScale(safeScale - 5))}
              disabled={safeScale <= MIN_SIG_SCALE}
              className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#EEF3FF] dark:hover:bg-[#1A2847] disabled:opacity-40 transition-colors"
              aria-label="Perkecil tanda tangan"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={MIN_SIG_SCALE}
              max={MAX_SIG_SCALE}
              step={5}
              value={safeScale}
              onChange={(e) => onScaleChange(clampSigScale(Number(e.target.value)))}
              className="flex-1 h-2 accent-[#1E40AF] cursor-pointer"
              aria-label="Skala ukuran gambar tanda tangan"
            />
            <button
              type="button"
              onClick={() => onScaleChange(clampSigScale(safeScale + 5))}
              disabled={safeScale >= MAX_SIG_SCALE}
              className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#EEF3FF] dark:hover:bg-[#1A2847] disabled:opacity-40 transition-colors"
              aria-label="Perbesar tanda tangan"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SIG_SCALE_PRESETS.map((preset) => {
              const active = safeScale === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onScaleChange(preset)}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold tabular-nums transition-colors border ${
                    active
                      ? 'bg-[#1E40AF] border-[#1E40AF] text-white dark:bg-[#2563EB] dark:border-[#2563EB]'
                      : 'bg-white dark:bg-[#131D35] border-[#DDE4F0] dark:border-[#263859] text-[#4E5D78] dark:text-[#94A3B8] hover:border-[#1E40AF]/50 hover:text-[#1E40AF] dark:hover:text-[#93C5FD]'
                  }`}
                >
                  {preset}%
                </button>
              );
            })}
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-center text-[#0F172A] overflow-hidden">
            <p className="text-[10px] font-medium text-[#64748B] uppercase tracking-wide mb-1">
              Pratinjau Proporsi di Laporan
            </p>
            <p className="text-[11px] font-bold text-[#0F172A] leading-tight">
              {previewRole?.trim() || 'Petugas Kunjungan'}
            </p>
            <div className="flex items-center justify-center my-0 leading-none">
              <img
                src={value}
                alt="Pratinjau ukuran tanda tangan petugas"
                style={{ height: `${Math.round(52 * (safeScale / 100))}px` }}
                className="block max-w-full object-contain transition-[height] duration-100"
              />
            </div>
            <p className="text-[11px] font-bold underline underline-offset-2 text-[#0F172A] leading-tight">
              {previewName?.trim() || 'Nama Petugas'}
            </p>
            <p className="text-[10px] text-[#475569] tabular-nums leading-tight">
              NIP. {previewNip?.trim() || '-'}
            </p>
          </div>
        </div>
      )}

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
