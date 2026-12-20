'use client';

import React, { useMemo, useState } from 'react';
import { X, Coffee, Save, Trash2 } from 'lucide-react';
import type { BrewCoffeeProduct } from '@/context/BrewSpaceProvider';

interface ProductManagementModalProps {
  productToEdit?: BrewCoffeeProduct | null;
  onSaved: () => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

type VariantSize = 200 | 500 | 1000;

interface VariantFormRow {
  sizeGrams: VariantSize;
  label: string;
  enabled: boolean;
  priceRegular: string;
  priceMember: string;
  initialStock: string;
  sku: string;
  variantId?: string;
  version?: number;
  stock?: number;
  weightGrams: number;
}

const ROAST_TO_ID: Record<string, string> = {
  Light: 'light',
  'Light-Med': 'light-med',
  Medium: 'medium',
  'Medium-Dark': 'medium-dark',
};

const CATEGORY_OPTIONS = [
  { id: 'premium-espresso', label: 'Premium Espresso Blend', defaultImage: '/assets/patawi-fijne-dag.jpg' },
  { id: 'komersial-espresso', label: 'Komersial Espresso Blend', defaultImage: '/assets/patawi-mazzel-dragger.jpg' },
  { id: 'robusta', label: 'Robusta', defaultImage: '/assets/patawi-robusta.jpg' },
] as const;

const SIZE_TO_WEIGHT: Record<VariantSize, number> = {
  200: 240,
  500: 560,
  1000: 1100,
};

function buildDefaultRows(productToEdit?: BrewCoffeeProduct | null): VariantFormRow[] {
  const sizes: VariantSize[] = [200, 500, 1000];
  const existing = productToEdit?.variants ?? [];
  const hasExisting = existing.length > 0;
  return sizes.map((size) => {
    const match = existing.find((v) => v.sizeGrams === size);
    return {
      sizeGrams: size,
      label: size === 1000 ? '1000g (1kg)' : `${size}g`,
      enabled: hasExisting ? Boolean(match && match.isActive !== false) : true,
      priceRegular: match ? String(match.priceRegular) : '',
      priceMember: match ? String(match.priceMember) : '',
      initialStock: '',
      sku: match?.sku ?? '',
      variantId: match?.id,
      version: match?.version,
      stock: match?.stock,
      weightGrams: match?.weightGrams ?? SIZE_TO_WEIGHT[size],
    };
  });
}

function parsePositiveInt(value: string): number {
  const n = parseInt(value.replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : NaN;
}

export const ProductManagementModal: React.FC<ProductManagementModalProps> = ({
  productToEdit,
  onSaved,
  onShowToast,
  onClose,
}) => {
  const isEdit = Boolean(productToEdit);

  const initialCategory =
    (productToEdit?.categoryId as (typeof CATEGORY_OPTIONS)[number]['id'] | null) ??
    'premium-espresso';

  const [name, setName] = useState(productToEdit?.name || '');
  const [categoryId, setCategoryId] = useState<(typeof CATEGORY_OPTIONS)[number]['id']>(
    CATEGORY_OPTIONS.some((c) => c.id === initialCategory) ? initialCategory : 'premium-espresso',
  );
  const [region, setRegion] = useState(productToEdit?.region || 'BLEND INDONESIA');
  const [altitude, setAltitude] = useState(productToEdit?.altitude || '1.200 - 1.500 MDPL');
  const [roastLevel, setRoastLevel] = useState(productToEdit?.roastLevel || 'Medium');
  const [process, setProcess] = useState(productToEdit?.process || 'House Blend');
  const [flavorNotesStr, setFlavorNotesStr] = useState(
    productToEdit?.flavorNotes.join(', ') || 'Dark Cocoa, Caramel, Nutty',
  );
  const [cuppingScore, setCuppingScore] = useState(
    productToEdit?.scores.cuppingScore.toString() || '84.0',
  );
  const [acidity, setAcidity] = useState(productToEdit?.scores.acidity || 'Medium');
  const [body, setBody] = useState(productToEdit?.scores.body || 'Bold');
  const [sweetness, setSweetness] = useState(productToEdit?.scores.sweetness || 'Sedang');
  const [tag, setTag] = useState(productToEdit?.tag || 'Fresh Batch');
  const [variantRows, setVariantRows] = useState<VariantFormRow[]>(() => buildDefaultRows(productToEdit));
  const [saving, setSaving] = useState(false);

  const categoryMeta = useMemo(
    () => CATEGORY_OPTIONS.find((c) => c.id === categoryId) ?? CATEGORY_OPTIONS[0],
    [categoryId],
  );

  const updateRow = (sizeGrams: VariantSize, patch: Partial<VariantFormRow>) => {
    setVariantRows((rows) => rows.map((r) => (r.sizeGrams === sizeGrams ? { ...r, ...patch } : r)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onShowToast('Nama produk wajib diisi.');
      return;
    }

    const enabledRows = variantRows.filter((r) => r.enabled);
    if (enabledRows.length === 0) {
      onShowToast('Pilih minimal 1 ukuran varian.');
      return;
    }

    for (const row of enabledRows) {
      const reg = parsePositiveInt(row.priceRegular);
      const mem = parsePositiveInt(row.priceMember);
      if (!Number.isInteger(reg) || reg <= 0 || !Number.isInteger(mem) || mem <= 0) {
        onShowToast(`Harga ${row.label} harus angka bulat positif.`);
        return;
      }
      if (mem > reg) {
        onShowToast(`Harga member ${row.label} tidak boleh lebih besar dari harga regular.`);
        return;
      }
    }

    setSaving(true);
    try {
      const notesArray = flavorNotesStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const roastId = ROAST_TO_ID[roastLevel] || 'medium';
      const randHex =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
          : Math.floor(Math.random() * 0xffffff)
              .toString(16)
              .padStart(6, '0')
              .toUpperCase();
      const skuPrefix = `PTW-${name
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6)}-${randHex}`;

      const variants = enabledRows.map((row) => {
        const priceRegular = parsePositiveInt(row.priceRegular);
        const priceMember = parsePositiveInt(row.priceMember);
        return {
          ...(row.variantId ? { id: row.variantId, version: row.version } : {}),
          sku: row.sku || `${skuPrefix}-${row.sizeGrams}`,
          sizeGrams: row.sizeGrams,
          weightGrams: row.weightGrams || SIZE_TO_WEIGHT[row.sizeGrams],
          priceRegular,
          priceMember,
          isActive: true,
        };
      });

      const payload = {
        ...(isEdit && productToEdit ? { id: productToEdit.id, version: productToEdit.version } : {}),
        categoryId,
        roastId,
        name: name.trim(),
        description:
          productToEdit?.description || `${name.trim()} (${process}) dari ${region.trim()}`,
        tastingNotes: notesArray.join(', '),
        imageUrl: productToEdit?.image || categoryMeta.defaultImage,
        isActive: true,
        region: region.trim().toUpperCase(),
        altitude: altitude.trim(),
        process,
        flavorNotes: notesArray.length ? notesArray : ['Specialty Grade'],
        acidityScore: acidity,
        bodyScore: body,
        sweetnessScore: sweetness,
        cuppingScore: parseFloat(cuppingScore) || 84.0,
        roastDateLabel: 'Sangrai: Fresh Batch',
        rating: productToEdit?.rating || 4.8,
        badgeTag: tag.trim() || null,
        brewMethods: [categoryMeta.label, 'Espresso'],
        variants,
      };

      const res = await fetch(
        isEdit && productToEdit
          ? `/api/admin/products/${encodeURIComponent(productToEdit.id)}`
          : '/api/admin/products',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const json = (await res.json()) as {
        product?: { variants?: Array<{ id: string; sizeGrams: number }> };
        error?: string;
      };
      if (!res.ok) {
        onShowToast(json.error || 'Gagal menyimpan produk.');
        return;
      }

      if (!isEdit && json.product?.variants?.length) {
        const stockAdjustments = enabledRows
          .map((row) => {
            const qty = parseInt(row.initialStock.replace(/\D/g, ''), 10);
            const createdVariant = json.product?.variants?.find(
              (v) => v.sizeGrams === row.sizeGrams,
            );
            return createdVariant && Number.isInteger(qty) && qty > 0
              ? { variantId: createdVariant.id, qty }
              : null;
          })
          .filter((x): x is { variantId: string; qty: number } => Boolean(x));

        for (const adj of stockAdjustments) {
          await fetch(
            `/api/admin/variants/${encodeURIComponent(adj.variantId)}/stock`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                delta: adj.qty,
                reason: 'admin_adjust',
                note: 'Stok awal saat tambah produk baru',
              }),
            },
          );
        }
      }

      onShowToast(
        isEdit
          ? `Biji kopi "${name}" berhasil diperbarui.`
          : `Biji kopi "${name}" berhasil ditambahkan ke katalog.`,
      );
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!productToEdit) return;
    if (!window.confirm(`Nonaktifkan dan hapus "${productToEdit.name}" dari katalog aktif?`)) {
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(productToEdit.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        onShowToast(err.error || 'Gagal menghapus produk.');
        return;
      }
      onShowToast(`Produk "${productToEdit.name}" telah dihapus.`);
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in select-none"
      onClick={onClose}
    >
      <div
        className="depth-card rim-light bg-white rounded-3xl max-w-[560px] w-full p-5 sm:p-6 shadow-2xl border border-[#ECE4DA] max-h-[92vh] overflow-y-auto no-scrollbar relative animate-in zoom-in-95 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3.5 border-b border-[#ECE4DA]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#26160F] text-[#FDB882] flex items-center justify-center shadow-xs shrink-0 border border-[#382015]">
              <Coffee className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-[19px] font-bold text-[#26160F]">
                {isEdit ? 'Edit Biji Kopi & Harga' : 'Tambah Biji Kopi Baru'}
              </h3>
              <p className="text-[11px] text-[#75645C]">Patawi Roastery Admin</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#FAF7F2] hover:bg-[#EFE8E0] text-[#75645C] hover:text-[#26160F] flex items-center justify-center transition-colors cursor-pointer border border-[#ECE4DA]"
            aria-label="Tutup Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs text-[#26160F]">
          <div>
            <label className="text-[11px] font-bold text-[#75645C] block mb-1">Nama Produk *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: FIJNE DAG 55"
              required
              className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3.5 py-2.5 text-xs text-[#26160F] focus:outline-hidden focus:border-[#C86826] min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">Kategori Resmi</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value as (typeof CATEGORY_OPTIONS)[number]['id'])}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2 text-xs min-h-[44px]"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">Profil Sangrai</label>
              <select
                value={roastLevel}
                onChange={(e) => setRoastLevel(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2 text-xs min-h-[44px]"
              >
                <option value="Light">Light</option>
                <option value="Light-Med">Light-Med</option>
                <option value="Medium">Medium</option>
                <option value="Medium-Dark">Medium-Dark</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">Asal Daerah (Region)</label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2.5 text-xs text-[#26160F] min-h-[44px]"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">Ketinggian (MDPL)</label>
              <input
                type="text"
                value={altitude}
                onChange={(e) => setAltitude(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2.5 text-xs text-[#26160F] min-h-[44px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">Proses Pascapanen</label>
              <select
                value={process}
                onChange={(e) => setProcess(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2 text-xs min-h-[44px]"
              >
                <option value="House Blend">House Blend</option>
                <option value="Commercial Blend">Commercial Blend</option>
                <option value="Natural">Natural</option>
                <option value="Washed">Washed</option>
                <option value="Anaerobic">Anaerobic</option>
                <option value="Anaerobic Honey">Anaerobic Honey</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">Badge Tag</label>
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2.5 text-xs font-bold text-[#26160F] min-h-[44px]"
              />
            </div>
          </div>

          <div className="bg-[#FDF3EB] p-3.5 rounded-2xl border border-[#FDB882]/40 space-y-3">
            <div>
              <p className="text-[11px] font-bold text-[#865225]">Varian & Harga Resmi (Rp)</p>
              <p className="text-[10px] text-[#7A5A4A] mt-0.5">Aktifkan ukuran yang dijual saja. Harga member tidak boleh lebih tinggi dari harga regular.</p>
            </div>
            {variantRows.map((row) => (
              <div key={row.sizeGrams} className="bg-white/80 border border-[#ECDCCF] rounded-xl p-3 space-y-2">
                <label className="flex items-center gap-2 text-[11px] font-bold text-[#4A352A]">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(e) => updateRow(row.sizeGrams, { enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#C86826]"
                  />
                  {row.label}
                  {row.sku ? <span className="ml-auto text-[10px] font-normal text-[#8A7568]">{row.sku}</span> : null}
                </label>
                <div className={isEdit ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-3 gap-2.5'}>
                  <div>
                    <label className="text-[10px] font-bold text-[#75645C] block mb-1">Harga Regular</label>
                    <input
                      type="number"
                      min={0}
                      value={row.priceRegular}
                      onChange={(e) => updateRow(row.sizeGrams, { priceRegular: e.target.value })}
                      disabled={!row.enabled}
                      className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2.5 font-serif text-sm font-bold text-[#26160F] min-h-[42px] disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#75645C] block mb-1">Harga Member</label>
                    <input
                      type="number"
                      min={0}
                      value={row.priceMember}
                      onChange={(e) => updateRow(row.sizeGrams, { priceMember: e.target.value })}
                      disabled={!row.enabled}
                      className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2.5 font-serif text-sm font-bold text-[#26160F] min-h-[42px] disabled:opacity-50"
                    />
                  </div>
                  {!isEdit && (
                    <div>
                      <label className="text-[10px] font-bold text-[#75645C] block mb-1">Stok Awal (Opsional)</label>
                      <input
                        type="number"
                        min={0}
                        value={row.initialStock}
                        placeholder="0"
                        onChange={(e) => updateRow(row.sizeGrams, { initialStock: e.target.value })}
                        disabled={!row.enabled}
                        className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2.5 font-serif text-sm font-bold text-[#26160F] min-h-[42px] disabled:opacity-50"
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#75645C] block mb-1">Tasting / Flavor Notes (pisahkan dengan koma)</label>
            <input
              type="text"
              value={flavorNotesStr}
              onChange={(e) => setFlavorNotesStr(e.target.value)}
              className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3.5 py-2.5 text-xs min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] font-bold text-[#75645C] block mb-1">Cupping</label>
              <input
                type="number"
                step="0.5"
                value={cuppingScore}
                onChange={(e) => setCuppingScore(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-2.5 py-2 text-xs min-h-[40px]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#75645C] block mb-1">Keasaman</label>
              <input
                type="text"
                value={acidity}
                onChange={(e) => setAcidity(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-2.5 py-2 text-xs min-h-[40px]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#75645C] block mb-1">Ketebalan</label>
              <input
                type="text"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-2.5 py-2 text-xs min-h-[40px]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#75645C] block mb-1">Manis</label>
              <input
                type="text"
                value={sweetness}
                onChange={(e) => setSweetness(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-2.5 py-2 text-xs min-h-[40px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            {isEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="min-h-[44px] px-4 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[44px] bg-[#26160F] hover:bg-[#C86826] disabled:opacity-60 text-white py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4 text-[#FDB882]" />
              {saving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Produk'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
