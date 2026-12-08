import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Download,
  FileText,
  LayoutDashboard,
  LogOut,
  PanelLeft,
  Radar,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import type { NGUOIDUNG } from '../types/schema';
import { LABELS_NHOM_QUYEN } from '../types/schema';
import type { NavSection } from '../utils/navigation';

interface AppShellProps {
  currentUser: NGUOIDUNG;
  usedPkiToken: boolean;
  sections: NavSection[];
  activeScreen: string;
  onSelectScreen: (id: string) => void;
  onLogout: () => void;
  onExportBackup: () => void;
  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  onClearToast: () => void;
  children: React.ReactNode;
}

const ICONS = {
  home: LayoutDashboard,
  catalog: BookOpen,
  file: FileText,
  calc: Calculator,
  enroll: UserCheck,
  report: BarChart3,
  admin: Shield,
  isr: Radar,
};

export function AppShell({
  currentUser,
  usedPkiToken,
  sections,
  activeScreen,
  onSelectScreen,
  onLogout,
  onExportBackup,
  toast,
  onClearToast,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const current = sections.find((s) => s.items.some((i) => i.id === activeScreen))!;
  const item = current.items.find((i) => i.id === activeScreen)!;
  const [openKey, setOpenKey] = useState<string | null>(current.key);

  const select = (id: string) => {
    onSelectScreen(id);
    setOpenKey(id.split(':')[0]);
    setMobileOpen(false);
  };

  const sidebar = (narrow: boolean) => (
    <>
      <div className="h-16 shrink-0 px-4 border-b border-white/10 flex items-center">
        {narrow ? (
          <span className="mx-auto w-10 h-10 rounded-lg bg-white p-1 flex items-center justify-center">
            <img src="/logo-mta.png" alt="Logo Học viện KTQS" className="max-w-full max-h-full object-contain" />
          </span>
        ) : (
          <div className="min-w-0 flex items-center gap-3">
            <span className="w-11 h-11 shrink-0 rounded-lg bg-white p-1 flex items-center justify-center">
              <img src="/logo-mta.png" alt="Logo Học viện KTQS" className="max-w-full max-h-full object-contain" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">Học viện KTQS</div>
              <div className="text-[11px] text-slate-400 truncate">Quản lý tuyển sinh</div>
            </div>
          </div>
        )}
      </div>

      <nav aria-label="Thực đơn chính" className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {sections.map((section) => {
          const Icon = ICONS[section.icon];
          const single = section.items.length === 1;
          const open = !narrow && !single && openKey === section.key;
          return (
            <div key={section.key}>
              <button
                type="button"
                title={section.label}
                aria-expanded={single ? undefined : open}
                onClick={() => {
                  if (single || narrow) select(section.items[0].id);
                  else setOpenKey(open ? null : section.key);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] text-left cursor-pointer transition-colors ${
                  section.key === current.key ? 'bg-white/10 text-white font-semibold' : 'text-slate-300 hover:bg-white/5'
                } ${narrow ? 'justify-center' : ''}`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {!narrow && <span className="flex-1 truncate">{section.label}</span>}
                {!narrow && !single && (
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
                )}
              </button>
              {open && (
                <div className="mt-1 ml-5 pl-3 border-l border-white/10 space-y-0.5">
                  {section.items.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => select(child.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs cursor-pointer ${
                        child.id === activeScreen
                          ? 'bg-teal-600 text-white font-semibold'
                          : 'text-slate-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {child.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="p-2.5 border-t border-white/10 space-y-1">
        {currentUser.MaNhom === 'QUAN_TRI' && (
        <button
          type="button"
          title="Xuất dữ liệu JSON"
          onClick={onExportBackup}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 rounded-lg cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          {!narrow && <span>Xuất dữ liệu JSON</span>}
        </button>
        )}
        <button
          type="button"
          title="Đăng xuất"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 rounded-lg cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!narrow && <span>Đăng xuất</span>}
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside
        className={`no-print hidden lg:flex lg:flex-col shrink-0 bg-slate-900 text-white sticky top-0 h-screen ${
          collapsed ? 'w-[72px]' : 'w-72'
        }`}
      >
        {sidebar(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-slate-900 text-white flex flex-col h-full">
            {sidebar(false)}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Mở hoặc thu gọn thực đơn"
              onClick={() => (window.innerWidth < 1024 ? setMobileOpen(true) : setCollapsed(!collapsed))}
              className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <PanelLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 truncate">{current.label}</div>
              <h1 className="text-sm font-bold text-slate-900 truncate">{item.label}</h1>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:block text-right">
              <div className="text-xs font-semibold text-slate-900">{currentUser.HoTen}</div>
              <div className="text-[11px] text-slate-500">
                {LABELS_NHOM_QUYEN[currentUser.MaNhom]}
                {usedPkiToken ? ' · PKI' : ''}
              </div>
            </div>
            <div className="w-9 h-9 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center text-sm font-bold">
              {currentUser.HoTen.trim().split(' ').pop()?.charAt(0)}
            </div>
          </div>
        </header>

        {/* Inline Toast Banner */}
        {toast && (
          <div
            role="status"
            className={`px-6 py-2.5 text-xs font-medium flex items-center justify-between gap-3 border-b ${
              toast.type === 'error'
                ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                : toast.type === 'info'
                  ? 'bg-[#F1F5F9] text-[#0F766E] border-[#CBD5E1]'
                  : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={onClearToast}
              aria-label="Đóng thông báo"
              className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
