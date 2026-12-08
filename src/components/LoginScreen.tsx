import React, { useEffect, useState } from 'react';
import { TraCuu } from './TraCuu';
import { AlertTriangle, KeyRound, Lock, ShieldCheck, Usb } from 'lucide-react';
import { DEMO_PASSWORDS } from '../data/seedData';
import type { LoginLockState, NGUOIDUNG } from '../types/schema';
import { LABELS_NHOM_QUYEN } from '../types/schema';
import { getRemainingLockSeconds, isLoginLocked, ROLE_PERMISSIONS } from '../utils/rbac';

interface LoginScreenProps {
  users: NGUOIDUNG[];
  lockState: LoginLockState;
  onLogin: (
    username: string,
    password: string,
    usePkiToken: boolean,
    pkiSerial?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUnlockDemo: () => void;
}

export function LoginScreen({
  users,
  lockState,
  onLogin,
  onUnlockDemo,
}: LoginScreenProps) {
  const [lookup, setLookup] = useState(false);
  const [username, setUsername] = useState('lanhdao_hdts');
  const [password, setPassword] = useState('Mta@2026');
  const [usePkiToken, setUsePkiToken] = useState(true);
  const [pkiSerial, setPkiSerial] = useState('PKI-BQP-2026-0001A9');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const locked = isLoginLocked(lockState, now);
  const remainingSec = getRemainingLockSeconds(lockState, now);

  useEffect(() => {
    if (!locked) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [locked]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const res = await onLogin(username, password, usePkiToken, usePkiToken ? pkiSerial : undefined);
    if (!res.ok && res.error) {
      setErrorMessage(res.error);
      setNow(Date.now());
    }
  };

  const handleQuickSelect = (user: NGUOIDUNG) => {
    setUsername(user.TenDangNhap);
    setPassword(DEMO_PASSWORDS[user.TenDangNhap] ?? 'Mta@2026');
    setPkiSerial(user.MaChungThu);
    setUsePkiToken(true);
    setErrorMessage(null);
  };

  const handleQuickLogin = async (user: NGUOIDUNG) => {
    setUsername(user.TenDangNhap);
    setPassword(DEMO_PASSWORDS[user.TenDangNhap] ?? 'Mta@2026');
    setPkiSerial(user.MaChungThu);
    setUsePkiToken(true);
    setErrorMessage(null);
    const res = await onLogin(
      user.TenDangNhap,
      DEMO_PASSWORDS[user.TenDangNhap] ?? 'Mta@2026',
      true,
      user.MaChungThu
    );
    if (!res.ok && res.error) {
      setErrorMessage(res.error);
      setNow(Date.now());
    }
  };

  if (lookup) return <TraCuu onBack={() => setLookup(false)} />;

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col">
      {/* Formal Institutional Top Banner */}
      <header className="bg-[#0F766E] text-white border-b border-[#115E59]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="w-14 h-14 shrink-0 rounded-lg bg-white p-1.5 flex items-center justify-center">
              <img src="/logo-mta.png" alt="Logo Học viện KTQS" className="max-w-full max-h-full object-contain" />
            </span>
            <div>
              <p className="text-xs font-medium text-[#D6B975] tracking-wide">
                Bộ Quốc phòng · Hội đồng Tuyển sinh Quân sự
              </p>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-snug">
                Học viện Kỹ thuật Quân sự — Quản lý hồ sơ tuyển sinh
              </h1>
            </div>
          </div>
          <div className="hidden md:block text-right text-xs text-[#CBD5E1] shrink-0">
            <div>Vận hành trên mạng nội bộ</div>
            <div className="font-mono text-[#E2E8F0]">CSDL SQL Server · Nhật ký SHA-256</div>
          </div>
          <button
            type="button"
            onClick={() => setLookup(true)}
            className="shrink-0 px-3 py-2 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg cursor-pointer"
          >
            Thí sinh tra cứu kết quả
          </button>
        </div>
      </header>

      {/* Main Split Login Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Login Form */}
        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8">
          <div className="pb-5 mb-6 border-b border-[#E2E8F0]">
            <h2 className="text-xl font-bold text-[#0F172A]">Đăng nhập</h2>
          </div>

          {locked && (
            <div
              role="alert"
              className="mb-5 p-4 bg-[#FEF2F2] border border-[#FECACA] rounded text-sm text-[#991B1B]"
            >
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 mt-0.5 shrink-0 text-[#B91C1C]" />
                <div className="space-y-2">
                  <p className="font-semibold">
                    Đăng nhập bị khóa tạm thời ({remainingSec} giây)
                  </p>
                  <p className="text-xs leading-relaxed">
                    Hệ thống ghi nhận 5 lần nhập sai thông tin liên tiếp. Tài khoản được tự động
                    bảo vệ trong 120 giây theo quy chế an toàn thông tin.
                  </p>
                  <button
                    type="button"
                    onClick={onUnlockDemo}
                    className="text-xs font-medium underline text-[#7F1D1D] hover:text-[#450A0A]"
                  >
                    Đặt lại bộ đếm khóa (dành cho kiểm thử bảo vệ đồ án)
                  </button>
                </div>
              </div>
            </div>
          )}

          {errorMessage && !locked && (
            <div
              role="alert"
              className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded text-sm text-[#991B1B] flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#B91C1C]" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-sm font-medium text-[#1E293B] mb-1.5"
              >
                Tên đăng nhập
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={locked}
                required
                placeholder="Nhập tên đăng nhập cán bộ..."
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded text-[#0F172A] focus:outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-[#1E293B] mb-1.5"
              >
                Mật khẩu
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={locked}
                required
                placeholder="Nhập mật khẩu..."
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded text-[#0F172A] focus:outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
              />
            </div>

            {/* Simulated PKI Digital Certificate Token Option */}
            <div className="p-3.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={usePkiToken}
                  onChange={(e) => setUsePkiToken(e.target.checked)}
                  disabled={locked}
                  className="mt-0.5 w-4 h-4 accent-[#0F766E] rounded border-[#94A3B8]"
                />
                <span className="text-sm text-[#0F172A] min-w-0">
                  <span className="font-semibold inline-flex items-center gap-1.5">
                    <Usb className="w-4 h-4 text-[#0F766E] shrink-0" />
                    <span>Dùng chứng thư số (Token PKI)</span>
                  </span>
                </span>
              </label>

              {usePkiToken && (
                <div>
                  <label
                    htmlFor="login-pki"
                    className="block text-xs font-medium text-[#475569] mb-1"
                  >
                    Số serial chứng thư số
                  </label>
                  <input
                    id="login-pki"
                    type="text"
                    value={pkiSerial}
                    onChange={(e) => setPkiSerial(e.target.value)}
                    disabled={locked}
                    className="w-full h-9 px-2.5 font-mono text-xs bg-white border border-[#CBD5E1] rounded text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-[#64748B] pt-1">
              <span>Số lần nhập sai liên tiếp:</span>
              <span className="font-mono font-semibold tabular-nums text-[#1E293B]">
                {lockState.failedAttempts} / 5
              </span>
            </div>

            <button
              type="submit"
              disabled={locked}
              className="w-full h-11 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold rounded transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>Đăng nhập hệ thống</span>
            </button>
          </form>
        </section>

        {/* Right: Quick Demo Accounts for 5 RBAC Groups */}
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8">
          <div className="pb-5 mb-5 border-b border-[#E2E8F0] flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">
                Tài khoản demo
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Mật khẩu chung:{' '}
                <code className="font-mono font-semibold text-[#0F766E]">Mta@2026</code>
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {users.slice(0, 5).map((user) => {
              const roleMeta = ROLE_PERMISSIONS[user.MaNhom];
              return (
                <div
                  key={user.MaND}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#0F766E] leading-snug">
                      {LABELS_NHOM_QUYEN[user.MaNhom]}
                    </div>
                    <div className="text-xs font-semibold text-[#1E293B] mt-0.5">
                      {user.HoTen}
                    </div>
                    <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                      {roleMeta.description}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#475569]">
                      <span>TK: {user.TenDangNhap}</span>
                      <span aria-hidden="true">/</span>
                      <span>PKI: {user.MaChungThu}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickSelect(user)}
                      disabled={locked}
                      className="px-3 py-2 text-xs font-medium text-[#0F766E] bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Điền thông tin
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickLogin(user)}
                      disabled={locked}
                      className="px-3 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Vào ngay
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 pt-5 border-t border-[#E2E8F0] flex items-start gap-2.5 text-xs text-[#475569]">
            <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Mọi thao tác đều được ghi nhật ký có mã băm chống sửa.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
