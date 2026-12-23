'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { UserProfileDto } from '@/lib/types/domain';
import { normalizeWhatsappNumber } from '@/lib/validators/common';

export interface MemberRequestFormProps {
  initialFullName?: string;
  initialBusinessName?: string | null;
  initialPhoneWa?: string | null;
  onSuccess: (updatedProfile: UserProfileDto) => void;
  onCancel?: () => void;
}

function tryNormalizeWa(raw: string): string | null {
  try {
    return normalizeWhatsappNumber(raw);
  } catch {
    return null;
  }
}

export function MemberRequestForm({
  initialFullName = '',
  initialBusinessName = '',
  initialPhoneWa = '',
  onSuccess,
  onCancel,
}: MemberRequestFormProps) {
  const router = useRouter();
  const [businessName, setBusinessName] = useState(initialBusinessName ?? '');
  const [phoneWa, setPhoneWa] = useState(initialPhoneWa ?? '');
  const [fullName, setFullName] = useState(initialFullName);
  const [normalizedWaPreview, setNormalizedWaPreview] = useState<string | null>(
    () => (initialPhoneWa ? tryNormalizeWa(initialPhoneWa) : null),
  );
  const [businessError, setBusinessError] = useState<string | null>(null);
  const [waError, setWaError] = useState<string | null>(null);
  const [fullNameError, setFullNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleWaBlur = () => {
    const trimmed = phoneWa.trim();
    if (!trimmed) {
      setNormalizedWaPreview(null);
      return;
    }
    try {
      const normalized = normalizeWhatsappNumber(trimmed);
      setNormalizedWaPreview(normalized);
      setWaError(null);
    } catch (err) {
      setNormalizedWaPreview(null);
      setWaError(
        err instanceof Error
          ? err.message
          : 'Nomor WhatsApp tidak valid. Gunakan format 08... atau 628....',
      );
    }
  };

  const handleBusinessBlur = () => {
    const trimmed = businessName.trim();
    if (trimmed.length === 0 && !businessError) return;
    if (trimmed.length < 2) {
      setBusinessError('Nama usaha atau kedai minimal 2 karakter.');
    } else {
      setBusinessError(null);
    }
  };

  const handleFullNameBlur = () => {
    const trimmed = fullName.trim();
    if (trimmed.length === 0) {
      setFullNameError(null);
      return;
    }
    if (trimmed.length < 2) {
      setFullNameError('Nama penanggung jawab minimal 2 karakter.');
    } else {
      setFullNameError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const cleanBusiness = businessName.trim();
    const cleanWa = phoneWa.trim();
    const cleanFullName = fullName.trim();

    let hasClientError = false;
    if (cleanBusiness.length < 2) {
      setBusinessError('Nama usaha atau kedai minimal 2 karakter.');
      hasClientError = true;
    }

    let normalizedWa = '';
    if (!cleanWa) {
      setWaError('Nomor WhatsApp aktif wajib diisi.');
      hasClientError = true;
    } else {
      try {
        normalizedWa = normalizeWhatsappNumber(cleanWa);
        setNormalizedWaPreview(normalizedWa);
      } catch (err) {
        setWaError(
          err instanceof Error
            ? err.message
            : 'Nomor WhatsApp tidak valid. Gunakan format 08... atau 628....',
        );
        hasClientError = true;
      }
    }

    if (cleanFullName.length > 0 && cleanFullName.length < 2) {
      setFullNameError('Nama penanggung jawab minimal 2 karakter.');
      hasClientError = true;
    }

    if (hasClientError) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch('/api/me/member-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: cleanBusiness,
          phoneWa: normalizedWa,
          ...(cleanFullName.length >= 2 ? { fullName: cleanFullName } : {}),
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as
        | UserProfileDto
        | { error?: string };

      if (!response.ok || !('memberStatus' in payload)) {
        throw new Error(
          (payload as { error?: string }).error ??
            'Gagal mengajukan keanggotaan member B2B.',
        );
      }

      onSuccess(payload);
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal mengajukan keanggotaan member B2B.',
      );
      setIsSubmitting(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)]/65 p-4"
    >
      {submitError && (
        <div
          role="alert"
          className="rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--color-danger)]"
        >
          {submitError}
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="member-business-name"
          className="block text-sm font-semibold text-[var(--color-text-primary)]"
        >
          Nama Usaha / Kedai
        </label>
        <input
          id="member-business-name"
          name="businessName"
          type="text"
          required
          minLength={2}
          maxLength={120}
          aria-invalid={businessError ? 'true' : 'false'}
          aria-describedby={businessError ? 'member-business-error' : undefined}
          placeholder="Contoh: Kedai Kopi Sudirman"
          value={businessName}
          onBlur={handleBusinessBlur}
          onChange={(event) => {
            setBusinessName(event.target.value);
            if (businessError) setBusinessError(null);
          }}
          className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
        />
        {businessError && (
          <p
            id="member-business-error"
            className="text-xs font-medium text-[var(--color-danger)]"
          >
            {businessError}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="member-phone-wa"
          className="block text-sm font-semibold text-[var(--color-text-primary)]"
        >
          Nomor WhatsApp Aktif
        </label>
        <input
          id="member-phone-wa"
          name="phoneWa"
          type="tel"
          required
          autoComplete="tel"
          inputMode="tel"
          aria-invalid={waError ? 'true' : 'false'}
          aria-describedby={waError ? 'member-wa-error' : 'member-wa-help'}
          placeholder="081234567890"
          value={phoneWa}
          onBlur={handleWaBlur}
          onChange={(event) => {
            setPhoneWa(event.target.value);
            if (waError) setWaError(null);
          }}
          className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
        />
        {waError ? (
          <p
            id="member-wa-error"
            className="text-xs font-medium text-[var(--color-danger)]"
          >
            {waError}
          </p>
        ) : (
          <p
            id="member-wa-help"
            className="text-xs text-[var(--color-text-secondary)]"
          >
            {normalizedWaPreview
              ? `Format tersimpan: ${normalizedWaPreview}`
              : 'Gunakan format 08... atau 628... untuk konfirmasi kemitraan.'}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="member-full-name"
          className="block text-sm font-semibold text-[var(--color-text-primary)]"
        >
          Nama Penanggung Jawab
        </label>
        <input
          id="member-full-name"
          name="fullName"
          type="text"
          maxLength={120}
          autoComplete="name"
          aria-invalid={fullNameError ? 'true' : 'false'}
          aria-describedby={fullNameError ? 'member-full-name-error' : undefined}
          placeholder="Nama pemilik atau penanggung jawab"
          value={fullName}
          onBlur={handleFullNameBlur}
          onChange={(event) => {
            setFullName(event.target.value);
            if (fullNameError) setFullNameError(null);
          }}
          className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/60 bg-[var(--color-bg-surface)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--ptw-bark-500)]"
        />
        {fullNameError && (
          <p
            id="member-full-name-error"
            className="text-xs font-medium text-[var(--color-danger)]"
          >
            {fullNameError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-[var(--color-bg-anchor-deep)]"
        >
          {isSubmitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan'}
        </button>

        {onCancel && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
          >
            Batal
          </button>
        )}
      </div>
    </form>
  );
}
