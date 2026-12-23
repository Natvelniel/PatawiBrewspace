'use client';

import {
  CircleNotch,
  Plus,
  Trash,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState } from 'react';
import { extractApiErrorMessage } from '@/components/admin/admin-labels';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';
import type {
  CategoryDto,
  ProductDto,
  RoastLevelDto,
} from '@/lib/types/domain';
import { isSafeImageUrl } from '@/lib/validators/common';

export interface ProductEditorDrawerProps {
  open: boolean;
  product: ProductDto | null;
  categories: CategoryDto[];
  roastLevels: RoastLevelDto[];
  triggerElement?: HTMLElement | null;
  onClose: () => void;
  onSaved: (product: ProductDto, mode: 'create' | 'edit') => void;
  onReloadRequested?: () => void;
}

interface VariantFormDraft {
  localKey: string;
  id?: string;
  version?: number;
  sku: string;
  sizeGrams: string;
  weightGrams: string;
  priceRegular: string;
  priceMember: string;
  isActive: boolean;
  readOnlyStock?: number;
}

const PRESET_IMAGES = [
  { label: 'Fijne Dag', url: '/assets/patawi-fijne-dag.jpg' },
  { label: 'Mazzel Dragger', url: '/assets/patawi-mazzel-dragger.jpg' },
  { label: 'Robusta', url: '/assets/patawi-robusta.jpg' },
  { label: 'Default', url: '/img/placeholder-bean.svg' },
] as const;

function buildInitialVariants(product: ProductDto | null): VariantFormDraft[] {
  if (!product || product.variants.length === 0) {
    return [
      {
        localKey: 'new-0',
        sku: '',
        sizeGrams: '200',
        weightGrams: '240',
        priceRegular: '',
        priceMember: '',
        isActive: true,
      },
    ];
  }
  return product.variants.map((v, idx) => ({
    localKey: v.id || `existing-${idx}`,
    id: v.id,
    version: v.version,
    sku: v.sku,
    sizeGrams: String(v.sizeGrams),
    weightGrams: String(v.weightGrams),
    priceRegular: String(v.priceRegular),
    priceMember: String(v.priceMember),
    isActive: v.isActive,
    readOnlyStock: v.stock,
  }));
}

function ProductEditorDialog({
  open,
  product,
  categories,
  roastLevels,
  triggerElement,
  onCaptureOpener,
  onClose,
  onSaved,
  onReloadRequested,
}: ProductEditorDrawerProps & {
  onCaptureOpener: (opener: HTMLElement | null) => void;
}) {
  const isEdit = product !== null;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const dataState = open && entered ? 'open' : 'closed';

  useDialogKeyTrap({
    dialogRef,
    initialFocusRef: closeButtonRef,
    triggerElement,
    onCaptureOpener,
    onClose,
  });

  const [name, setName] = useState(product?.name ?? '');
  const [slugId, setSlugId] = useState('');
  const [categoryId, setCategoryId] = useState(
    product?.categoryId ?? categories[0]?.id ?? '',
  );
  const [roastId, setRoastId] = useState(
    product?.roastId ?? roastLevels[0]?.id ?? '',
  );
  const [imageUrl, setImageUrl] = useState(
    product?.imageUrl ?? '/img/placeholder-bean.svg',
  );
  const [tastingNotes, setTastingNotes] = useState(product?.tastingNotes ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const [variants, setVariants] = useState<VariantFormDraft[]>(() =>
    buildInitialVariants(product),
  );
  const [nextVariantSeq, setNextVariantSeq] = useState(1);

  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isVersionConflict, setIsVersionConflict] = useState(false);

  const handleImageFileUpload = async (file: File | undefined) => {
    if (!file || isUploading) return;
    setErrorMessage(null);
    setUploadNotice(null);

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setErrorMessage('Format foto tidak didukung. Pilih file JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMessage('Ukuran foto maksimal 2 MB.');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/products/upload', {
        method: 'POST',
        body: formData,
      });
      const payload = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !payload.url) {
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal mengunggah foto produk.'),
        );
      }
      setImageUrl(payload.url);
      setPreviewFailed(false);
      setUploadNotice('Foto berhasil diunggah. Klik Simpan untuk menerapkan ke produk.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mengunggah foto produk.',
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const updateVariant = (
    localKey: string,
    patch: Partial<VariantFormDraft>,
  ) => {
    setVariants((prev) =>
      prev.map((item) =>
        item.localKey === localKey ? { ...item, ...patch } : item,
      ),
    );
    setErrorMessage(null);
  };

  const addVariantRow = () => {
    if (variants.length >= 20) return;
    setVariants((prev) => [
      ...prev,
      {
        localKey: `new-${nextVariantSeq}`,
        sku: '',
        sizeGrams: '500',
        weightGrams: '560',
        priceRegular: '',
        priceMember: '',
        isActive: true,
      },
    ]);
    setNextVariantSeq((n) => n + 1);
    setErrorMessage(null);
  };

  const removeVariantRow = (localKey: string) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((item) => item.localKey !== localKey));
    setErrorMessage(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setErrorMessage('Nama produk minimal 2 karakter.');
      return;
    }
    if (!categoryId.trim()) {
      setErrorMessage('Kategori wajib dipilih.');
      return;
    }
    if (!roastId.trim()) {
      setErrorMessage('Level roast wajib dipilih.');
      return;
    }
    const trimmedImg = imageUrl.trim();
    if (!isSafeImageUrl(trimmedImg)) {
      setErrorMessage(
        'URL gambar harus berupa path /assets/... atau /img/..., atau URL publik HTTPS Supabase Storage.',
      );
      return;
    }
    const trimmedSlugId = slugId.trim();
    if (!isEdit && trimmedSlugId !== '') {
      if (trimmedSlugId.length < 2 || trimmedSlugId.length > 80) {
        setErrorMessage('Slug ID produk harus 2 hingga 80 karakter.');
        return;
      }
      if (!/^[a-z0-9-]+$/.test(trimmedSlugId)) {
        setErrorMessage(
          'Slug ID produk hanya boleh huruf kecil, angka, dan tanda hubung (-).',
        );
        return;
      }
    }

    const seenSizes = new Set<number>();
    const seenSkus = new Set<string>();
    const parsedVariants: Array<{
      id?: string;
      sku: string;
      sizeGrams: number;
      weightGrams: number;
      priceRegular: number;
      priceMember: number;
      isActive: boolean;
      version?: number;
    }> = [];

    for (let idx = 0; idx < variants.length; idx++) {
      const v = variants[idx];
      const sku = v.sku.trim();
      const sizeGrams = Number(v.sizeGrams);
      const weightGrams = Number(v.weightGrams);
      const priceRegular = Number(v.priceRegular);
      const priceMember = Number(v.priceMember);

      if (!/^[A-Za-z0-9_-]{2,64}$/.test(sku)) {
        setErrorMessage(
          `Varian #${idx + 1}: SKU minimal 2 karakter (huruf, angka, -, _).`,
        );
        return;
      }
      if (!Number.isInteger(sizeGrams) || sizeGrams <= 0) {
        setErrorMessage(
          `Varian #${idx + 1}: Ukuran kemasan (gram) harus bilangan bulat > 0.`,
        );
        return;
      }
      if (!Number.isInteger(weightGrams) || weightGrams < sizeGrams) {
        setErrorMessage(
          `Varian #${idx + 1}: Berat kirim harus minimal sama dengan ukuran kemasan.`,
        );
        return;
      }
      if (!Number.isInteger(priceRegular) || priceRegular <= 0) {
        setErrorMessage(
          `Varian #${idx + 1}: Harga regular harus bilangan bulat > 0.`,
        );
        return;
      }
      if (!Number.isInteger(priceMember) || priceMember <= 0) {
        setErrorMessage(
          `Varian #${idx + 1}: Harga member harus bilangan bulat > 0.`,
        );
        return;
      }
      if (priceMember > priceRegular) {
        setErrorMessage(
          `Varian #${idx + 1}: Harga member tidak boleh melebihi harga regular.`,
        );
        return;
      }

      if (seenSizes.has(sizeGrams)) {
        setErrorMessage('Ukuran gram varian tidak boleh duplikat dalam satu produk.');
        return;
      }
      seenSizes.add(sizeGrams);

      const upperSku = sku.toUpperCase();
      if (seenSkus.has(upperSku)) {
        setErrorMessage('SKU varian tidak boleh duplikat.');
        return;
      }
      seenSkus.add(upperSku);

      parsedVariants.push({
        ...(v.id ? { id: v.id } : {}),
        sku,
        sizeGrams,
        weightGrams,
        priceRegular,
        priceMember,
        isActive: v.isActive,
        ...(v.version !== undefined ? { version: v.version } : {}),
      });
    }

    const requestBody = {
      ...(isEdit
        ? { id: product.id, version: product.version }
        : trimmedSlugId
          ? { id: trimmedSlugId }
          : {}),
      categoryId: categoryId.trim(),
      roastId: roastId.trim(),
      name: trimmedName,
      description: description.trim(),
      tastingNotes: tastingNotes.trim(),
      imageUrl: trimmedImg,
      isActive,
      variants: parsedVariants,
    };

    setIsSaving(true);
    setErrorMessage(null);
    setIsVersionConflict(false);

    try {
      const response = await fetch('/api/admin/products', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        product?: ProductDto;
        error?: string;
      };
      if (!response.ok || !payload.product) {
        if (response.status === 409) {
          setIsVersionConflict(true);
        }
        throw new Error(
          extractApiErrorMessage(payload, 'Gagal menyimpan data produk.'),
        );
      }

      onSaved(payload.product, isEdit ? 'edit' : 'create');
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan data produk.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end overscroll-contain ${
        open ? '' : 'pointer-events-none'
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup editor produk"
        onClick={onClose}
        data-state={dataState}
        className="ptw-drawer-backdrop fixed inset-0 bg-[var(--color-bg-anchor-deep)]/60"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-state={dataState}
        className="ptw-drawer-right relative z-10 flex h-full w-full max-w-2xl flex-col bg-[var(--color-bg-surface)] shadow-[-12px_0_40px_rgba(22,12,7,0.24)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4 sm:px-6">
          <div className="min-w-0 space-y-1">
            <h2
              id={titleId}
              className="font-sans text-lg font-bold tracking-tight text-[var(--color-text-primary)]"
            >
              {isEdit ? `Edit Produk: ${product.name}` : 'Tambah Produk Baru'}
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {isEdit
                ? `ID: ${product.id} · v${product.version}. Perubahan stok dilakukan lewat tombol Adjust Stok.`
                : 'Varian baru dibuat dengan stok awal 0. Atur stok setelah produk tersimpan melalui Adjust Stok (+/-).'}
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Tutup editor produk"
            onClick={onClose}
            className="ptw-btn-press inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-soft)] text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-oat)]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col justify-between overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
        >
          <div className="space-y-5">
            {errorMessage && (
              <div
                role="alert"
                ref={(el) => {
                  if (el && typeof el.scrollIntoView === 'function') {
                    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }
                }}
                className="space-y-2 rounded-[var(--ptw-radius-sm)] border border-[var(--color-danger)]/40 bg-[var(--color-danger-bg)] px-3.5 py-3 text-sm text-[var(--color-danger)]"
              >
                <p className="font-semibold">{errorMessage}</p>
                {isVersionConflict && onReloadRequested && (
                  <button
                    type="button"
                    onClick={() => {
                      onReloadRequested();
                      onClose();
                    }}
                    className="inline-flex min-h-[44px] items-center rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-bg-canvas)]"
                  >
                    Muat Ulang Data Terbaru
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="prod-name"
                  className="block text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  Nama Produk
                </label>
                <input
                  id="prod-name"
                  type="text"
                  maxLength={120}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Contoh: Gayo Honey Natural"
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
                />
              </div>

              {!isEdit && (
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="prod-slug"
                    className="block text-sm font-semibold text-[var(--color-text-primary)]"
                  >
                    Slug ID Produk (Opsional)
                  </label>
                  <input
                    id="prod-slug"
                    type="text"
                    maxLength={80}
                    value={slugId}
                    onChange={(e) => setSlugId(e.target.value)}
                    placeholder="Kosongkan untuk otomatis dari nama produk"
                    className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="prod-category"
                  className="block text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  Kategori
                </label>
                <select
                  id="prod-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="prod-roast"
                  className="block text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  Level Roast
                </label>
                <select
                  id="prod-roast"
                  value={roastId}
                  onChange={(e) => setRoastId(e.target.value)}
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
                >
                  {roastLevels.map((roast) => (
                    <option key={roast.id} value={roast.id}>
                      {roast.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                    Foto Produk
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    Rasio ideal 1:1 · JPG/PNG/WebP maks. 2 MB
                  </span>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    void handleImageFileUpload(e.dataTransfer.files?.[0]);
                  }}
                  className={`flex flex-col gap-4 rounded-[var(--ptw-radius-md)] border border-dashed p-3.5 transition-colors duration-150 sm:flex-row sm:items-center ${
                    isDraggingFile
                      ? 'border-[var(--color-accent)] bg-[#FDF3EB]'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-bg-soft)]'
                  }`}
                >
                  <div className="ptw-admin-img h-24 w-24 shrink-0 overflow-hidden rounded-[var(--ptw-radius-md)] bg-white">
                    <img
                      src={
                        !previewFailed && isSafeImageUrl(imageUrl)
                          ? imageUrl
                          : '/img/placeholder-bean.svg'
                      }
                      alt="Pratinjau foto produk"
                      width={96}
                      height={96}
                      onError={() => setPreviewFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        id="prod-image-file"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) =>
                          void handleImageFileUpload(e.target.files?.[0])
                        }
                        className="sr-only"
                      />
                      <button
                        type="button"
                        disabled={isUploading}
                        aria-busy={isUploading}
                        onClick={() => fileInputRef.current?.click()}
                        className="ptw-btn-espresso ptw-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] px-4 text-xs font-semibold"
                      >
                        {isUploading ? (
                          <CircleNotch
                            size={15}
                            weight="bold"
                            aria-hidden="true"
                            className="motion-safe:animate-spin"
                          />
                        ) : (
                          <UploadSimple size={15} weight="bold" aria-hidden="true" />
                        )}
                        <span>
                          {isUploading ? 'Mengunggah...' : 'Upload Foto'}
                        </span>
                      </button>
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        atau seret file ke area ini
                      </span>
                    </div>

                    {uploadNotice && (
                      <p
                        role="status"
                        className="text-xs font-medium text-[var(--color-success)]"
                      >
                        {uploadNotice}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs text-[var(--color-text-muted)]">
                        Cepat:
                      </span>
                      {PRESET_IMAGES.map((preset) => {
                        const selected = imageUrl === preset.url;
                        return (
                          <button
                            key={preset.url}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setImageUrl(preset.url);
                              setPreviewFailed(false);
                              setUploadNotice(null);
                              setErrorMessage(null);
                            }}
                            className={`inline-flex min-h-[36px] items-center rounded-[var(--ptw-radius-sm)] px-2.5 text-xs font-medium transition-colors duration-150 ${
                              selected
                                ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-ivory-50)]'
                                : 'border border-[var(--color-border-strong)] bg-white text-[var(--color-text-primary)] hover:bg-[var(--color-bg-oat)]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="prod-image"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    URL Gambar
                  </label>
                  <input
                    id="prod-image"
                    type="text"
                    value={imageUrl}
                    onChange={(e) => {
                      setImageUrl(e.target.value);
                      setPreviewFailed(false);
                      setUploadNotice(null);
                      setErrorMessage(null);
                    }}
                    placeholder="/assets/patawi-fijne-dag.jpg atau URL Supabase Storage"
                    className="ptw-admin-input min-h-[44px] w-full rounded-[var(--ptw-radius-md)] px-3.5 py-2 font-mono text-xs text-[var(--color-text-primary)]"
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="prod-notes"
                  className="block text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  Catatan Rasa (Tasting Notes)
                </label>
                <input
                  id="prod-notes"
                  type="text"
                  maxLength={500}
                  value={tastingNotes}
                  onChange={(e) => setTastingNotes(e.target.value)}
                  placeholder="Contoh: Karamel manis, aprikot, cokelat susu"
                  className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="prod-desc"
                  className="block text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  Deskripsi Produk
                </label>
                <textarea
                  id="prod-desc"
                  rows={4}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Asal biji, proses pascapanen, dan karakter seduhan."
                  className="ptw-admin-input w-full resize-y rounded-[var(--ptw-radius-md)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--color-text-primary)]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm font-semibold text-[var(--color-text-primary)]">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-text-primary)]"
                  />
                  <span>Tampilkan produk di katalog publik</span>
                </label>
              </div>
            </div>

            <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-sans text-base font-bold tracking-tight text-[var(--color-text-primary)]">
                    Varian Ukuran & Harga
                  </h3>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Harga tidak mengubah stok. Gunakan Adjust Stok untuk mutasi
                    inventaris.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={variants.length >= 20}
                  onClick={addVariantRow}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/50 bg-[var(--color-bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-border)]"
                >
                  <Plus size={15} weight="bold" aria-hidden="true" />
                  <span>Tambah Varian</span>
                </button>
              </div>

              <div className="space-y-3">
                {variants.map((variant, idx) => (
                  <div
                    key={variant.localKey}
                    className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-canvas)]/45 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--color-text-primary)]">
                          Varian #{idx + 1}
                        </span>
                        {variant.readOnlyStock !== undefined && (
                          <span className="rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-surface)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--color-text-secondary)] border border-[var(--color-border)]">
                            Stok saat ini: {variant.readOnlyStock}
                          </span>
                        )}
                      </div>

                      {variants.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Hapus Varian ${idx + 1}`}
                          onClick={() => removeVariantRow(variant.localKey)}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--ptw-radius-sm)] px-2.5 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]"
                        >
                          <Trash size={15} aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor={`var-sku-${variant.localKey}`}
                          className="block text-xs font-semibold text-[var(--color-text-primary)]"
                        >
                          SKU Varian
                        </label>
                        <input
                          id={`var-sku-${variant.localKey}`}
                          type="text"
                          value={variant.sku}
                          onChange={(e) =>
                            updateVariant(variant.localKey, {
                              sku: e.target.value,
                            })
                          }
                          placeholder="PTW-FIJ-200"
                          className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 py-2 text-sm tabular-nums text-[var(--color-text-primary)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`var-size-${variant.localKey}`}
                          className="block text-xs font-semibold text-[var(--color-text-primary)]"
                        >
                          Ukuran Kemasan (gram)
                        </label>
                        <input
                          id={`var-size-${variant.localKey}`}
                          type="number"
                          min={1}
                          step={1}
                          value={variant.sizeGrams}
                          onChange={(e) =>
                            updateVariant(variant.localKey, {
                              sizeGrams: e.target.value,
                            })
                          }
                          className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 py-2 text-sm tabular-nums text-[var(--color-text-primary)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`var-weight-${variant.localKey}`}
                          className="block text-xs font-semibold text-[var(--color-text-primary)]"
                        >
                          Berat Kirim (gram)
                        </label>
                        <input
                          id={`var-weight-${variant.localKey}`}
                          type="number"
                          min={1}
                          step={1}
                          value={variant.weightGrams}
                          onChange={(e) =>
                            updateVariant(variant.localKey, {
                              weightGrams: e.target.value,
                            })
                          }
                          className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 py-2 text-sm tabular-nums text-[var(--color-text-primary)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`var-reg-${variant.localKey}`}
                          className="block text-xs font-semibold text-[var(--color-text-primary)]"
                        >
                          Harga Regular (Rp)
                        </label>
                        <input
                          id={`var-reg-${variant.localKey}`}
                          type="number"
                          min={1}
                          step={1}
                          value={variant.priceRegular}
                          onChange={(e) =>
                            updateVariant(variant.localKey, {
                              priceRegular: e.target.value,
                            })
                          }
                          className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 py-2 text-sm tabular-nums text-[var(--color-text-primary)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`var-mem-${variant.localKey}`}
                          className="block text-xs font-semibold text-[var(--color-text-primary)]"
                        >
                          Harga Member (Rp)
                        </label>
                        <input
                          id={`var-mem-${variant.localKey}`}
                          type="number"
                          min={1}
                          step={1}
                          value={variant.priceMember}
                          onChange={(e) =>
                            updateVariant(variant.localKey, {
                              priceMember: e.target.value,
                            })
                          }
                          className="min-h-[44px] w-full rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/55 bg-[var(--color-bg-surface)] px-3 py-2 text-sm tabular-nums text-[var(--color-text-primary)]"
                        />
                      </div>
                    </div>

                    <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                      <input
                        type="checkbox"
                        checked={variant.isActive}
                        onChange={(e) =>
                          updateVariant(variant.localKey, {
                            isActive: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[var(--color-text-primary)]"
                      />
                      <span>Varian aktif</span>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--color-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] border border-[var(--ptw-bark-500)]/45 bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-bg-canvas)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              aria-busy={isSaving}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] bg-[var(--btn-primary-bg)] px-5 py-2 text-sm font-semibold text-[var(--btn-primary-fg)] transition-colors duration-150 hover:bg-[var(--btn-primary-hover)] hover:text-white"
            >
              {isSaving
                ? 'Menyimpan...'
                : isEdit
                  ? 'Simpan Perubahan'
                  : 'Simpan Produk Baru'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ProductEditorDrawer({
  open,
  product,
  categories,
  roastLevels,
  triggerElement,
  onClose,
  onSaved,
  onReloadRequested,
}: ProductEditorDrawerProps) {
  const captureOpener = useDialogFocusRestore(open, triggerElement);
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevProduct, setPrevProduct] = useState<ProductDto | null>(product);
  const [createEpoch, setCreateEpoch] = useState(0);
  const [mounted, setMounted] = useState(open);
  const [snapshot, setSnapshot] = useState<ProductDto | null>(product);
  const closeTimerRef = useRef<number | null>(null);

  if (open !== prevOpen || (open && product !== prevProduct)) {
    const isReopeningCreate = open && !prevOpen && !product;
    setPrevOpen(open);
    setPrevProduct(product);
    if (open) {
      setSnapshot(product);
      setMounted(true);
      if (isReopeningCreate) {
        setCreateEpoch((e) => e + 1);
      }
    }
  }

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      return;
    }
    if (mounted) {
      closeTimerRef.current = window.setTimeout(() => {
        setMounted(false);
        closeTimerRef.current = null;
      }, 200);
    }
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open, mounted]);

  if (!mounted) {
    return null;
  }

  return (
    <ProductEditorDialog
      key={snapshot ? snapshot.id : `create-product-${createEpoch}`}
      open={open}
      product={snapshot}
      categories={categories}
      roastLevels={roastLevels}
      triggerElement={triggerElement}
      onCaptureOpener={captureOpener}
      onClose={onClose}
      onSaved={onSaved}
      onReloadRequested={onReloadRequested}
    />
  );
}
