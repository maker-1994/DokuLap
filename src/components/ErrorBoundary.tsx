import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan saat memuat aplikasi.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('DiLap-TiSu runtime error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F6FB] dark:bg-[#080D1B] text-[#0F172A] dark:text-[#EEF2F9] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F172A] border border-[#DDE4F0] dark:border-[#1E2B45] p-6 text-center shadow-lg space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF3EB] dark:bg-[#3A1D0B] text-[#EA580C] dark:text-[#FB923C] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold">Aplikasi gagal dimuat</h1>
              <p className="text-xs text-[#4E5D78] dark:text-[#94A3B8] leading-relaxed">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#173082] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
