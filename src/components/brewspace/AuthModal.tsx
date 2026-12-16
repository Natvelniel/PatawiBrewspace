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
      className={`fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#1E1916]/45 backdrop-blur-md select-none p-0 md:p-4 ${
        isClosing ? 'ptw-backdrop-out' : 'ptw-backdrop-in'
      }`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-[420px] bg-[#FCFBF8] rounded-t-3xl md:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden ptw-surface-modal ${
          isClosing
            ? 'ptw-sheet-out md:ptw-modal-out'
            : 'ptw-sheet-in md:ptw-modal-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden">
          <div className="w-12 h-1 bg-[#D8D0C4] rounded-full" />
        </div>

        <div className="px-6 py-4 flex items-center justify-between border-b border-[#E5DFD5] bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1E1916] text-[#FCFBF8] flex items-center justify-center font-serif text-sm font-bold">
              P
            </div>
            <div>
              <h3
                id="ptw-auth-modal-title"
                className="font-serif text-[17px] font-bold text-[#1E1916] leading-tight"
              >
                {isLoggedIn
                  ? 'Akun Patawi Coffee'
                  : authMode === 'login'
                    ? 'Masuk ke Akun'
                    : 'Daftar Akun Baru'}
              </h3>
              <p className="text-[11px] text-[#6E645E]">
                {isLoggedIn
                  ? 'Terhubung dengan autentikasi Supabase'
                  : 'Akses harga member & lacak pesanan'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#6E645E] hover:text-[#1E1916] flex items-center justify-center cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto overscroll-contain space-y-5 no-scrollbar">
          {isLoggedIn && currentUser ? (
            <div className="space-y-4">
              <div className="bg-white p-4.5 rounded-2xl depth-card space-y-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-full overflow-hidden border border-[#E5DFD5] bg-[#F5F0E7] shrink-0">
                    <img
                      src={currentUser.avatarUrl || '/assets/9e21e.png'}
                      alt={currentUser.fullName || currentUser.email}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-serif text-[17px] font-bold text-[#1E1916] truncate">
                      {currentUser.fullName || currentUser.email.split('@')[0]}
                    </h4>
                    <p className="text-xs text-[#6E645E] font-mono tracking-tight truncate">
                      {currentUser.role === 'customer'
                        ? maskEmail(currentUser.email)
                        : currentUser.email}
                    </p>
                    <span className="inline-flex items-center gap-1 mt-1 text-[10.5px] font-semibold bg-[#F3EFE8] text-[#B85D2B] px-2.5 py-0.5 rounded-lg border border-[#E5DFD5]">
                      {(currentUser.loyaltyPoints ?? 0).toLocaleString('id-ID')}{' '}
                      Poin • {currentUser.memberTier}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#EFEAE1] flex items-center justify-between text-xs text-[#4A423D]">
                  <span>Peran Akun (Database):</span>
                  <span className="font-semibold uppercase tracking-wider text-[#1E1916] bg-[#F3EFE8] px-2.5 py-0.5 rounded-md border border-[#E5DFD5]">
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
                      className="min-h-[44px] w-full ptw-btn-espresso rounded-full px-4 py-3 text-xs font-semibold flex items-center justify-center gap-2"
                    >
                      <Flame className="w-4 h-4 text-[#B85D2B]" /> Masuk ke Konsol Admin
                    </Link>
                  )}
                  {isDelivery && (
                    <Link
                      href="/delivery"
                      onClick={handleClose}
                      className="min-h-[44px] w-full ptw-btn-surface text-[#1E1916] rounded-full px-4 py-3 text-xs font-semibold flex items-center justify-center gap-2"
                    >
                      <Bike className="w-4 h-4 text-[#B85D2B]" /> Masuk ke Portal Kurir DO
                    </Link>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => void logout()}
                className="min-h-[44px] w-full bg-white hover:bg-red-50 text-red-600 border border-red-200 rounded-full py-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Keluar dari Akun
              </button>
            </div>
          ) : (
            <>
              <div className="bg-[#F3EFE8] p-1 rounded-xl grid grid-cols-2 gap-1 text-xs border border-[#E5DFD5]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] rounded-lg font-semibold transition-all cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-[#1E1916] text-[#FCFBF8]'
                      : 'text-[#6E645E]'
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
                  className={`min-h-[40px] rounded-lg font-semibold transition-all cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-[#1E1916] text-[#FCFBF8]'
                      : 'text-[#6E645E]'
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
                    <label className="text-[11px] font-semibold text-[#4A423D] block mb-1">
                      Nama Lengkap
                    </label>
                    <div className="flex items-center gap-2 bg-white border border-[#E5DFD5] focus-within:border-[#1E1916] rounded-xl px-3 min-h-[44px]">
                      <User className="w-4 h-4 text-[#6E645E]" />
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nama lengkap Anda"
                        required
                        className="w-full bg-transparent text-xs text-[#1E1916] focus:outline-hidden"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-semibold text-[#4A423D] block mb-1">
                    Email
                  </label>
                  <div className="flex items-center gap-2 bg-white border border-[#E5DFD5] focus-within:border-[#1E1916] rounded-xl px-3 min-h-[44px]">
                    <Mail className="w-4 h-4 text-[#6E645E]" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      required
                      className="w-full bg-transparent text-xs text-[#1E1916] focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#4A423D] block mb-1">
                    Password
                  </label>
                  <div className="flex items-center gap-2 bg-white border border-[#E5DFD5] focus-within:border-[#1E1916] rounded-xl px-3 min-h-[44px]">
                    <Lock className="w-4 h-4 text-[#6E645E]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      required
                      className="w-full bg-transparent text-xs text-[#1E1916] focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="text-[#6E645E] hover:text-[#1E1916] cursor-pointer"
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
                  className="w-full min-h-[46px] ptw-btn-espresso py-3 rounded-full font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>
                    {loading
                      ? 'Memproses...'
                      : authMode === 'login'
                        ? 'Masuk Sekarang'
                        : 'Buat Akun Baru'}
                  </span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
