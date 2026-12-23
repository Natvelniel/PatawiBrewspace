'use client';

import React, { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import {
  X,
  Lock,
  Envelope,
  User,
  Eye,
  EyeSlash,
  ArrowRight,
  SignOut,
  Flame,
} from '@phosphor-icons/react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';

const AuthModalContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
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

  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true);

  useDialogKeyTrap({
    dialogRef,
    onCaptureOpener: captureOpener,
    onClose,
  });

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
        if (password.length < 8) {
          setErrorMsg('Password minimal 8 karakter.');
          return;
        }
        const res = await signUpWithEmail(
          fullName || email.split('@')[0],
          email,
          password,
        );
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#160C07]/65 overscroll-contain p-0 md:p-4 ptw-backdrop-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ptw-auth-modal-title"
        className="w-full max-w-[440px] bg-[var(--color-bg-soft)] rounded-t-[28px] md:rounded-[28px] max-h-[92vh] flex flex-col overflow-hidden ptw-surface-modal font-sans ptw-sheet-in md:ptw-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden bg-white shrink-0">
          <div className="w-12 h-1 bg-[var(--color-border-strong)] rounded-full" />
        </div>

        <div className="px-5 py-4 flex items-center justify-between border-b border-[var(--color-border)] bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[10px] bg-[var(--color-bg-anchor)] text-[var(--ptw-crema-300)] flex items-center justify-center font-serif text-base font-bold">
              P
            </div>
            <div>
              <h2
                id="ptw-auth-modal-title"
                className="font-serif text-lg font-bold text-[var(--color-text-primary)] leading-tight"
              >
                {isLoggedIn
                  ? 'Akun Patawi Coffee'
                  : authMode === 'login'
                    ? 'Masuk ke Akun'
                    : 'Daftar Akun Baru'}
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Akses harga member &amp; riwayat pesanan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full ptw-btn-surface flex items-center justify-center shrink-0"
            aria-label="Tutup dialog akun"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto overscroll-contain space-y-4">
          {isLoggedIn && currentUser ? (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-[16px] border border-[var(--color-border)] space-y-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[var(--color-accent)] bg-[var(--color-bg-soft)] shrink-0">
                    <img
                      src={currentUser.avatarUrl || '/assets/9e21e.png'}
                      alt={currentUser.fullName || currentUser.email}
                      width={56}
                      height={56}
                      onError={(e) => {
                        e.currentTarget.src = '/assets/9e21e.png';
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-serif text-lg font-bold text-[var(--color-text-primary)] truncate">
                      {currentUser.fullName || currentUser.email.split('@')[0]}
                    </h3>
                    <p className="text-xs text-[var(--color-text-muted)] truncate">
                      {currentUser.role === 'customer'
                        ? maskEmail(currentUser.email)
                        : currentUser.email}
                    </p>
                    <span className="inline-flex items-center mt-1 text-xs font-semibold bg-[#FDF3EB] text-[var(--color-text-accent)] px-2.5 py-0.5 rounded-full border border-[#E6B88A]">
                      {(currentUser.loyaltyPoints ?? 0).toLocaleString('id-ID')}{' '}
                      Poin · {currentUser.memberTier}
                    </span>
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="space-y-2">
                  <Link
                    href="/admin"
                    onClick={onClose}
                    className="min-h-[44px] w-full ptw-btn-espresso rounded-full px-4 text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <Flame className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                    <span>Masuk ke Konsol Admin</span>
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={() => void logout()}
                className="min-h-[44px] w-full ptw-btn-surface text-[var(--color-danger)] rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--color-danger-bg)]"
              >
                <SignOut className="w-4 h-4" aria-hidden="true" />
                <span>Keluar dari Akun</span>
              </button>
            </div>
          ) : (
            <>
              <div className="bg-[var(--color-bg-oat)] p-1 rounded-[14px] grid grid-cols-2 gap-1 text-xs">
                <button
                  type="button"
                  aria-pressed={authMode === 'login'}
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[44px] rounded-[10px] font-semibold transition-colors ${
                    authMode === 'login'
                      ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  aria-pressed={authMode === 'register'}
                  onClick={() => {
                    setAuthMode('register');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[44px] rounded-[10px] font-semibold transition-colors ${
                    authMode === 'register'
                      ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  Daftar Baru
                </button>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/30 text-[var(--color-danger)] text-xs rounded-[12px] p-3 font-medium"
                >
                  {errorMsg}
                </div>
              )}
              {infoMsg && (
                <div
                  role="status"
                  className="bg-[var(--color-success-bg)] border border-[var(--color-success)]/30 text-[var(--color-success)] text-xs rounded-[12px] p-3 font-medium"
                >
                  {infoMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
                {authMode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-full-name"
                      className="text-xs font-bold text-[var(--color-text-primary)] block mb-1"
                    >
                      Nama Lengkap
                    </label>
                    <div className="flex items-center gap-2.5 bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3 min-h-[46px] focus-within:ring-2 focus-within:ring-[var(--color-accent)]">
                      <User className="w-4 h-4 text-[var(--color-text-accent)] shrink-0" aria-hidden="true" />
                      <input
                        id="auth-full-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nama lengkap Anda"
                        required
                        className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-hidden"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="text-xs font-bold text-[var(--color-text-primary)] block mb-1"
                  >
                    Email
                  </label>
                  <div className="flex items-center gap-2.5 bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3 min-h-[46px] focus-within:ring-2 focus-within:ring-[var(--color-accent)]">
                    <Envelope className="w-4 h-4 text-[var(--color-text-accent)] shrink-0" aria-hidden="true" />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      required
                      className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="text-xs font-bold text-[var(--color-text-primary)] block mb-1"
                  >
                    Password
                  </label>
                  <div className="flex items-center gap-2 bg-white border border-[var(--color-border-strong)] rounded-[12px] pl-3 pr-1 min-h-[46px] focus-within:ring-2 focus-within:ring-[var(--color-accent)]">
                    <Lock className="w-4 h-4 text-[var(--color-text-accent)] shrink-0" aria-hidden="true" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        authMode === 'login' ? 'current-password' : 'new-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        authMode === 'register'
                          ? 'Minimal 8 karakter'
                          : 'Masukkan password'
                      }
                      minLength={authMode === 'register' ? 8 : undefined}
                      required
                      className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                      aria-label={
                        showPassword ? 'Sembunyikan password' : 'Tampilkan password'
                      }
                    >
                      {showPassword ? (
                        <EyeSlash className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] ptw-btn-espresso rounded-full font-semibold text-sm inline-flex items-center justify-center gap-2"
                >
                  <span>
                    {loading
                      ? 'Memproses...'
                      : authMode === 'login'
                        ? 'Masuk Sekarang'
                        : 'Buat Akun Baru'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const AuthModal: React.FC = () => {
  const { showAuthModal, setShowAuthModal } = useBrewSpace();
  const handleClose = useCallback(() => {
    setShowAuthModal(false);
  }, [setShowAuthModal]);

  if (!showAuthModal) return null;
  return <AuthModalContent onClose={handleClose} />;
};
