'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  X,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  LogOut,
  Flame,
  Bike,
} from 'lucide-react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';

export const AuthModal: React.FC = () => {
  const {
    showAuthModal,
    setShowAuthModal,
    currentUser,
    isLoggedIn,
    signInWithPassword,
    signUpWithEmail,
    logout,
  } = useBrewSpace();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClose = useCallback(() => {
    if (isClosing || !showAuthModal) return;
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setShowAuthModal(false);
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 180);
  }, [isClosing, showAuthModal, setShowAuthModal]);

  useEffect(() => {
    if (!showAuthModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAuthModal, handleClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!showAuthModal) return null;

  const maskEmail = (em: string) => {
    const parts = em.split('@');
    if (parts.length !== 2) return em;
    const [usr, domain] = parts;
    if (usr.length <= 4) return `${usr[0]}••••@${domain}`;
    return `${usr.slice(0, 3)}••••••${usr.slice(-2)}@${domain}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim() || !password) return;

    setLoading(true);
    try {
      if (authMode === 'login') {
        const res = await signInWithPassword(email, password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Email atau password tidak sesuai.');
        }
      } else {
        const res = await signUpWithEmail(fullName || email.split('@')[0], email, password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Pendaftaran gagal.');
        } else if (res.needsEmailConfirmation) {
          setInfoMsg(
            'Akun berhasil dibuat. Periksa kotak masuk email Anda untuk konfirmasi sebelum masuk.',
          );
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const isAdmin =
    currentUser?.role === 'admin' || currentUser?.role === 'owner';
  const isDelivery = currentUser?.role === 'delivery' || isAdmin;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ptw-auth-modal-title"
      className={`fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#160C07]/55 backdrop-blur-md select-none p-0 md:p-4 ${
        isClosing ? 'ptw-backdrop-out' : 'ptw-backdrop-in'
      }`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-[420px] bg-[#FAF7F2] rounded-t-[28px] md:rounded-[28px] max-h-[92vh] flex flex-col overflow-hidden ptw-surface-modal ${
          isClosing
            ? 'ptw-sheet-out md:ptw-modal-out'
            : 'ptw-sheet-in md:ptw-modal-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden">
          <div className="w-12 h-1 bg-[#D9CEC5] rounded-full" />
        </div>

        <div className="px-6 py-4 flex items-center justify-between border-b border-[#ECE4DA] bg-white/85 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#26160F] text-[#FDB882] flex items-center justify-center font-serif text-sm font-bold shadow-xs">
              P
            </div>
            <div>
              <h3
                id="ptw-auth-modal-title"
                className="font-serif text-[17px] font-bold text-[#26160F] leading-tight"
              >
                {isLoggedIn
                  ? 'Akun Patawi Coffee'
                  : authMode === 'login'
                    ? 'Masuk ke Akun'
                    : 'Daftar Akun Baru'}
              </h3>
              <p className="text-[11px] text-[#75645C]">
                {isLoggedIn
                  ? 'Terhubung dengan autentikasi Supabase'
                  : 'Akses harga member & lacak pesanan'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#5C4D46] hover:text-[#26160F] flex items-center justify-center cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto overscroll-contain space-y-4 no-scrollbar">
          {isLoggedIn && currentUser ? (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-[12px] depth-card space-y-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#C86826] bg-[#FAF7F2] shrink-0">
                    <img
                      src={currentUser.avatarUrl || '/assets/9e21e.png'}
                      alt={currentUser.fullName || currentUser.email}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-serif text-[17px] font-bold text-[#26160F] truncate">
                        {currentUser.fullName || currentUser.email.split('@')[0]}
                      </h4>
                      <Sparkles className="w-3.5 h-3.5 text-[#C86826] shrink-0" />
                    </div>
                    <p className="text-xs text-[#75645C] font-mono tracking-tight truncate">
                      {currentUser.role === 'customer'
                        ? maskEmail(currentUser.email)
                        : currentUser.email}
                    </p>
                    <span className="inline-flex items-center gap-1 mt-1 text-[10.5px] font-bold bg-[#FDF3EB] text-[#865225] px-2.5 py-0.5 rounded-full border border-[#FDB882]/40">
                      {(currentUser.loyaltyPoints ?? 0).toLocaleString('id-ID')}{' '}
                      Poin • {currentUser.memberTier}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F4EFE9] flex items-center justify-between text-xs text-[#5C4D46]">
                  <span>Peran Akun (Database):</span>
                  <span className="font-bold uppercase tracking-wider text-[#26160F] bg-[#FAF7F2] px-2.5 py-0.5 rounded-md border border-[#ECE4DA]">
                    {currentUser.role}
                  </span>
                </div>
              </div>

              {(isAdmin || isDelivery) && (
                <div className="space-y-2">
                  {isAdmin && (
                    <Link
                      href="/admin"
                      onClick={handleClose}
                      className="min-h-[44px] w-full ptw-btn-espresso rounded-full px-4 py-3 text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <Flame className="w-4 h-4" /> Masuk ke Konsol Admin
                    </Link>
                  )}
                  {isDelivery && (
                    <Link
                      href="/delivery"
                      onClick={handleClose}
                      className="min-h-[44px] w-full bg-[#865225] hover:bg-[#6E421D] text-white rounded-full px-4 py-3 text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all active:scale-[0.96]"
                    >
                      <Bike className="w-4 h-4 text-[#FDB882]" /> Masuk ke Portal Kurir DO
                    </Link>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => void logout()}
                className="min-h-[44px] w-full bg-white hover:bg-red-50 text-red-600 border border-red-200 rounded-full py-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Keluar dari Akun
              </button>
            </div>
          ) : (
            <>
              <div className="bg-[#EFE8E0] p-1 rounded-[16px] grid grid-cols-2 gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] rounded-[12px] font-bold transition-all cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-[#26160F] text-white shadow-xs'
                      : 'text-[#5C4D46]'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] rounded-[12px] font-bold transition-all cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-[#26160F] text-white shadow-xs'
                      : 'text-[#5C4D46]'
                  }`}
                >
                  Daftar Baru
                </button>
              </div>

              {errorMsg && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3">
                  {errorMsg}
                </div>
              )}
              {infoMsg && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl p-3">
                  {infoMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                {authMode === 'register' && (
                  <div>
                    <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                      Nama Lengkap
                    </label>
                    <div className="flex items-center gap-2 bg-white border border-[#ECE4DA] rounded-[12px] px-3 min-h-[44px]">
                      <User className="w-4 h-4 text-[#865225]" />
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nama lengkap Anda"
                        required
                        className="w-full bg-transparent text-xs text-[#26160F] focus:outline-hidden"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                    Email
                  </label>
                  <div className="flex items-center gap-2 bg-white border border-[#ECE4DA] rounded-[12px] px-3 min-h-[44px]">
                    <Mail className="w-4 h-4 text-[#865225]" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      required
                      className="w-full bg-transparent text-xs text-[#26160F] focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                    Password
                  </label>
                  <div className="flex items-center gap-2 bg-white border border-[#ECE4DA] rounded-[12px] px-3 min-h-[44px]">
                    <Lock className="w-4 h-4 text-[#865225]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      required
                      className="w-full bg-transparent text-xs text-[#26160F] focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="text-[#75645C] hover:text-[#26160F] cursor-pointer"
                      aria-label="Tampilkan Password"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] ptw-btn-espresso py-3 rounded-full font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>
                    {loading
                      ? 'Memproses...'
                      : authMode === 'login'
                        ? 'Masuk Sekarang'
                        : 'Buat Akun Baru'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#FDB882]" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
