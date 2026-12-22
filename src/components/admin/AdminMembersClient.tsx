'use client';

import { ArrowClockwise, MagnifyingGlass } from '@phosphor-icons/react';
import { useState } from 'react';
import {
  extractApiErrorMessage,
  MEMBER_STATUS_META,
} from '@/components/admin/admin-labels';
import { formatIndonesianDate } from '@/lib/format';
import type { AdminMemberDto, MemberStatus } from '@/lib/types/domain';

export interface AdminMembersClientProps {
  initialItems: AdminMemberDto[];
  initialStatusFilter?: MemberStatus | 'all';
  initialQuery?: string;
  initialError?: string | null;
}

const ALLOWED_MEMBER_TIERS = ['wholesale', 'cafe', 'reseller'] as const;
const ALLOWED_MEMBER_TIER_SET = new Set<string>(ALLOWED_MEMBER_TIERS);

function normalizeMemberTierOption(tier: string): string {
  return ALLOWED_MEMBER_TIER_SET.has(tier) ? tier : 'wholesale';
}

const FILTER_TABS: Array<{ value: MemberStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'pending', label: 'Menunggu' },
  { value: 'active', label: 'Aktif' },
  { value: 'suspended', label: 'Ditangguhkan' },
  { value: 'none', label: 'Regular' },
];

export function AdminMembersClient({
  initialItems,
  initialStatusFilter = 'all',
  initialQuery = '',
  initialError = null,
}: AdminMembersClientProps) {
  const [items, setItems] = useState<AdminMemberDto[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<MemberStatus | 'all'>(
    initialStatusFilter,
  );
  const [searchDraft, setSearchDraft] = useState(initialQuery);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [tierByMember, setTierByMember] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmSuspendId, setConfirmSuspendId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const fetchMembers = async (nextStatus: MemberStatus | 'all', nextQ: string) => {
    setIsLoading(true);
    setStatusFilter(nextStatus);
    setAppliedQuery(nextQ);
    setErrorMessage(null);
    setFeedbackMessage(null);

    try {
      const qs = new URLSearchParams();
      if (nextStatus !== 'all') qs.set('memberStatus', nextStatus);
      if (nextQ.trim()) qs.set('q', nextQ.trim());

      const queryStr = qs.toString();
      const response = await fetch(
        `/api/admin/members${queryStr ? `?${queryStr}` : ''}`,
        { cache: 'no-store' },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        items?: AdminMemberDto[];
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memuat daftar member.'),
        );
      }
      setItems(payload.items);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat daftar member.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateStatus = async (
    member: AdminMemberDto,
    nextStatus: 'active' | 'suspended',
  ) => {
    if (updatingId) return;
    setUpdatingId(member.id);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const chosenTier =
      tierByMember[member.id] ?? normalizeMemberTierOption(member.memberTier);

    try {
      const response = await fetch(
        `/api/admin/members/${encodeURIComponent(member.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            memberStatus: nextStatus,
            ...(nextStatus === 'active' ? { memberTier: chosenTier } : {}),
          }),
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        member?: AdminMemberDto;
        error?: string;
      };
      if (!response.ok || !payload.member) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal memperbarui status member.'),
        );
      }

      const updated = payload.member;
      setItems((prev) => {
        if (statusFilter !== 'all' && updated.memberStatus !== statusFilter) {
          return prev.filter((item) => item.id !== updated.id);
        }
        return prev.map((item) => (item.id === updated.id ? updated : item));
      });
      setFeedbackMessage(
        nextStatus === 'active'
          ? `Keanggotaan ${updated.businessName || updated.email} berhasil disetujui.`
          : `Keanggotaan ${updated.businessName || updated.email} telah ditangguhkan.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui status member.',
      );
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-[28px]">
            Member B2B &amp; Persetujuan
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Tinjau pengajuan akun kedai atau reseller sebelum mengaktifkan
            harga grosir Member B2B.
          </p>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => void fetchMembers(statusFilter, appliedQuery)}
          className="ptw-btn-surface inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
        >
          <ArrowClockwise size={16} aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      </div>

      <section
        aria-label="Filter dan pencarian member"
        className="ptw-admin-panel space-y-4 rounded-[var(--ptw-radius-lg)] p-4 sm:p-5"
      >
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status member">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              aria-pressed={statusFilter === tab.value}
              onClick={() => void fetchMembers(tab.value, searchDraft)}
              className={`ptw-btn-press inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] px-3.5 text-xs font-semibold transition-[background-color,color,border-color] duration-150 ${
                statusFilter === tab.value
                  ? 'ptw-btn-espresso'
                  : 'ptw-btn-surface text-[var(--color-text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchMembers(statusFilter, searchDraft);
          }}
          className="flex flex-wrap items-end gap-3 border-t border-[var(--color-border-strong)]/70 pt-4"
        >
          <div className="min-w-0 flex-1 space-y-1 sm:max-w-md">
            <label
              htmlFor="members-search"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Cari Nama, Usaha, Email, atau WhatsApp
            </label>
            <div className="relative">
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]"
              />
              <input
                id="members-search"
                type="search"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Nama kedai, email, atau nomor WA..."
                className="ptw-admin-input min-h-[44px] w-full rounded-[var(--ptw-radius-md)] py-2 pl-9 pr-3 text-sm text-[var(--color-text-primary)]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="ptw-btn-terracotta inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-5 py-2 text-sm font-semibold"
          >
            Cari
          </button>

          {(statusFilter !== 'all' || appliedQuery !== '') && (
            <button
              type="button"
              onClick={() => {
                setSearchDraft('');
                void fetchMembers('all', '');
              }}
              className="ptw-btn-surface inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] px-3.5 py-2 text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Reset
            </button>
          )}
        </form>
      </section>

      {feedbackMessage && (
        <p
          role="status"
          className="rounded-[var(--ptw-radius-md)] border border-[var(--color-success)]/40 bg-[var(--color-success-bg)] px-4 py-3 text-sm font-medium text-[var(--color-success)]"
        >
          {feedbackMessage}
        </p>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger)]"
        >
          <p className="font-semibold">{errorMessage}</p>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void fetchMembers(statusFilter, appliedQuery)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {isLoading ? (
        <div role="status" aria-label="Memuat daftar member" className="space-y-3">
          <span className="sr-only">Memuat daftar member...</span>
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-28 motion-safe:animate-pulse rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]"
            />
          ))}
        </div>
      ) : items.length === 0 && !errorMessage ? (
        <section className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
          <h2 className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
            Tidak ada akun member pada filter ini
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--color-text-secondary)]">
            {statusFilter === 'pending'
              ? 'Belum ada pengajuan Member B2B yang menunggu persetujuan saat ini.'
              : 'Coba ubah filter status atau kata kunci pencarian.'}
          </p>
          {(statusFilter !== 'all' || appliedQuery !== '') && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  setSearchDraft('');
                  void fetchMembers('all', '');
                }}
                className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
              >
                Lihat Semua Akun
              </button>
            </div>
          )}
        </section>
      ) : (
        <ul className="space-y-3">
          {items.map((member) => {
            const statusMeta = MEMBER_STATUS_META[member.memberStatus];
            const selectedTier =
              tierByMember[member.id] ??
              normalizeMemberTierOption(member.memberTier);
            const isBusy = updatingId === member.id;

            return (
              <li
                key={member.id}
                className="ptw-admin-card ptw-admin-card-interactive flex flex-col gap-4 rounded-[var(--ptw-radius-lg)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
                      {member.businessName || member.fullName || member.email}
                    </h2>
                    <span
                      className={`inline-flex items-center rounded-[var(--ptw-radius-sm)] px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                    <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-oat)] px-2 py-0.5 text-xs font-semibold text-[var(--color-text-primary)] ring-1 ring-inset ring-[var(--color-border-strong)]">
                      Tier: {member.memberTier}
                    </span>
                  </div>

                  <p className="text-sm text-[var(--color-text-primary)]">
                    PIC: <strong>{member.fullName || '-'}</strong> · {member.email}
                  </p>
                  <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
                    WhatsApp: {member.phoneWa || '-'}
                    {member.approvedAt
                      ? ` · Disetujui: ${formatIndonesianDate(member.approvedAt)}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {member.memberStatus !== 'active' && (
                    <>
                      <label className="sr-only" htmlFor={`tier-${member.id}`}>
                        Pilih Tier untuk {member.email}
                      </label>
                      <select
                        id={`tier-${member.id}`}
                        value={selectedTier}
                        onChange={(e) =>
                          setTierByMember((prev) => ({
                            ...prev,
                            [member.id]: e.target.value,
                          }))
                        }
                        className="min-h-[44px] rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)]"
                      >
                        {ALLOWED_MEMBER_TIERS.map((tierOption) => (
                          <option key={tierOption} value={tierOption}>
                            {tierOption}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isBusy}
                        aria-busy={isBusy}
                        onClick={() => void handleUpdateStatus(member, 'active')}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-success)] px-4 py-2 text-xs font-semibold text-[var(--ptw-ivory-50)] transition-opacity duration-150 hover:opacity-95"
                      >
                        Setujui Member
                      </button>
                    </>
                  )}

                  {member.memberStatus !== 'suspended' &&
                    (confirmSuspendId === member.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmSuspendId(null)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-canvas)]"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-busy={isBusy}
                          onClick={() => {
                            setConfirmSuspendId(null);
                            void handleUpdateStatus(member, 'suspended');
                          }}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-danger)] px-4 py-2 text-xs font-semibold text-[var(--ptw-ivory-50)] transition-opacity duration-150 hover:opacity-95"
                        >
                          Yakin Tangguhkan?
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-busy={isBusy}
                        onClick={() => setConfirmSuspendId(member.id)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--color-danger)] px-4 py-2 text-xs font-semibold text-[var(--ptw-ivory-50)] transition-opacity duration-150 hover:opacity-95"
                      >
                        Tangguhkan
                      </button>
                    ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
