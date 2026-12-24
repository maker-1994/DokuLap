import React, { useCallback, useEffect, useState } from 'react';
import {
  Home,
  Plus,
  History,
  Building2,
  Settings,
  WifiOff,
  Loader2,
  ArrowUp,
} from 'lucide-react';
import type { ActiveTab, InspectorSettings, School, VisitRecord, VisitType } from './types';
import {
  bulkUpsertSchools,
  DEFAULT_SETTINGS,
  deleteSchool,
  deleteVisit,
  getAllSchools,
  getAllVisits,
  getSettings,
  requestPersistentStorage,
  saveSettings,
  upsertSchool,
  upsertVisit,
} from './lib/db';
import { useOnlineStatus } from './lib/pwa';
import {
  archiveVisitToDrive,
  isCloudConfigured,
  loadCloudConfig,
  queueSchoolDelete,
  syncSchoolsWithSheets,
} from './lib/cloudSync';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ThemeToggle } from './components/ThemeToggle';
import { Toast, type ToastMessage } from './components/Toast';
import { SchoolModal } from './components/SchoolModal';
import { VisitDetailModal } from './components/VisitDetailModal';
import { HomeView } from './views/HomeView';
import { VisitFormView } from './views/VisitFormView';
import { SchoolsView } from './views/SchoolsView';
import { HistoryView } from './views/HistoryView';
import { SettingsView } from './views/SettingsView';

const NAV_ITEMS: { id: ActiveTab; label: string; title: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'beranda', label: 'Beranda', title: 'Ringkasan & Dasbor Kunjungan', icon: Home },
  { id: 'sekolah', label: 'Sekolah', title: 'Data Satuan Pendidikan PAUD & Nonformal', icon: Building2 },
  { id: 'kunjungan', label: 'Catat', title: 'Dokumentasi Kunjungan Lapangan', icon: Plus },
  { id: 'riwayat', label: 'Laporan', title: 'Riwayat & Ekspor Laporan PDF', icon: History },
  { id: 'pengaturan', label: 'Setelan', title: 'Pengaturan & Format Laporan Dinas', icon: Settings },
];

const THEME_STORAGE_KEY = 'dokulap-theme';

function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
  try {
    return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<ActiveTab>('beranda');
  const [schools, setSchools] = useState<School[]>([]);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [settings, setSettings] = useState<InspectorSettings>(DEFAULT_SETTINGS);

  const [editingVisit, setEditingVisit] = useState<VisitRecord | null>(null);
  const [presetVisitType, setPresetVisitType] = useState<VisitType | undefined>(undefined);
  const [presetSchool, setPresetSchool] = useState<School | null>(null);
  const [formKey, setFormKey] = useState(0);

  const [selectedVisit, setSelectedVisit] = useState<VisitRecord | null>(null);
  const [schoolModalOpen, setSchoolModalOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<School | null>(null);
  const [newlyAddedSchool, setNewlyAddedSchool] = useState<School | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showBackTop, setShowBackTop] = useState(false);

  const isOnline = useOnlineStatus();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        const y = window.scrollY || 0;
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        setScrollProgress(Math.min(100, Math.max(0, (y / max) * 100)));
        setShowBackTop(y > 420);
        rafId = null;
      });
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    try {
      const root = document.documentElement;
      if (theme === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', theme === 'dark' ? '#0B1329' : '#1E40AF');
      }
    } catch {
      // Ignore DOM update errors in restricted contexts
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors in restricted browser contexts
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    setToast({ id: `${Date.now()}`, type, text });
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [sList, vList, st] = await Promise.all([
        getAllSchools(),
        getAllVisits(),
        getSettings(),
      ]);
      setSchools(sList);
      setVisits(vList);
      setSettings(st);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      notify('error', `Gagal membaca penyimpanan lokal: ${message}`);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
    void requestPersistentStorage();
  }, [loadAll]);

  const handleSyncSheets = useCallback(
    async (silent = false) => {
      try {
        const res = await syncSchoolsWithSheets();
        setSchools(await getAllSchools());
        if (!silent) {
          notify(
            'success',
            `Sinkron Database selesai: ${res.pulled} ditarik, ${res.pushed} dikirim, ${res.deleted} dihapus.`
          );
        }
      } catch (err) {
        if (!silent) {
          notify('error', err instanceof Error ? err.message : String(err));
        }
      }
    },
    [notify]
  );

  // Auto-sync master satuan pendidikan when online & configured
  useEffect(() => {
    if (!isOnline || loading) return;
    const cfg = loadCloudConfig();
    if (cfg.autoSyncSchools && isCloudConfigured(cfg)) {
      void handleSyncSheets(true);
    }
  }, [isOnline, loading, handleSyncSheets]);

  const startNewVisit = (type?: VisitType, school?: School | null) => {
    setEditingVisit(null);
    setPresetVisitType(type);
    setPresetSchool(school ?? null);
    setFormKey((k) => k + 1);
    setActiveTab('kunjungan');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditVisit = (visit: VisitRecord) => {
    setSelectedVisit(null);
    setEditingVisit(visit);
    setPresetVisitType(visit.jenisKunjungan);
    setPresetSchool(visit.schoolSnapshot);
    setFormKey((k) => k + 1);
    setActiveTab('kunjungan');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleArchiveVisit = async (visit: VisitRecord) => {
    try {
      const archiveInfo = await archiveVisitToDrive(visit, settings);
      const updatedVisit: VisitRecord = { ...visit, cloudArchive: archiveInfo };
      setVisits(await getAllVisits());
      setSelectedVisit((prev) => (prev && prev.id === visit.id ? updatedVisit : prev));
      setEditingVisit((prev) => (prev && prev.id === visit.id ? updatedVisit : prev));
      notify(
        'success',
        `PDF & ${archiveInfo.uploadedPhotos} foto berhasil diarsipkan ke Google Drive.`
      );
    } catch (err) {
      notify('error', `Gagal arsip ke Drive: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleSaveVisit = async (visit: VisitRecord, silent = false) => {
    await upsertVisit(visit);
    const updated = await getAllVisits();
    setVisits(updated);
    if (!silent) {
      notify(
        'success',
        visit.status === 'selesai'
          ? `Laporan ${visit.schoolSnapshot.nama} berhasil disimpan.`
          : `Draft kunjungan ${visit.schoolSnapshot.nama} tersimpan.`
      );
      if (visit.status === 'selesai') {
        setEditingVisit(visit);
        const cfg = loadCloudConfig();
        if (isOnline && cfg.autoArchiveOnFinish && isCloudConfigured(cfg)) {
          void handleArchiveVisit(visit);
        }
      }
    }
  };

  const handleDeleteVisit = async (id: string) => {
    await deleteVisit(id);
    setVisits(await getAllVisits());
    setSelectedVisit(null);
    notify('info', 'Laporan kunjungan telah dihapus.');
  };

  const handleSaveSchool = async (school: School) => {
    await upsertSchool(school);
    setSchools(await getAllSchools());
    setSchoolModalOpen(false);
    setEditingSchool(null);
    if (activeTab === 'kunjungan') {
      setNewlyAddedSchool(school);
    }
    notify('success', `Data ${school.nama} berhasil disimpan.`);
    const cfg = loadCloudConfig();
    if (isOnline && cfg.autoSyncSchools && isCloudConfigured(cfg)) {
      void handleSyncSheets(true);
    }
  };

  const handleBulkImportSchools = async (list: School[]) => {
    const res = await bulkUpsertSchools(list);
    setSchools(await getAllSchools());
    const cfg = loadCloudConfig();
    if (isOnline && cfg.autoSyncSchools && isCloudConfigured(cfg)) {
      void handleSyncSheets(true);
    }
    return res;
  };

  const handleDeleteSchool = async (id: string) => {
    const target = schools.find((s) => s.id === id);
    if (target) {
      queueSchoolDelete(target);
    }
    await deleteSchool(id);
    setSchools(await getAllSchools());
    notify('info', 'Data satuan dihapus dari perangkat.');
    const cfg = loadCloudConfig();
    if (isOnline && cfg.autoSyncSchools && isCloudConfigured(cfg)) {
      void handleSyncSheets(true);
    }
  };

  const handleSaveSettings = async (next: InspectorSettings) => {
    await saveSettings(next);
    setSettings(next);
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="relative min-h-screen bg-[#F4F6FB] dark:bg-[#080D1B] text-[#0F172A] dark:text-[#EEF2F9] flex flex-col lg:flex-row transition-colors duration-300 overflow-x-clip">
      {/* Ultra-slim Scroll Progress Indicator */}
      <div aria-hidden="true" className="no-print fixed top-0 left-0 right-0 h-[2.5px] z-50 pointer-events-none">
        <div
          className="h-full bg-gradient-to-r from-[#1E40AF] via-[#2563EB] to-[#EA580C] transition-[width] duration-100 ease-out"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Subtle Ambient Royal Blue & Orange Aurora Background */}
      <div aria-hidden="true" className="no-print pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="anim-aurora-a absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-[#2563EB]/10 dark:bg-[#2563EB]/16 blur-3xl" />
        <div className="anim-aurora-b absolute top-1/3 -right-28 w-[380px] h-[380px] rounded-full bg-[#EA580C]/9 dark:bg-[#EA580C]/14 blur-3xl" />
      </div>

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white/95 dark:bg-[#0D1528]/95 backdrop-blur-md border-r border-[#DDE4F0] dark:border-[#1E2B45] z-30 transition-colors">
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#DDE4F0] dark:border-[#1E2B45]">
          <button
            type="button"
            onClick={() => setActiveTab('beranda')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group"
          >
            <img
              src="./icon.svg"
              alt=""
              className="w-8 h-8 rounded-xl shrink-0 shadow-sm transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
            />
            <span className="text-lg font-bold tracking-tight text-[#0F172A] dark:text-white">
              DiLap-<span className="text-[#EA580C] dark:text-[#FB923C]">TiSu</span>
            </span>
          </button>
        </div>

        <nav className="flex-1 p-3.5 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'kunjungan' && activeTab !== 'kunjungan') {
                    startNewVisit();
                  } else {
                    setActiveTab(item.id);
                    window.scrollTo({ top: 0 });
                  }
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-all duration-150 whitespace-nowrap active:scale-[0.98] ${
                  active
                    ? 'bg-gradient-to-r from-[#1E40AF] to-[#2563EB] dark:from-[#1D4ED8] dark:to-[#EA580C]/85 text-white shadow-sm'
                    : 'text-[#4E5D78] dark:text-[#94A3B8] hover:bg-[#EEF3FF] dark:hover:bg-[#152038] hover:text-[#1E40AF] dark:hover:text-[#93C5FD]'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#FED7AA]' : ''}`} />
                <span>{item.id === 'kunjungan' ? 'Kunjungan Baru' : item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#DDE4F0] dark:border-[#1E2B45] space-y-3">
          {!isOnline && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#EA580C] dark:text-[#FB923C]">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Mode Offline Aktif</span>
            </div>
          )}
          <PWAInstallButton variant="card" onNotify={notify} />
          <p className="text-[11px] text-[#64748B] dark:text-[#7C8DA8] leading-relaxed">
            PAUD &amp; Nonformal · Penyimpanan lokal offline siap digunakan di lapangan.
          </p>
        </div>
      </aside>

      {/* Mobile Compact Top Header (56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-3.5 bg-white/92 dark:bg-[#0D1528]/92 backdrop-blur-md border-b border-[#DDE4F0] dark:border-[#1E2B45] flex items-center justify-between gap-2 transition-colors">
        <button
          type="button"
          onClick={() => setActiveTab('beranda')}
          className="flex items-center gap-2 min-w-0 text-left"
        >
          <img src="./icon.svg" alt="" className="w-7 h-7 rounded-lg shrink-0" />
          <span className="min-w-0 flex flex-col items-start leading-none">
            <span className="text-sm font-bold tracking-tight text-[#0F172A] dark:text-white whitespace-nowrap">
              DiLap-<span className="text-[#EA580C] dark:text-[#FB923C]">TiSu</span>
            </span>
            <span className="header-acronym-wrap mt-0.5 max-w-full">
              <span className="header-acronym-text header-acronym-text-mobile truncate">
                Dokumentasi Lapangan Tiap Sudut
              </span>
            </span>
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EA580C] dark:text-[#FB923C] whitespace-nowrap">
              <WifiOff className="w-3.5 h-3.5" />
              Offline
            </span>
          )}
          <PWAInstallButton variant="header" onNotify={notify} />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      {/* Main Content + Desktop Top Bar + Animated Footer */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-h-[calc(100vh-56px)] lg:min-h-screen pb-20 lg:pb-0">
        {/* Clean Desktop Top Bar */}
        <header className="hidden lg:flex sticky top-0 z-20 h-16 px-8 items-center justify-between gap-8 bg-[#F4F6FB]/85 dark:bg-[#080D1B]/85 backdrop-blur-md border-b border-[#DDE4F0]/80 dark:border-[#1E2B45]/80">
          <div className="flex items-center gap-2.5 text-sm min-w-0">
            <span className="text-[#1E40AF] dark:text-[#60A5FA] font-bold whitespace-nowrap">
              DiLap-<span className="text-[#EA580C] dark:text-[#FB923C]">TiSu</span>
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">•</span>
            <span className="header-acronym-wrap header-acronym-underline min-w-0">
              <span className="header-acronym-dot" aria-hidden="true" />
              <span className="header-acronym-text truncate">
                Dokumentasi Lapangan Tiap Sudut
              </span>
            </span>
            <span aria-hidden="true" className="text-[#EA580C] dark:text-[#FB923C] font-bold">/</span>
            <span className="font-semibold text-[#0F172A] dark:text-white whitespace-nowrap shrink-0">
              {currentNav.title}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            {activeTab !== 'kunjungan' && (
              <button
                type="button"
                onClick={() => startNewVisit()}
                className="anim-btn-sheen min-h-[40px] px-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold hover:from-[#C2410C] hover:to-[#EA580C] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Kunjungan Baru</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
          {loading ? (
            <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 text-[#4E5D78] dark:text-[#94A3B8]">
              <Loader2 className="w-7 h-7 animate-spin text-[#1E40AF] dark:text-[#FB923C]" />
              <p className="text-sm font-medium">Memuat data offline...</p>
            </div>
          ) : (
            <div key={activeTab} className="anim-tab-enter">
              {activeTab === 'beranda' ? (
                <HomeView
                  schools={schools}
                  visits={visits}
                  inspectorName={settings.namaPetugas}
                  onStartVisit={(type) => startNewVisit(type)}
                  onOpenSchools={() => setActiveTab('sekolah')}
                  onOpenHistory={() => setActiveTab('riwayat')}
                  onSelectVisit={setSelectedVisit}
                />
              ) : activeTab === 'kunjungan' ? (
                <VisitFormView
                  key={formKey}
                  schools={schools}
                  settings={settings}
                  editingVisit={editingVisit}
                  presetType={presetVisitType}
                  presetSchool={presetSchool}
                  newlyAddedSchool={newlyAddedSchool}
                  onConsumeNewSchool={() => setNewlyAddedSchool(null)}
                  onSaveVisit={handleSaveVisit}
                  onOpenAddSchool={() => {
                    setEditingSchool(null);
                    setSchoolModalOpen(true);
                  }}
                  onCancel={() => {
                    setEditingVisit(null);
                    setActiveTab('beranda');
                  }}
                  onNotify={notify}
                />
              ) : activeTab === 'riwayat' ? (
                <HistoryView
                  visits={visits}
                  settings={settings}
                  onSelectVisit={setSelectedVisit}
                  onStartVisit={() => startNewVisit()}
                  onNotify={notify}
                />
              ) : activeTab === 'sekolah' ? (
                <SchoolsView
                  schools={schools}
                  onBulkImport={handleBulkImportSchools}
                  onAddSchool={() => {
                    setEditingSchool(null);
                    setSchoolModalOpen(true);
                  }}
                  onEditSchool={(s) => {
                    setEditingSchool(s);
                    setSchoolModalOpen(true);
                  }}
                  onDeleteSchool={handleDeleteSchool}
                  onStartVisitForSchool={(s) => startNewVisit(undefined, s)}
                  onSyncSheets={() => handleSyncSheets(false)}
                  onOpenSettings={() => setActiveTab('pengaturan')}
                  onNotify={notify}
                />
              ) : (
                <SettingsView
                  settings={settings}
                  theme={theme}
                  onToggleTheme={toggleTheme}
                  onSaveSettings={handleSaveSettings}
                  onAfterRestore={loadAll}
                  onNotify={notify}
                />
              )}
            </div>
          )}
        </main>

        {/* Application Footer */}
        <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-2.5 border-t border-[#DDE4F0] dark:border-[#1E2B45] flex items-center justify-start">
          <span className="footer-creator-badge" aria-label="Created by Yanto">
            <span className="footer-creator-dot" aria-hidden="true" />
            <span className="footer-creator-text">Created by Yanto</span>
          </span>
        </footer>
      </div>

      {/* Mobile Bottom Tab Bar with elevated Royal Blue → Orange center CTA */}
      <nav
        aria-label="Navigasi utama"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0D1528]/95 backdrop-blur-md border-t border-[#DDE4F0] dark:border-[#1E2B45] pb-safe transition-colors"
      >
        <div className="grid grid-cols-5 h-16 items-center px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isCenter = item.id === 'kunjungan';

            if (isCenter) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (activeTab !== 'kunjungan') startNewVisit();
                  }}
                  aria-label="Mulai kunjungan baru"
                  className="flex flex-col items-center justify-center gap-0.5 min-h-[44px]"
                >
                  <span
                    className={`anim-fab-float w-11 h-11 -mt-4 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-90 ring-4 ring-white dark:ring-[#0D1528] bg-gradient-to-br from-[#1E40AF] via-[#2563EB] to-[#EA580C] text-white ${
                      active ? 'scale-105' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span
                    className={`text-[10px] tracking-tight whitespace-nowrap ${
                      active
                        ? 'font-bold text-[#EA580C] dark:text-[#FB923C]'
                        : 'font-medium text-[#4E5D78] dark:text-[#94A3B8]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0 });
                }}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 ${
                  active
                    ? 'text-[#1E40AF] dark:text-[#60A5FA]'
                    : 'text-[#4E5D78] dark:text-[#94A3B8]'
                }`}
              >
                {active && (
                  <span className="anim-bar-x absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-gradient-to-r from-[#1E40AF] to-[#EA580C]" />
                )}
                <Icon className={`w-[21px] h-[21px] transition-transform duration-200 ${active ? 'scale-110' : ''}`} />
                <span className={`text-[10px] tracking-tight whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Toast */}
      {schoolModalOpen && (
        <SchoolModal
          initial={editingSchool}
          onSave={handleSaveSchool}
          onClose={() => {
            setSchoolModalOpen(false);
            setEditingSchool(null);
          }}
        />
      )}

      {selectedVisit && (
        <VisitDetailModal
          visit={selectedVisit}
          settings={settings}
          onClose={() => setSelectedVisit(null)}
          onEdit={handleEditVisit}
          onDelete={handleDeleteVisit}
          onArchiveDrive={handleArchiveVisit}
          onOpenSettings={() => setActiveTab('pengaturan')}
          onNotify={notify}
        />
      )}

      {showBackTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Kembali ke atas"
          className="no-print anim-backtop-in fixed bottom-24 lg:bottom-6 right-4 lg:right-6 z-30 h-11 w-11 rounded-full bg-white/95 dark:bg-[#0F172A]/95 text-[#1E40AF] dark:text-[#60A5FA] border border-[#DDE4F0] dark:border-[#243761] shadow-lg backdrop-blur-md flex items-center justify-center hover:bg-[#1E40AF] hover:text-white dark:hover:bg-[#2563EB] dark:hover:text-white hover:-translate-y-0.5 active:scale-95 transition-all"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
