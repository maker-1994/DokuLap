import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

// Singleton agar hanya satu tombol dikte suara yang aktif pada satu waktu
let activeSessionStop: (() => void) | null = null;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

function isLocalHostContext(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as unknown as { standalone?: boolean })?.standalone === true
  );
}

function micPermissionHint(): string {
  if (isStandaloneApp()) {
    return 'Izin mikrofon ditolak. Buka Pengaturan HP → Aplikasi → DiLap-TiSu / Browser → Izin → Mikrofon lalu pilih Izinkan. Alternatif: tekan ikon mikrofon pada keyboard HP Anda.';
  }
  return 'Izin mikrofon ditolak. Ketuk ikon gembok/setelan di bilah alamat browser, izinkan Mikrofon, lalu coba lagi. Alternatif: tekan ikon mikrofon pada keyboard HP Anda.';
}

async function probeMicrophonePermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore
      }
    });
    return 'granted';
  } catch (err) {
    const name = (err as Error)?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'denied';
    }
    return 'unsupported';
  }
}

interface VoiceInputButtonProps {
  onTranscript: (text: string) => void;
  onError?: (msg: string) => void;
  compact?: boolean;
  label?: string;
}

const LANG_CANDIDATES = ['id-ID', 'id', ''];

export const VoiceInputButton: React.FC<VoiceInputButtonProps> = ({
  onTranscript,
  onError,
  compact = false,
  label = 'Dikte Suara',
}) => {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const keepListeningRef = useRef(false);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);
  const langIdxRef = useRef(0);
  const processedIdxRef = useRef<Set<number>>(new Set());
  const lastFinalNormRef = useRef('');
  const lastFinalTimeRef = useRef(0);
  const probedMicRef = useRef(false);
  const mountedRef = useRef(true);

  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  onTranscriptRef.current = onTranscript;
  onErrorRef.current = onError;

  const supported = getSpeechRecognitionCtor() !== null;

  const clearRestartTimer = () => {
    if (restartTimerRef.current !== null) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  const stopSession = (abort = false) => {
    keepListeningRef.current = false;
    clearRestartTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      try {
        if (abort && rec.abort) {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // ignore
      }
    }
    if (activeSessionStop === stopRef.current) {
      activeSessionStop = null;
    }
    if (mountedRef.current) {
      setListening(false);
      setInterim('');
    }
  };

  const stopRef = useRef<() => void>(() => {});
  stopRef.current = () => stopSession(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopSession(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emitFinal = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    const norm = clean.toLowerCase().replace(/\s+/g, ' ');
    const now = Date.now();
    // Cegah duplikasi segmen beruntun pada Android Chrome / PWA
    if (norm === lastFinalNormRef.current && now - lastFinalTimeRef.current < 2500) {
      return;
    }
    lastFinalNormRef.current = norm;
    lastFinalTimeRef.current = now;
    onTranscriptRef.current(clean);
  };

  const startRecognitionCycle = (Ctor: SpeechRecognitionConstructor) => {
    if (!mountedRef.current || !keepListeningRef.current) return;

    const android = isAndroidDevice();
    const rec = new Ctor();
    const lang = LANG_CANDIDATES[langIdxRef.current] ?? 'id-ID';
    if (lang) rec.lang = lang;
    // Android Chrome & WebAPK memiliki bug duplikasi teks pada continuous=true;
    // gunakan continuous=false + restart otomatis halus untuk hasil bersih.
    rec.continuous = !android;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    processedIdxRef.current = new Set();

    rec.onstart = () => {
      retryCountRef.current = 0;
      if (mountedRef.current) {
        setListening(true);
      }
    };

    rec.onresult = (event) => {
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = (result[0]?.transcript || '').trim();
        if (!text) continue;
        if (result.isFinal) {
          if (!processedIdxRef.current.has(i)) {
            processedIdxRef.current.add(i);
            emitFinal(text);
          }
        } else {
          interimChunk += (interimChunk ? ' ' : '') + text;
        }
      }
      if (mountedRef.current) {
        setInterim(interimChunk.trim());
      }
    };

    rec.onerror = (event) => {
      const code = event.error;

      if (code === 'aborted') {
        return;
      }

      if (code === 'no-speech') {
        // Biarkan onend melanjutkan otomatis bila pengguna masih dalam mode mendengar
        return;
      }

      if (code === 'language-not-supported' && langIdxRef.current < LANG_CANDIDATES.length - 1) {
        langIdxRef.current += 1;
        return;
      }

      if (code === 'not-allowed' || code === 'service-not-allowed') {
        stopSession(true);
        if (
          !probedMicRef.current &&
          typeof navigator !== 'undefined' &&
          'mediaDevices' in navigator &&
          typeof navigator.mediaDevices.getUserMedia === 'function'
        ) {
          probedMicRef.current = true;
          probeMicrophonePermission().then((perm) => {
            if (perm === 'granted') {
              onErrorRef.current?.(
                'Layanan dikte suara browser tidak tersedia di perangkat/mode ini. Silakan tekan ikon mikrofon pada keyboard HP Anda.'
              );
            } else if (perm === 'denied') {
              onErrorRef.current?.(micPermissionHint());
            } else {
              onErrorRef.current?.(
                'Dikte suara otomatis tidak dapat dijalankan di browser ini. Gunakan ikon mikrofon pada keyboard HP (Gboard / Apple Keyboard).'
              );
            }
          });
        } else {
          onErrorRef.current?.(micPermissionHint());
        }
        return;
      }

      if (code === 'audio-capture') {
        stopSession(true);
        onErrorRef.current?.(
          'Mikrofon tidak terdeteksi atau sedang dipakai aplikasi lain. Tutup aplikasi perekam lain lalu coba kembali.'
        );
        return;
      }

      if (code === 'network') {
        stopSession(true);
        onErrorRef.current?.(
          'Dikte suara bawaan browser memerlukan koneksi internet. Anda tetap dapat memakai ikon mikrofon di keyboard HP (bisa offline).'
        );
        return;
      }

      stopSession(true);
      onErrorRef.current?.(
        'Gagal mengenali suara. Coba ulangi atau gunakan ikon mikrofon pada keyboard perangkat.'
      );
    };

    rec.onend = () => {
      if (recognitionRef.current === rec) {
        recognitionRef.current = null;
      }
      if (!mountedRef.current || !keepListeningRef.current) {
        if (mountedRef.current) {
          setListening(false);
          setInterim('');
        }
        if (activeSessionStop === stopRef.current) {
          activeSessionStop = null;
        }
        return;
      }

      // Restart otomatis halus (terutama di Android Chrome / WebAPK setelah satu jeda kalimat)
      retryCountRef.current += 1;
      if (retryCountRef.current > 18) {
        stopSession(false);
        return;
      }
      clearRestartTimer();
      restartTimerRef.current = setTimeout(() => {
        if (mountedRef.current && keepListeningRef.current) {
          startRecognitionCycle(Ctor);
        }
      }, android ? 220 : 120);
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      if (mountedRef.current) {
        setListening(true);
      }
    } catch {
      stopSession(true);
      onErrorRef.current?.(
        'Tidak dapat mengaktifkan mikrofon saat ini. Pastikan izin mikrofon aktif atau gunakan ikon mikrofon pada keyboard HP.'
      );
    }
  };

  const toggle = () => {
    if (listening || keepListeningRef.current) {
      stopSession(false);
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext && !isLocalHostContext()) {
      onErrorRef.current?.(
        'Dikte suara memerlukan koneksi aman (HTTPS) atau localhost. Anda tetap dapat memakai ikon mikrofon di keyboard HP.'
      );
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onErrorRef.current?.(
        'Browser ini belum mendukung dikte suara otomatis. Gunakan Chrome di Android, Safari terbaru, atau tekan langsung ikon mikrofon pada keyboard HP Anda.'
      );
      return;
    }

    // Hentikan sesi dikte lain yang mungkin sedang aktif di kolom berbeda
    if (activeSessionStop && activeSessionStop !== stopRef.current) {
      activeSessionStop();
    }

    activeSessionStop = stopRef.current;
    keepListeningRef.current = true;
    probedMicRef.current = false;
    retryCountRef.current = 0;
    langIdxRef.current = 0;
    lastFinalNormRef.current = '';
    lastFinalTimeRef.current = 0;

    // Panggil start() secara sinkron di dalam event klik agar user-gesture iOS Safari tidak hilang
    startRecognitionCycle(Ctor);
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={listening}
        title={
          !supported
            ? 'Dikte suara belum didukung — gunakan mikrofon di keyboard HP'
            : listening
              ? 'Hentikan rekaman suara'
              : 'Isi menggunakan suara (Bahasa Indonesia)'
        }
        aria-label={listening ? 'Hentikan dikte suara' : 'Mulai dikte suara'}
        className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border transition-all shrink-0 ${
          listening
            ? 'border-[#B91C1C] bg-[#B91C1C] text-white ring-2 ring-[#B91C1C]/30 animate-pulse'
            : 'border-[#DDE4F0] dark:border-[#263859] bg-white dark:bg-[#131D35] text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#EEF3FF] dark:hover:bg-[#162445]'
        } ${!supported ? 'opacity-60' : ''}`}
      >
        {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 min-w-0">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={listening}
        className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
          listening
            ? 'border-[#B91C1C] bg-[#B91C1C] text-white ring-2 ring-[#B91C1C]/30 animate-pulse'
            : 'border-[#1E40AF]/25 dark:border-[#60A5FA]/30 bg-[#EEF3FF] dark:bg-[#162445] text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#DFE9FF] dark:hover:bg-[#1E3363]'
        } ${!supported ? 'opacity-60' : ''}`}
      >
        {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        <span>{listening ? 'Berhenti' : label}</span>
      </button>
      {listening && (
        <span className="text-[11px] text-[#B91C1C] dark:text-[#F87171] font-medium truncate max-w-[180px]">
          {interim ? `“${interim}”` : 'Mendengarkan...'}
        </span>
      )}
    </div>
  );
};

export function appendTranscript(current: string, addition: string): string {
  const cleanAdd = addition.trim();
  if (!cleanAdd) return current;
  const trimmed = current.trimEnd();
  if (!trimmed) {
    return cleanAdd.charAt(0).toUpperCase() + cleanAdd.slice(1);
  }
  const needsSpace = !trimmed.endsWith('\n');
  return `${trimmed}${needsSpace ? ' ' : ''}${cleanAdd}`;
}
