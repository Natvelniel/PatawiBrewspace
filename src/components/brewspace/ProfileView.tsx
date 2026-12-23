'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Heart,
  MapPin,
  Coffee,
  CreditCard,
  SignOut,
  User as UserIcon,
  SignIn,
  Flame,
  ArrowRight,
  PencilSimple,
  Plus,
  Trash,
  Check,
  X,
  Star,
  Storefront,
  Lightning,
  Sliders,
} from '@phosphor-icons/react';
import {
  STORE_ADDRESS,
  STORE_WHATSAPP_DISPLAY,
  STORE_WHATSAPP_URL,
} from '@/lib/config/brand';
import {
  GRIND_PROFILES,
  type GrindProfile,
  type UserAddressDto,
} from '@/lib/types/domain';
import { useBrewSpace } from '@/context/BrewSpaceProvider';

const MAX_ADDRESSES = 5;

function formatWaDisplay(raw: string | null | undefined): string {
  if (!raw) return '';
  if (raw.startsWith('628')) return `0${raw.slice(2)}`;
  return raw;
}

interface AddressFormState {
  label: string;
  recipientName: string;
  recipientWa: string;
  address: string;
  city: string;
  postalCode: string;
  deliveryNote: string;
  isDefault: boolean;
}

const EMPTY_ADDRESS_FORM: AddressFormState = {
  label: '',
  recipientName: '',
  recipientWa: '',
  address: '',
  city: '',
  postalCode: '',
  deliveryNote: '',
  isDefault: false,
};

export const ProfileView: React.FC = () => {
  const {
    favorites,
    toggleFavorite,
    setSelectedProductModal,
    setActiveTab,
    currentUser,
    isLoggedIn,
    setShowAuthModal,
    logout,
    products,
    orders,
    addresses,
    guestLastAddress,
    clearGuestLastAddress,
    updateProfile,
    createAddress,
    updateAddress,
    deleteAddress,
    submitMemberRequest,
    showToast,
  } = useBrewSpace();

  const favProducts = products.filter((p) => favorites.includes(p.id));
  const isAdmin =
    currentUser?.role === 'admin' || currentUser?.role === 'owner';

  // Edit profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileFullName, setProfileFullName] = useState('');
  const [profilePhoneWa, setProfilePhoneWa] = useState('');
  const [profileBusinessName, setProfileBusinessName] = useState('');
  const [profileGrind, setProfileGrind] = useState<GrindProfile | ''>('');
  const [profileCourier, setProfileCourier] = useState<'gosend' | 'pickup' | ''>('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser || editingProfile) return;
    const timer = window.setTimeout(() => {
      setProfileFullName(currentUser.fullName || '');
      setProfilePhoneWa(formatWaDisplay(currentUser.phoneWa));
      setProfileBusinessName(currentUser.businessName || '');
      setProfileGrind(currentUser.defaultGrind || '');
      setProfileCourier(currentUser.defaultCourier || '');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [currentUser, editingProfile]);

  // Saved addresses state
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressForm, setAddressForm] =
    useState<AddressFormState>(EMPTY_ADDRESS_FORM);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyAddressId, setBusyAddressId] = useState<string | null>(null);

  // Inline B2B Member request state
  const [showB2bForm, setShowB2bForm] = useState(false);
  const [b2bBusinessName, setB2bBusinessName] = useState('');
  const [b2bPhoneWa, setB2bPhoneWa] = useState('');
  const [b2bSaving, setB2bSaving] = useState(false);
  const [b2bError, setB2bError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser || showB2bForm) return;
    const timer = window.setTimeout(() => {
      setB2bBusinessName(currentUser.businessName || '');
      setB2bPhoneWa(formatWaDisplay(currentUser.phoneWa));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [currentUser, showB2bForm]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    if (profileFullName.trim().length < 2) {
      setProfileError('Nama lengkap minimal 2 karakter.');
      return;
    }
    setProfileSaving(true);
    const res = await updateProfile({
      fullName: profileFullName.trim(),
      phoneWa: profilePhoneWa.trim() || null,
      businessName: profileBusinessName.trim() || null,
      defaultGrind: profileGrind || null,
      defaultCourier: profileCourier || null,
    });
    setProfileSaving(false);
    if (!res.ok) {
      setProfileError(res.error || 'Gagal menyimpan profil.');
      return;
    }
    setEditingProfile(false);
    showToast('Profil & preferensi seduh berhasil disimpan.');
  };

  const openNewAddressForm = () => {
    setEditingAddressId(null);
    setAddressError(null);
    setAddressForm({
      ...EMPTY_ADDRESS_FORM,
      recipientName: currentUser?.fullName || '',
      recipientWa: formatWaDisplay(currentUser?.phoneWa),
      isDefault: addresses.length === 0,
    });
    setShowAddressForm(true);
  };

  const openEditAddressForm = (addr: UserAddressDto) => {
    setEditingAddressId(addr.id);
    setAddressError(null);
    setAddressForm({
      label: addr.label,
      recipientName: addr.recipientName,
      recipientWa: formatWaDisplay(addr.recipientWa),
      address: addr.address,
      city: addr.city,
      postalCode: addr.postalCode,
      deliveryNote: addr.deliveryNote,
      isDefault: addr.isDefault,
    });
    setShowAddressForm(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddressError(null);
    if (!addressForm.label.trim()) {
      setAddressError('Label alamat wajib diisi (contoh: Rumah, Kantor, Kedai).');
      return;
    }
    if (addressForm.recipientName.trim().length < 2) {
      setAddressError('Nama penerima minimal 2 karakter.');
      return;
    }
    const waDigits = addressForm.recipientWa.replace(/[^\d+]/g, '');
    if (!/^(?:\+?62|0)8\d{8,14}$/.test(waDigits)) {
      setAddressError('Nomor WhatsApp penerima tidak valid (format 08... atau 628...).');
      return;
    }
    if (addressForm.address.trim().length < 5) {
      setAddressError('Alamat lengkap minimal 5 karakter.');
      return;
    }
    if (addressForm.city.trim().length < 3) {
      setAddressError('Kota / Kecamatan minimal 3 karakter.');
      return;
    }

    setAddressSaving(true);
    const payload = {
      label: addressForm.label.trim(),
      recipientName: addressForm.recipientName.trim(),
      recipientWa: addressForm.recipientWa.trim(),
      address: addressForm.address.trim(),
      city: addressForm.city.trim(),
      postalCode: addressForm.postalCode.trim(),
      deliveryNote: addressForm.deliveryNote.trim(),
      isDefault: addressForm.isDefault,
    };
    const res = editingAddressId
      ? await updateAddress(editingAddressId, payload)
      : await createAddress(payload);
    setAddressSaving(false);

    if (!res.ok) {
      setAddressError(res.error || 'Gagal menyimpan alamat.');
      return;
    }
    setShowAddressForm(false);
    setEditingAddressId(null);
    showToast(
      editingAddressId
        ? 'Alamat berhasil diperbarui.'
        : 'Alamat baru berhasil disimpan.',
    );
  };

  const handleSetDefault = async (id: string) => {
    setBusyAddressId(id);
    const res = await updateAddress(id, { isDefault: true });
    setBusyAddressId(null);
    if (res.ok) {
      showToast('Alamat utama diperbarui.');
    } else {
      showToast(res.error || 'Gagal memperbarui alamat utama.');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    setBusyAddressId(id);
    const res = await deleteAddress(id);
    setBusyAddressId(null);
    setConfirmDeleteId(null);
    if (res.ok) {
      showToast('Alamat berhasil dihapus.');
    } else {
      showToast(res.error || 'Gagal menghapus alamat.');
    }
  };

  const handleSubmitB2b = async (e: React.FormEvent) => {
    e.preventDefault();
    setB2bError(null);
    if (b2bBusinessName.trim().length < 2) {
      setB2bError('Nama usaha/kedai minimal 2 karakter.');
      return;
    }
    const b2bWaDigits = b2bPhoneWa.replace(/[^\d+]/g, '');
    if (!/^(?:\+?62|0)8\d{8,14}$/.test(b2bWaDigits)) {
      setB2bError('Nomor WhatsApp bisnis tidak valid (format 08... atau 628...).');
      return;
    }
    setB2bSaving(true);
    const res = await submitMemberRequest({
      fullName: currentUser?.fullName?.trim() || undefined,
      phoneWa: b2bPhoneWa.trim(),
      businessName: b2bBusinessName.trim(),
    });
    setB2bSaving(false);
    if (!res.ok) {
      setB2bError(res.error || 'Gagal mengirim pengajuan B2B.');
      return;
    }
    setShowB2bForm(false);
    showToast('Pengajuan Member B2B terkirim. Menunggu persetujuan admin.');
  };

  const inputCls =
    'w-full min-h-[44px] bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]';

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 space-y-5 font-sans">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--color-text-primary)]">
        Profil &amp; Alamat
      </h1>

      {isLoggedIn && currentUser ? (
        <>
          <section className="ptw-surface-card rounded-[24px] p-5 space-y-4">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[var(--color-accent)] shrink-0 bg-[var(--color-bg-soft)]">
                <img
                  src={currentUser.avatarUrl || '/assets/9e21e.png'}
                  alt={currentUser.fullName || currentUser.email}
                  width={64}
                  height={64}
                  onError={(e) => {
                    e.currentTarget.src = '/assets/9e21e.png';
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)] truncate">
                  {currentUser.fullName || currentUser.email.split('@')[0]}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)] truncate mt-0.5">
                  {currentUser.email}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="inline-flex items-center text-xs font-semibold bg-[#FDF3EB] text-[var(--color-text-accent)] px-2.5 py-0.5 rounded-full border border-[#E6B88A]">
                    {currentUser.memberStatus === 'active'
                      ? `Member ${currentUser.memberTier}`
                      : currentUser.role === 'owner'
                        ? 'Pemilik Toko'
                        : currentUser.role === 'admin'
                          ? 'Admin Roastery'
                          : 'Pelanggan'}
                  </span>
                  {currentUser.defaultGrind && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium bg-[var(--color-bg-soft)] text-[var(--color-text-secondary)] px-2.5 py-0.5 rounded-full border border-[var(--color-border)]">
                      <Coffee className="w-3 h-3" aria-hidden="true" />
                      {currentUser.defaultGrind}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileError(null);
                  if (editingProfile && currentUser) {
                    setProfileFullName(currentUser.fullName || '');
                    setProfilePhoneWa(formatWaDisplay(currentUser.phoneWa));
                    setProfileBusinessName(currentUser.businessName || '');
                    setProfileGrind(currentUser.defaultGrind || '');
                    setProfileCourier(currentUser.defaultCourier || '');
                  }
                  setEditingProfile((v) => !v);
                }}
                className="min-h-[44px] px-3.5 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                {editingProfile ? (
                  <>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tutup</span>
                  </>
                ) : (
                  <>
                    <PencilSimple className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </>
                )}
              </button>
            </div>

            {editingProfile ? (
              <form
                onSubmit={(e) => void handleSaveProfile(e)}
                className="pt-4 border-t border-[var(--color-border)] space-y-3.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="profile-fullname"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Nama Lengkap *
                    </label>
                    <input
                      id="profile-fullname"
                      type="text"
                      value={profileFullName}
                      onChange={(e) => setProfileFullName(e.target.value)}
                      placeholder="Nama Anda"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-phone"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Nomor WhatsApp Aktif
                    </label>
                    <input
                      id="profile-phone"
                      type="tel"
                      value={profilePhoneWa}
                      onChange={(e) => setProfilePhoneWa(e.target.value)}
                      placeholder="081234567890"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-business"
                    className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                  >
                    Nama Kedai / Usaha (Opsional)
                  </label>
                  <input
                    id="profile-business"
                    type="text"
                    value={profileBusinessName}
                    onChange={(e) => setProfileBusinessName(e.target.value)}
                    placeholder="Untuk invoice & akun B2B"
                    className={inputCls}
                  />
                </div>

                <div className="pt-2 border-t border-[var(--color-border)] space-y-2.5">
                  <p className="text-xs font-bold text-[var(--color-text-primary)] flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Preferensi Seduh &amp; Pengiriman Default</span>
                  </p>
                  <div>
                    <span className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1.5">
                      Gilingan Favorit (otomatis terpilih saat buka produk)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        aria-pressed={profileGrind === ''}
                        onClick={() => setProfileGrind('')}
                        className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                          profileGrind === ''
                            ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)] border-[var(--color-bg-anchor)]'
                            : 'bg-white text-[var(--color-text-secondary)] border-[var(--color-border-strong)] hover:border-[var(--color-accent)]'
                        }`}
                      >
                        Tidak ada
                      </button>
                      {GRIND_PROFILES.map((g) => (
                        <button
                          key={g}
                          type="button"
                          aria-pressed={profileGrind === g}
                          onClick={() => setProfileGrind(g)}
                          className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                            profileGrind === g
                              ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)] border-[var(--color-bg-anchor)]'
                              : 'bg-white text-[var(--color-text-secondary)] border-[var(--color-border-strong)] hover:border-[var(--color-accent)]'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1.5">
                      Metode Penerimaan Default saat Checkout
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: '', label: 'Fleksibel', icon: null },
                          { id: 'gosend', label: 'Diantar Kurir', icon: Lightning },
                          { id: 'pickup', label: 'Ambil di Outlet', icon: Storefront },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id || 'none'}
                            type="button"
                            aria-pressed={profileCourier === opt.id}
                            onClick={() => setProfileCourier(opt.id)}
                            className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                              profileCourier === opt.id
                                ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-gold-200)] border-[var(--color-bg-anchor)]'
                                : 'bg-white text-[var(--color-text-secondary)] border-[var(--color-border-strong)] hover:border-[var(--color-accent)]'
                            }`}
                          >
                            {Icon && <Icon className="w-3.5 h-3.5" aria-hidden="true" />}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {profileError && (
                  <p role="alert" className="text-xs font-medium text-[var(--color-danger)] bg-[var(--color-danger-bg)] px-3 py-2 rounded-[10px]">
                    {profileError}
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="min-h-[44px] px-6 ptw-btn-espresso rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <Check className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                    <span>{profileSaving ? 'Menyimpan...' : 'Simpan Profil'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentUser) {
                        setProfileFullName(currentUser.fullName || '');
                        setProfilePhoneWa(formatWaDisplay(currentUser.phoneWa));
                        setProfileBusinessName(currentUser.businessName || '');
                        setProfileGrind(currentUser.defaultGrind || '');
                        setProfileCourier(currentUser.defaultCourier || '');
                      }
                      setEditingProfile(false);
                      setProfileError(null);
                    }}
                    className="min-h-[44px] px-5 ptw-btn-surface rounded-full text-xs font-semibold"
                  >
                    Batal
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-4 border-t border-[var(--color-border)] text-left sm:text-center">
                <div className="bg-[var(--color-bg-soft)] p-3 rounded-[12px] border border-[var(--color-border)] flex sm:block items-center justify-between gap-2">
                  <span className="text-xs text-[var(--color-text-muted)] font-semibold block">
                    WhatsApp
                  </span>
                  <span className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums truncate">
                    {currentUser.phoneWa
                      ? formatWaDisplay(currentUser.phoneWa)
                      : 'Belum diisi'}
                  </span>
                </div>
                <div className="bg-[var(--color-bg-soft)] p-3 rounded-[12px] border border-[var(--color-border)] flex sm:block items-center justify-between gap-2">
                  <span className="text-xs text-[var(--color-text-muted)] font-semibold block">
                    Status Member B2B
                  </span>
                  <span className="text-sm font-bold text-[var(--color-text-accent)]">
                    {currentUser.memberStatus === 'active'
                      ? 'Aktif'
                      : currentUser.memberStatus === 'pending'
                        ? 'Menunggu'
                        : currentUser.memberStatus === 'suspended'
                          ? 'Ditangguhkan'
                          : 'Belum Terdaftar'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('tracking')}
                  className="bg-[var(--color-bg-soft)] hover:bg-[var(--color-bg-oat)] p-3 rounded-[12px] border border-[var(--color-border)] flex sm:block items-center justify-between gap-2 transition-colors"
                >
                  <span className="text-xs text-[var(--color-text-muted)] font-semibold block">
                    Total Pesanan
                  </span>
                  <span className="text-lg font-bold text-[var(--color-text-primary)] tabular-nums">
                    {orders.length}
                  </span>
                </button>
              </div>
            )}

            {isAdmin && (
              <div className="pt-3 border-t border-[var(--color-border)] flex flex-col sm:flex-row gap-2">
                <Link
                  href="/admin"
                  className="min-h-[44px] flex-1 ptw-btn-espresso rounded-full px-4 text-xs font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Flame className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                  <span>Buka Konsol Admin</span>
                </Link>
              </div>
            )}
          </section>

          {/* Saved Delivery Addresses */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
                  Alamat Tersimpan ({addresses.length}/{MAX_ADDRESSES})
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Otomatis terisi saat checkout agar Anda tidak perlu mengetik ulang.
                </p>
              </div>
              {addresses.length < MAX_ADDRESSES && !showAddressForm && (
                <button
                  type="button"
                  onClick={openNewAddressForm}
                  className="min-h-[40px] px-4 rounded-full ptw-btn-espresso text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                  <span>Tambah</span>
                </button>
              )}
            </div>

            {showAddressForm && (
              <form
                onSubmit={(e) => void handleSaveAddress(e)}
                className="ptw-surface-card rounded-[24px] p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-bold text-[var(--color-text-primary)]">
                    {editingAddressId ? 'Edit Alamat' : 'Tambah Alamat Baru'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddressForm(false);
                      setEditingAddressId(null);
                      setAddressError(null);
                    }}
                    aria-label="Tutup form alamat"
                    className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[var(--color-bg-soft)] flex items-center justify-center text-[var(--color-text-muted)]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="addr-label"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Label *
                    </label>
                    <input
                      id="addr-label"
                      type="text"
                      value={addressForm.label}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, label: e.target.value }))
                      }
                      placeholder="Rumah / Kedai / Kantor"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-recipient"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Nama Penerima *
                    </label>
                    <input
                      id="addr-recipient"
                      type="text"
                      value={addressForm.recipientName}
                      onChange={(e) =>
                        setAddressForm((p) => ({
                          ...p,
                          recipientName: e.target.value,
                        }))
                      }
                      placeholder="Nama penerima paket"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-wa"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      No. WhatsApp *
                    </label>
                    <input
                      id="addr-wa"
                      type="tel"
                      value={addressForm.recipientWa}
                      onChange={(e) =>
                        setAddressForm((p) => ({
                          ...p,
                          recipientWa: e.target.value,
                        }))
                      }
                      placeholder="081234567890"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="addr-street"
                    className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                  >
                    Alamat Lengkap *
                  </label>
                  <textarea
                    id="addr-street"
                    rows={2}
                    value={addressForm.address}
                    onChange={(e) =>
                      setAddressForm((p) => ({ ...p, address: e.target.value }))
                    }
                    placeholder="Jalan, nomor rumah/kedai, RT/RW, patokan..."
                    className="w-full bg-white border border-[var(--color-border-strong)] rounded-[12px] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus:border-[var(--color-accent)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="addr-city"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Kota / Kecamatan *
                    </label>
                    <input
                      id="addr-city"
                      type="text"
                      value={addressForm.city}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, city: e.target.value }))
                      }
                      placeholder="Contoh: Purwokerto Utara"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-postal"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Kode Pos (Opsional)
                    </label>
                    <input
                      id="addr-postal"
                      type="text"
                      value={addressForm.postalCode}
                      onChange={(e) =>
                        setAddressForm((p) => ({
                          ...p,
                          postalCode: e.target.value,
                        }))
                      }
                      placeholder="53171"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="addr-note"
                    className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                  >
                    Catatan Kurir (Opsional)
                  </label>
                  <input
                    id="addr-note"
                    type="text"
                    value={addressForm.deliveryNote}
                    onChange={(e) =>
                      setAddressForm((p) => ({
                        ...p,
                        deliveryNote: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Gerbang hijau, titip satpam"
                    className={inputCls}
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={addressForm.isDefault}
                    onChange={(e) =>
                      setAddressForm((p) => ({
                        ...p,
                        isDefault: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[var(--color-accent)] rounded"
                  />
                  <span>Jadikan alamat utama saat checkout</span>
                </label>

                {addressError && (
                  <p role="alert" className="text-xs font-medium text-[var(--color-danger)] bg-[var(--color-danger-bg)] px-3 py-2 rounded-[10px]">
                    {addressError}
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={addressSaving}
                    className="min-h-[44px] px-6 ptw-btn-espresso rounded-full text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Check className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                    <span>{addressSaving ? 'Menyimpan...' : 'Simpan Alamat'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddressForm(false);
                      setEditingAddressId(null);
                      setAddressError(null);
                    }}
                    className="min-h-[44px] px-5 ptw-btn-surface rounded-full text-xs font-semibold"
                  >
                    Batal
                  </button>
                </div>
              </form>
            )}

            {addresses.length === 0 && !showAddressForm ? (
              <div className="ptw-surface-card rounded-[24px] p-6 text-center space-y-3">
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Belum ada alamat tersimpan. Simpan alamat rumah atau kedai
                  Anda agar checkout berikutnya jauh lebih cepat.
                </p>
                <button
                  type="button"
                  onClick={openNewAddressForm}
                  className="min-h-[44px] px-5 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Tambah Alamat Pertama</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {addresses.map((addr) => {
                  const busy = busyAddressId === addr.id;
                  const confirming = confirmDeleteId === addr.id;
                  return (
                    <article
                      key={addr.id}
                      className={`ptw-surface-card rounded-[20px] p-4 flex flex-col justify-between gap-3 ${
                        addr.isDefault ? 'ring-1 ring-[var(--color-accent)]' : ''
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--color-text-primary)]">
                            <MapPin
                              className="w-4 h-4 text-[var(--color-text-accent)] shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{addr.label}</span>
                          </span>
                          {addr.isDefault && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#FDF3EB] text-[var(--color-text-accent)] px-2.5 py-0.5 rounded-full border border-[#E6B88A] shrink-0">
                              <Star className="w-3 h-3" weight="fill" aria-hidden="true" />
                              Utama
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                          {addr.recipientName} ·{' '}
                          <span className="tabular-nums text-[var(--color-text-secondary)]">
                            {formatWaDisplay(addr.recipientWa)}
                          </span>
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                          {addr.address}, {addr.city}
                          {addr.postalCode ? ` ${addr.postalCode}` : ''}
                        </p>
                        {addr.deliveryNote && (
                          <p className="text-[11px] italic text-[var(--color-text-muted)]">
                            Catatan: {addr.deliveryNote}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--color-border)]">
                        {!addr.isDefault && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSetDefault(addr.id)}
                            className="min-h-[36px] px-3 rounded-full ptw-btn-surface text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                          >
                            <Star className="w-3 h-3" aria-hidden="true" />
                            <span>Jadikan Utama</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEditAddressForm(addr)}
                          className="min-h-[36px] px-3 rounded-full ptw-btn-surface text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                        >
                          <PencilSimple className="w-3 h-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        {confirming ? (
                          <div className="flex items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteAddress(addr.id)}
                              className="min-h-[36px] px-3 rounded-full bg-[var(--color-danger)] text-white text-[11px] font-semibold disabled:opacity-60"
                            >
                              {busy ? 'Menghapus...' : 'Yakin Hapus'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[36px] px-3 rounded-full ptw-btn-surface text-[11px] font-semibold"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(addr.id)}
                            aria-label={`Hapus alamat ${addr.label}`}
                            className="min-h-[36px] px-3 rounded-full hover:bg-[var(--color-danger-bg)] text-[var(--color-danger)] text-[11px] font-semibold inline-flex items-center gap-1 ml-auto transition-colors"
                          >
                            <Trash className="w-3 h-3" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Inline B2B Member Upgrade Request (stays inside SPA!) */}
          <section className="ptw-surface-card rounded-[24px] p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-[12px] bg-[var(--color-bg-oat)] text-[var(--color-text-accent)] flex items-center justify-center shrink-0">
                  <Coffee className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                    Program Member B2B / Kedai Kopi
                  </h3>
                  <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-relaxed">
                    {currentUser.memberStatus === 'active'
                      ? `Aktif (${currentUser.memberTier}) — harga grosir otomatis diterapkan di katalog & checkout.`
                      : currentUser.memberStatus === 'pending'
                        ? `Pengajuan untuk "${currentUser.businessName || 'usaha Anda'}" sedang ditinjau admin.`
                        : currentUser.memberStatus === 'suspended'
                          ? 'Akun member sedang ditangguhkan. Hubungi admin via WhatsApp untuk info lanjut.'
                          : 'Punya kedai kopi atau reseller? Ajukan akun B2B untuk harga grosir khusus langsung dari sini.'}
                  </p>
                </div>
              </div>
              {(currentUser.memberStatus === 'none' ||
                currentUser.memberStatus === 'pending') && (
                <button
                  type="button"
                  onClick={() => {
                    setB2bError(null);
                    setShowB2bForm((v) => !v);
                  }}
                  className="min-h-[38px] px-4 rounded-full ptw-btn-surface text-xs font-semibold shrink-0"
                >
                  {showB2bForm
                    ? 'Tutup'
                    : currentUser.memberStatus === 'pending'
                      ? 'Ubah Data'
                      : 'Ajukan'}
                </button>
              )}
            </div>

            {showB2bForm && (
              <form
                onSubmit={(e) => void handleSubmitB2b(e)}
                className="pt-3 border-t border-[var(--color-border)] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="b2b-business"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      Nama Kedai / Usaha *
                    </label>
                    <input
                      id="b2b-business"
                      type="text"
                      value={b2bBusinessName}
                      onChange={(e) => setB2bBusinessName(e.target.value)}
                      placeholder="Contoh: Kopi Pagi Purwokerto"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="b2b-phone"
                      className="block text-xs font-bold text-[var(--color-text-primary)] mb-1"
                    >
                      No. WhatsApp Bisnis *
                    </label>
                    <input
                      id="b2b-phone"
                      type="tel"
                      value={b2bPhoneWa}
                      onChange={(e) => setB2bPhoneWa(e.target.value)}
                      placeholder="081234567890"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                </div>
                {b2bError && (
                  <p role="alert" className="text-xs font-medium text-[var(--color-danger)] bg-[var(--color-danger-bg)] px-3 py-2 rounded-[10px]">
                    {b2bError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={b2bSaving}
                  className="min-h-[42px] px-5 ptw-btn-espresso rounded-full text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Check className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
                  <span>{b2bSaving ? 'Mengirim...' : 'Kirim Pengajuan B2B'}</span>
                </button>
              </form>
            )}
          </section>
        </>
      ) : (
        <section className="ptw-surface-card rounded-[24px] p-6 sm:p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-[var(--color-bg-oat)] text-[var(--color-text-accent)] flex items-center justify-center mx-auto">
            <UserIcon className="w-8 h-8" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
              Masuk ke Akun Patawi
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Simpan hingga {MAX_ADDRESSES} alamat pengiriman, atur profil seduh
              favorit, akses harga Member B2B, dan lacak pesanan dari perangkat
              mana saja.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="min-h-[48px] px-8 ptw-btn-espresso rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <SignIn className="w-4 h-4 text-[var(--ptw-crema-300)]" aria-hidden="true" />
            <span>Masuk / Daftar Akun</span>
          </button>

          {guestLastAddress && (guestLastAddress.address || guestLastAddress.phone) && (
            <div className="mt-4 pt-4 border-t border-[var(--color-border)] text-left max-w-md mx-auto flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-bold text-[var(--color-text-primary)]">
                  Alamat Terakhir di Perangkat Ini
                </p>
                <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                  {guestLastAddress.customerName
                    ? `${guestLastAddress.customerName} · `
                    : ''}
                  {formatWaDisplay(guestLastAddress.phone)}
                  {guestLastAddress.address
                    ? ` — ${guestLastAddress.address}, ${guestLastAddress.destCity}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  clearGuestLastAddress();
                  showToast('Alamat terakhir dihapus dari perangkat ini.');
                }}
                className="min-h-[36px] px-3 rounded-full text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] shrink-0"
              >
                Hapus
              </button>
            </div>
          )}
        </section>
      )}

      {/* Favorite Beans */}
      <section className="space-y-3">
        <h2 className="font-serif text-xl font-bold text-[var(--color-text-primary)]">
          Biji Kopi Favorit ({favProducts.length})
        </h2>

        {favProducts.length === 0 ? (
          <div className="ptw-surface-card rounded-[24px] p-6 text-center space-y-3">
            <p className="text-sm text-[var(--color-text-secondary)]">
              Belum ada biji kopi yang disimpan. Tekan ikon hati pada produk di
              katalog untuk menyimpannya di sini.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="min-h-[44px] px-5 rounded-full ptw-btn-surface text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <span>Jelajahi Katalog</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {favProducts.map((p) => (
              <article
                key={p.id}
                className="ptw-surface-card rounded-[16px] p-3 flex items-center gap-3"
              >
                <button
                  type="button"
                  onClick={() => setSelectedProductModal(p)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left group"
                >
                  <div className="w-14 h-14 aspect-square rounded-[10px] overflow-hidden bg-[var(--color-bg-soft)] shrink-0 ptw-img-frame">
                    <img
                      src={p.image}
                      alt={`Kemasan ${p.name}`}
                      width={56}
                      height={56}
                      onError={(e) => {
                        e.currentTarget.src = '/img/placeholder-bean.svg';
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-serif text-base font-bold text-[var(--color-text-primary)] truncate group-hover:text-[var(--color-text-accent)] transition-colors">
                      {p.name}
                    </h3>
                    <p className="text-xs font-semibold text-[var(--color-text-accent)] tabular-nums mt-0.5">
                      Rp {p.basePrice.toLocaleString('id-ID')} /{' '}
                      {p.baseWeightLabel.toLowerCase()}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleFavorite(p.id)}
                  aria-label={`Hapus ${p.name} dari favorit`}
                  className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[var(--color-danger-bg)] text-[var(--color-danger)] flex items-center justify-center shrink-0 transition-colors"
                >
                  <Heart
                    className="w-4 h-4 text-[var(--color-danger)]"
                    weight="fill"
                    aria-hidden="true"
                  />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Honest Roastery Info List */}
      <section className="ptw-surface-card rounded-[24px] divide-y divide-[var(--color-border)] overflow-hidden">
        <div className="p-4 flex items-start gap-3">
          <MapPin
            className="w-5 h-5 text-[var(--color-text-accent)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Lokasi Roastery
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              {STORE_ADDRESS} · Free sampling bisa datang ke toko kami.
            </p>
            <a
              href={STORE_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-semibold text-[var(--color-text-accent)] underline underline-offset-4 mt-1 tabular-nums"
            >
              WhatsApp: {STORE_WHATSAPP_DISPLAY}
            </a>
          </div>
        </div>

        <div className="p-4 flex items-start gap-3">
          <CreditCard
            className="w-5 h-5 text-[var(--color-text-accent)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Metode Pembayaran
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Pembayaran online diproses otomatis melalui QRIS Dinamis
              (mengikuti konfigurasi aktif toko).
            </p>
          </div>
        </div>
      </section>

      {isLoggedIn && (
        <button
          type="button"
          onClick={() => void logout()}
          className="min-h-[48px] w-full ptw-btn-surface text-[var(--color-danger)] rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[var(--color-danger-bg)] hover:border-[var(--color-danger)]/30"
        >
          <SignOut className="w-4 h-4" aria-hidden="true" />
          <span>Keluar dari Akun</span>
        </button>
      )}
    </div>
  );
};
