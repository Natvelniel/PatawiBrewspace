'use client';

import React, { useState } from 'react';
import { X, Coffee, Save, Trash2 } from 'lucide-react';
import type { BrewCoffeeProduct } from '@/context/BrewSpaceProvider';

interface ProductManagementModalProps {
  productToEdit?: BrewCoffeeProduct | null;
  onSaved: () => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

const ROAST_TO_ID: Record<string, string> = {
  Light: 'light',
  'Light-Med': 'light-med',
  Medium: 'medium',
  'Medium-Dark': 'medium-dark',
};

export const ProductManagementModal: React.FC<ProductManagementModalProps> = ({
  productToEdit,
  onSaved,
  onShowToast,
  onClose,
}) => {
  const isEdit = Boolean(productToEdit);

  const [name, setName] = useState(productToEdit?.name || '');
  const [region, setRegion] = useState(productToEdit?.region || 'ACEH TENGAH');
  const [altitude, setAltitude] = useState(
    productToEdit?.altitude || '1.500 MDPL',
  );
  const [roastLevel, setRoastLevel] = useState(
    productToEdit?.roastLevel || 'Medium',
  );
  const [process, setProcess] = useState(productToEdit?.process || 'Washed');
  const [flavorNotesStr, setFlavorNotesStr] = useState(
    productToEdit?.flavorNotes.join(', ') || 'Chocolate, Brown Sugar, Citrus',
  );
  const [cuppingScore, setCuppingScore] = useState(
    productToEdit?.scores.cuppingScore.toString() || '86.5',
  );
  const [acidity, setAcidity] = useState(
    productToEdit?.scores.acidity || 'Medium',
  );
  const [body, setBody] = useState(productToEdit?.scores.body || 'Bold');
  const [sweetness, setSweetness] = useState(
    productToEdit?.scores.sweetness || 'Tinggi',
  );
  const [basePrice, setBasePrice] = useState(
    productToEdit?.basePrice.toString() || '95000',
  );
  const [initialStock200g, setInitialStock200g] = useState('25');
  const [tag, setTag] = useState(productToEdit?.tag || 'Fresh Roast');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onShowToast('Nama produk wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const price200 = Math.max(
        10000,
        parseInt(basePrice.replace(/\D/g, ''), 10) || 85000,
      );
      const price500 = Math.round(price200 * 2.3);
      const price1000 = Math.round(price200 * 4.0);

      const notesArray = flavorNotesStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const roastId = ROAST_TO_ID[roastLevel] || 'medium';
      const categoryId =
        process === 'House Blend' ? 'espresso' : 'single-origin';

      const skuPrefix = `PTW-${name
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6)}-${Date.now().toString().slice(-3)}`;

      const existingV200 = productToEdit?.variants.find(
        (v) => v.sizeGrams === 200,
      );
      const existingV500 = productToEdit?.variants.find(
        (v) => v.sizeGrams === 500,
      );
      const existingV1000 = productToEdit?.variants.find(
        (v) => v.sizeGrams === 1000,
      );

      const payload = {
        ...(isEdit && productToEdit
          ? { id: productToEdit.id, version: productToEdit.version }
          : {}),
        categoryId,
        roastId,
        name: name.trim(),
        description:
          productToEdit?.description ||
          `${name.trim()} (${process}) dari ${region.trim()}`,
        tastingNotes: notesArray.join(', '),
        imageUrl: productToEdit?.image || '/assets/da276.png',
        isActive: true,
        region: region.trim().toUpperCase(),
        altitude: altitude.trim(),
        process,
        flavorNotes: notesArray.length ? notesArray : ['Specialty Grade'],
        acidityScore: acidity,
        bodyScore: body,
        sweetnessScore: sweetness,
        cuppingScore: parseFloat(cuppingScore) || 85.0,
        roastDateLabel: 'Sangrai: Fresh Batch',
        rating: productToEdit?.rating || 4.8,
        badgeTag: tag.trim() || null,
        brewMethods:
          process === 'House Blend'
            ? ['Espresso', 'Cold Brew']
            : ['Single Origin', 'Filter Roast', 'Cold Brew'],
        variants: [
          {
            ...(existingV200 ? { id: existingV200.id, version: existingV200.version } : {}),
            sku: existingV200?.sku || `${skuPrefix}-200`,
            sizeGrams: 200,
            weightGrams: 240,
            priceRegular: price200,
            priceMember: Math.round(price200 * 0.9),
            isActive: true,
          },
          {
            ...(existingV500 ? { id: existingV500.id, version: existingV500.version } : {}),
            sku: existingV500?.sku || `${skuPrefix}-500`,
            sizeGrams: 500,
            weightGrams: 560,
            priceRegular: price500,
            priceMember: Math.round(price500 * 0.9),
            isActive: true,
          },
          {
            ...(existingV1000 ? { id: existingV1000.id, version: existingV1000.version } : {}),
            sku: existingV1000?.sku || `${skuPrefix}-1000`,
            sizeGrams: 1000,
            weightGrams: 1100,
            priceRegular: price1000,
            priceMember: Math.round(price1000 * 0.9),
            isActive: true,
          },
        ],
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

      if (!isEdit) {
        const delta = parseInt(initialStock200g, 10);
        const createdV200 = json.product?.variants?.find(
          (v) => v.sizeGrams === 200,
        );
        if (createdV200 && Number.isInteger(delta) && delta > 0) {
          await fetch(
            `/api/admin/variants/${encodeURIComponent(createdV200.id)}/stock`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                delta,
                reason: 'initial_stock',
                note: `Stok awal produk baru ${name.trim()}`,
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
    if (
      !window.confirm(
        `Nonaktifkan dan hapus "${productToEdit.name}" dari katalog aktif?`,
      )
    ) {
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/products/${encodeURIComponent(productToEdit.id)}`,
        { method: 'DELETE' },
      );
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
        className="depth-card rim-light bg-white rounded-3xl max-w-[500px] w-full p-5 sm:p-6 shadow-2xl border border-[#ECE4DA] max-h-[92vh] overflow-y-auto no-scrollbar relative animate-in zoom-in-95 font-sans"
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
              <p className="text-[11px] text-[#75645C]">
                Patawi Roastery Senopati Station Admin
              </p>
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

        <form
          onSubmit={handleSubmit}
          className="mt-4 space-y-3.5 text-xs text-[#26160F]"
        >
          <div>
            <label className="text-[11px] font-bold text-[#75645C] block mb-1">
              Nama Varietas &amp; Origin Biji Kopi *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Sunda Gulali Honey"
              required
              className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3.5 py-2.5 text-xs text-[#26160F] focus:outline-hidden focus:border-[#C86826] min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                Asal Daerah (Region)
              </label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2.5 text-xs text-[#26160F] min-h-[44px]"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                Ketinggian (MDPL)
              </label>
              <input
                type="text"
                value={altitude}
                onChange={(e) => setAltitude(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2.5 text-xs text-[#26160F] min-h-[44px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 bg-[#FDF3EB] p-3.5 rounded-2xl border border-[#FDB882]/40">
            <div>
              <label className="text-[11px] font-bold text-[#865225] block mb-1">
                Harga Dasar 200g (Rp) *
              </label>
              <input
                type="number"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                required
                className="w-full bg-white border border-[#ECE4DA] rounded-xl px-3 py-2.5 font-serif text-sm font-bold text-[#26160F] min-h-[44px]"
              />
            </div>
            {!isEdit ? (
              <div>
                <label className="text-[11px] font-bold text-[#865225] block mb-1">
                  Stok Awal 200g (Pack)
                </label>
                <input
                  type="number"
                  value={initialStock200g}
                  onChange={(e) => setInitialStock200g(e.target.value)}
                  className="w-full bg-white border border-[#ECE4DA] rounded-xl px-3 py-2.5 font-serif text-sm font-bold text-[#26160F] min-h-[44px]"
                />
              </div>
            ) : (
              <div>
                <label className="text-[11px] font-bold text-[#865225] block mb-1">
                  Badge Tag
                </label>
                <input
                  type="text"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  className="w-full bg-white border border-[#ECE4DA] rounded-xl px-3 py-2.5 text-xs font-bold text-[#26160F] min-h-[44px]"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                Profil Sangrai
              </label>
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
            <div>
              <label className="text-[11px] font-bold text-[#75645C] block mb-1">
                Proses Pascapanen
              </label>
              <select
                value={process}
                onChange={(e) => setProcess(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3 py-2 text-xs min-h-[44px]"
              >
                <option value="Anaerobic">Anaerobic</option>
                <option value="Washed">Washed</option>
                <option value="Anaerobic Honey">Anaerobic Honey</option>
                <option value="Natural">Natural</option>
                <option value="House Blend">House Blend</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#75645C] block mb-1">
              Tasting / Flavor Notes (pisahkan dengan koma)
            </label>
            <input
              type="text"
              value={flavorNotesStr}
              onChange={(e) => setFlavorNotesStr(e.target.value)}
              className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-3.5 py-2.5 text-xs min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] font-bold text-[#75645C] block mb-1">
                Cupping
              </label>
              <input
                type="number"
                step="0.5"
                value={cuppingScore}
                onChange={(e) => setCuppingScore(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-2.5 py-2 text-xs min-h-[40px]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#75645C] block mb-1">
                Keasaman
              </label>
              <input
                type="text"
                value={acidity}
                onChange={(e) => setAcidity(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-2.5 py-2 text-xs min-h-[40px]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#75645C] block mb-1">
                Ketebalan
              </label>
              <input
                type="text"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#ECE4DA] rounded-xl px-2.5 py-2 text-xs min-h-[40px]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#75645C] block mb-1">
                Manis
              </label>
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
