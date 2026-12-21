import React, { useCallback, useEffect, useState } from 'react';
import {
  Home,
  Plus,
  History,
  Building2,
  Settings,
  WifiOff,
  Loader2,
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
  saveSettings,
  upsertSchool,
  upsertVisit,
} from './lib/db';
import { useOnlineStatus } from './lib/pwa';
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
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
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
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const isOnline = useOnlineStatus();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0F1815' : '#0F5C4D');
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
      notify('error', `Gagal membaca penyimpanan lokal: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
    notify('success', `Data ${school.nama} berhasil disimpan.`);
  };

  const handleBulkImportSchools = async (list: School[]) => {
    const res = await bulkUpsertSchools(list);
    setSchools(await getAllSchools());
    return res;
  };

  const handleDeleteSchool = async (id: string) => {
    await deleteSchool(id);
    setSchools(await getAllSchools());
    notify('info', 'Data satuan dihapus dari perangkat.');
  };

  const handleSaveSettings = async (next: InspectorSettings) => {
    await saveSettings(next);
    setSettings(next);
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F4F7F5] dark:bg-[#090F0D] text-[#12201A] dark:text-[#EBF2EE] flex flex-col lg:flex-row transition-colors duration-200">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white dark:bg-[#0E1613] border-r border-[#E1E8E4] dark:border-[#1B2923] z-30 transition-colors">
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#E1E8E4] dark:border-[#1B2923]">
          <button
            type="button"
            onClick={() => setActiveTab('beranda')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <img src="/icon.svg" alt="" className="w-8 h-8 rounded-xl shrink-0 shadow-sm" />
            <span className="text-lg font-bold tracking-tight text-[#12201A] dark:text-white">
              DokuLap
            </span>
          </button>
        </div>

        <nav className="flex-1 p-3.5 space-y-1">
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
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-all duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-[#0F5C4D] dark:bg-[#16332A] text-white dark:text-[#6EE7C8] shadow-sm'
                    : 'text-[#52615B] dark:text-[#93A9A0] hover:bg-[#F1F5F3] dark:hover:bg-[#14201C] hover:text-[#12201A] dark:hover:text-white'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span>{item.id === 'kunjungan' ? 'Kunjungan Baru' : item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E1E8E4] dark:border-[#1B2923] space-y-3">
          {!isOnline && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#B45309] dark:text-[#FBBF24]">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Mode Offline Aktif</span>
            </div>
          )}
          <PWAInstallButton variant="card" />
          <p className="text-[11px] text-[#6B7A74] dark:text-[#789087] leading-relaxed">
            PAUD &amp; Nonformal · Penyimpanan lokal offline siap digunakan di lapangan.
          </p>
        </div>
      </aside>

      {/* Mobile Compact Top Header (56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/92 dark:bg-[#0E1613]/92 backdrop-blur-md border-b border-[#E1E8E4] dark:border-[#1B2923] flex items-center justify-between gap-3 transition-colors">
        <button
          type="button"
          onClick={() => setActiveTab('beranda')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <img src="/icon.svg" alt="" className="w-7 h-7 rounded-lg shrink-0" />
          <span className="text-base font-bold tracking-tight text-[#12201A] dark:text-white">
            DokuLap
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309] dark:text-[#FBBF24] whitespace-nowrap">
              <WifiOff className="w-3.5 h-3.5" />
              Offline
            </span>
          )}
          <PWAInstallButton variant="header" />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      {/* Main Content + Desktop Top Bar + Animated Footer */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-[calc(100vh-56px)] lg:min-h-screen pb-20 lg:pb-0">
        {/* Clean Desktop Top Bar */}
        <header className="hidden lg:flex sticky top-0 z-20 h-16 px-8 items-center justify-between gap-8 bg-[#F4F7F5]/85 dark:bg-[#090F0D]/85 backdrop-blur-md border-b border-[#E1E8E4]/80 dark:border-[#1B2923]/80">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-[#6B7A74] dark:text-[#7E948B] font-medium whitespace-nowrap">
              DokuLap
            </span>
            <span aria-hidden="true" className="text-[#B5C2BC] dark:text-[#33463E]">/</span>
            <span className="font-semibold text-[#12201A] dark:text-white truncate">
              {currentNav.title}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            {activeTab !== 'kunjungan' && (
              <button
                type="button"
                onClick={() => startNewVisit()}
                className="min-h-[40px] px-4 inline-flex items-center gap-1.5 rounded-full bg-[#0F5C4D] dark:bg-[#14806A] text-white text-xs font-semibold hover:bg-[#0B463B] dark:hover:bg-[#106B58] transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Kunjungan Baru</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
          {loading ? (
            <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 text-[#52615B] dark:text-[#96ABA2]">
              <Loader2 className="w-7 h-7 animate-spin text-[#0F5C4D] dark:text-[#6EE7C8]" />
              <p className="text-sm font-medium">Memuat data offline...</p>
            </div>
          ) : activeTab === 'beranda' ? (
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
        </main>

        {/* Application Footer with periodic H/V flip texts */}
        <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 border-t border-[#E1E8E4] dark:border-[#1B2923] flex items-center justify-between gap-4 text-xs text-[#52615B] dark:text-[#96ABA2]">
          <span className="footer-flip-hv font-semibold tracking-wide text-[#0F5C4D] dark:text-[#6EE7C8] whitespace-nowrap">
            Urip iku urup
          </span>
          <span className="footer-flip-hv-delayed font-semibold tracking-wide text-[#52615B] dark:text-[#A8BCB3] whitespace-nowrap">
            Figuran Only
          </span>
        </footer>
      </div>

      {/* Mobile Bottom Tab Bar with elevated center CTA */}
      <nav
        aria-label="Navigasi utama"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0E1613]/95 backdrop-blur-md border-t border-[#E1E8E4] dark:border-[#1B2923] pb-safe transition-colors"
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
                    className={`w-11 h-11 -mt-4 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 ring-4 ring-white dark:ring-[#0E1613] ${
                      active
                        ? 'bg-[#0B463B] dark:bg-[#10B981] text-white'
                        : 'bg-[#0F5C4D] dark:bg-[#147A66] text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span
                    className={`text-[10px] tracking-tight whitespace-nowrap ${
                      active
                        ? 'font-bold text-[#0F5C4D] dark:text-[#6EE7C8]'
                        : 'font-medium text-[#52615B] dark:text-[#96ABA2]'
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
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-[#0F5C4D] dark:text-[#6EE7C8]'
                    : 'text-[#52615B] dark:text-[#96ABA2]'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" />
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
          onNotify={notify}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
