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
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface VoiceInputButtonProps {
  onTranscript: (text: string) => void;
  onError?: (msg: string) => void;
  compact?: boolean;
  label?: string;
}

export const VoiceInputButton: React.FC<VoiceInputButtonProps> = ({
  onTranscript,
  onError,
  compact = false,
  label = 'Dikte Suara',
}) => {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const supported = getSpeechRecognitionCtor() !== null;

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const toggle = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onError?.(
        'Browser ini belum mendukung dikte suara. Gunakan Chrome di Android atau Safari terbaru.'
      );
      return;
    }

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      setInterim('');
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'id-ID';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalChunk += text;
          } else {
            interimChunk += text;
          }
        }
        setInterim(interimChunk.trim());
        if (finalChunk.trim()) {
          onTranscript(finalChunk.trim());
        }
      };

      rec.onerror = (event) => {
        setListening(false);
        setInterim('');
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          onError?.('Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan browser.');
        } else if (event.error === 'network') {
          onError?.('Pengenalan suara memerlukan koneksi internet pada sebagian perangkat.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          onError?.('Gagal mengenali suara. Silakan ulangi kembali.');
        }
      };

      rec.onend = () => {
        setListening(false);
        setInterim('');
      };

      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      onError?.('Tidak dapat mengaktifkan mikrofon saat ini.');
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        title={
          !supported
            ? 'Dikte suara belum didukung browser ini'
            : listening
              ? 'Hentikan rekaman suara'
              : 'Isi menggunakan suara (Bahasa Indonesia)'
        }
        aria-label={listening ? 'Hentikan dikte suara' : 'Mulai dikte suara'}
        className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
          listening
            ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
            : 'border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#141F1B] text-[#0F5C4D] dark:text-[#6EE7C8] hover:bg-[#E7F2EF] dark:hover:bg-[#18332B]'
        } ${!supported ? 'opacity-50' : ''}`}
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
        className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          listening
            ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
            : 'border-[#0F5C4D]/25 dark:border-[#6EE7C8]/30 bg-[#E7F2EF] dark:bg-[#18332B] text-[#0F5C4D] dark:text-[#6EE7C8] hover:bg-[#d7eae5] dark:hover:bg-[#1F4238]'
        } ${!supported ? 'opacity-55' : ''}`}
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
