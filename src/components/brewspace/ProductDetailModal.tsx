'use client';

import React, { useState } from 'react';
import { X, Minus, Plus, ShoppingBag, Coffee, Sparkles } from 'lucide-react';
import {
  useBrewSpace,
  type BrewGrindProfile,
  type BrewPackageWeight,
} from '@/context/BrewSpaceProvider';

export const ProductDetailModal: React.FC = () => {
  const {
    selectedProductModal,
    setSelectedProductModal,
    addToCart,
    isMemberActive,
  } = useBrewSpace();

  const [selectedWeight, setSelectedWeight] =
    useState<BrewPackageWeight>('200g');
  const [selectedGrind, setSelectedGrind] =
    useState<BrewGrindProfile>('whole');
  const [quantity, setQuantity] = useState(1);
  const [customNotes, setCustomNotes] = useState('');

  if (!selectedProductModal) return null;

  const product = selectedProductModal;

  const getPriceForWeight = (w: BrewPackageWeight): number => {
    const targetGrams = w === '1kg' ? 1000 : w === '500g' ? 500 : 200;
    const matched = product.variants.find(
      (v) => v.sizeGrams === targetGrams && v.isActive,
    );
    if (matched) {
      return isMemberActive ? matched.priceMember : matched.priceRegular;
    }
    const mult = w === '1kg' ? 4.0 : w === '500g' ? 2.3 : 1.0;
    return Math.round(product.basePrice * mult);
  };

  const getStockForWeight = (w: BrewPackageWeight): number => {
    const targetGrams = w === '1kg' ? 1000 : w === '500g' ? 500 : 200;
    return (
      product.variants.find((v) => v.sizeGrams === targetGrams && v.isActive)
        ?.stock ?? 0
    );
  };

  const calculatedUnitPrice = getPriceForWeight(selectedWeight);
  const currentVariantStock = getStockForWeight(selectedWeight);
  const subtotal = calculatedUnitPrice * quantity;

  const grindOptions: {
    id: BrewGrindProfile;
    title: string;
    description: string;
    recommended?: boolean;
  }[] = [
    {
      id: 'whole',
      title: 'Biji Utuh (Whole Bean)',
      description: 'Kesegaran maksimal, giling mandiri sebelum seduh.',
      recommended: true,
    },
    {
      id: 'coarse',
      title: 'Giling Kasar (Coarse)',
      description: 'French Press, Cold Brew, Cupping.',
    },
    {
      id: 'medium',
      title: 'Giling Sedang (Medium)',
      description: 'V60 Pour Over, Kalita Wave, Aeropress, Clever.',
    },
    {
      id: 'fine',
      title: 'Giling Halus (Fine)',
      description: 'Espresso Mesin, Moka Pot, Kopi Tubruk Tradisional.',
    },
  ];

  const handleAdd = () => {
    addToCart(
      product,
      selectedWeight,
      selectedGrind,
      quantity,
      customNotes.trim() || undefined,
    );
    setQuantity(1);
    setCustomNotes('');
    setSelectedProductModal(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-xs transition-opacity animate-in fade-in select-none"
      onClick={() => setSelectedProductModal(null)}
    >
      <div
        className="w-full max-w-[440px] bg-[#FAF7F2] rounded-t-[32px] md:rounded-[32px] max-h-[90vh] flex flex-col shadow-2xl border border-[#ECE4DA] overflow-hidden animate-in slide-in-from-bottom duration-300 depth-card rim-light font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden">
          <div className="w-12 h-1 bg-[#D9CEC5] rounded-full" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 flex items-start gap-3 border-b border-[#ECE4DA] bg-white/80 backdrop-blur-xs">
          <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#F4EFE9] shrink-0 border border-[#ECE4DA]">
            <img
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#865225] tracking-wide uppercase flex-wrap">
              <span className="truncate">{product.region}</span>
              <span className="text-[#C86826]">•</span>
              <span className="whitespace-nowrap px-1.5 py-0.5 bg-[#F4EFE9] text-[#75645C] rounded-sm text-[10px] font-semibold">
                {product.altitude}
              </span>
            </div>
            <h3 className="font-serif text-[18px] font-bold text-[#26160F] leading-snug mt-0.5 line-clamp-2">
              {product.name}
            </h3>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="font-serif text-[18px] font-bold text-[#26160F]">
                Rp {calculatedUnitPrice.toLocaleString('id-ID')}
              </span>
              <span className="text-xs text-[#75645C]">/{selectedWeight}</span>
              <span className="text-[10px] text-[#865225] font-semibold ml-1">
                (Stok {currentVariantStock})
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedProductModal(null)}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-[#EFE8E0] text-[#75645C] hover:text-[#26160F] hover:bg-[#E5DCD2] flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            aria-label="Tutup Pratinjau Produk"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 no-scrollbar">
          {/* Cupping Score & Flavor Profile Card */}
          <div className="bg-white p-4 rounded-2xl border border-[#ECE4DA] shadow-2xs">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F4EFE9]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#865225] uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-[#C86826]" />
                Profil Rasa (Cupping {product.scores.cuppingScore})
              </div>
              <span className="text-[11px] font-semibold text-[#75645C]">
                {product.roastDate}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3">
              <div className="bg-[#FAF7F2] p-2.5 rounded-xl border border-[#ECE4DA] flex flex-col justify-between">
                <span className="text-[9.5px] font-bold text-[#75645C] uppercase tracking-wider block">
                  Keasaman
                </span>
                <span className="text-xs font-extrabold text-[#26160F] my-1 block">
                  {product.scores.acidity}
                </span>
                <div className="w-full h-1.5 bg-[#EAE3D9] rounded-full overflow-hidden mt-0.5">
                  <div className="h-full bg-[#E08A44] rounded-full w-[65%]" />
                </div>
              </div>
              <div className="bg-[#FAF7F2] p-2.5 rounded-xl border border-[#ECE4DA] flex flex-col justify-between">
                <span className="text-[9.5px] font-bold text-[#75645C] uppercase tracking-wider block">
                  Ketebalan
                </span>
                <span className="text-xs font-extrabold text-[#26160F] my-1 block">
                  {product.scores.body}
                </span>
                <div className="w-full h-1.5 bg-[#EAE3D9] rounded-full overflow-hidden mt-0.5">
                  <div className="h-full bg-[#26160F] rounded-full w-[80%]" />
                </div>
              </div>
              <div className="bg-[#FAF7F2] p-2.5 rounded-xl border border-[#ECE4DA] flex flex-col justify-between">
                <span className="text-[9.5px] font-bold text-[#75645C] uppercase tracking-wider block">
                  Manis
                </span>
                <span className="text-xs font-extrabold text-[#26160F] my-1 block">
                  {product.scores.sweetness}
                </span>
                <div className="w-full h-1.5 bg-[#EAE3D9] rounded-full overflow-hidden mt-0.5">
                  <div className="h-full bg-[#C86826] rounded-full w-[85%]" />
                </div>
              </div>
            </div>
            {product.description && (
              <p className="text-xs text-[#5C4D46] mt-3 leading-relaxed">
                {product.description}
              </p>
            )}
          </div>

          {/* Size Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-[#26160F]">
                Pilih Berat / Ukuran Kemasan
              </label>
              <span className="text-[11px] text-[#865225] font-semibold">
                Zipper Bag + Degassing Valve
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {(['200g', '500g', '1kg'] as BrewPackageWeight[]).map((w) => {
                const isSelected = selectedWeight === w;
                const price = getPriceForWeight(w);
                const badge =
                  w === '200g'
                    ? 'Favorit'
                    : w === '500g'
                      ? 'Hemat 8%'
                      : 'Hemat 20%';

                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setSelectedWeight(w)}
                    className={`flex flex-col items-center justify-center p-3 rounded-2xl border text-center transition-all cursor-pointer active:scale-95 ${
                      isSelected
                        ? 'bg-[#26160F] text-white border-[#26160F] shadow-sm'
                        : 'bg-white text-[#26160F] border-[#ECE4DA] hover:bg-[#F4EFE9]'
                    }`}
                  >
                    <span className="text-sm font-bold">{w}</span>
                    <span
                      className={`text-xs mt-0.5 ${
                        isSelected ? 'text-[#FDB882]' : 'text-[#75645C]'
                      }`}
                    >
                      Rp {price.toLocaleString('id-ID')}
                    </span>
                    <span
                      className={`mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isSelected
                          ? 'bg-[#C86826] text-white'
                          : 'bg-[#F4EFE9] text-[#865225]'
                      }`}
                    >
                      {badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grind Size Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-[#26160F]">
                Pilih Profil Gilingan (Grind Size)
              </label>
            </div>
            <div className="space-y-2">
              {grindOptions.map((g) => {
                const isSelected = selectedGrind === g.id;
                return (
                  <div
                    key={g.id}
                    onClick={() => setSelectedGrind(g.id)}
                    className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#FDF6F0] border-2 border-[#C86826] shadow-xs ring-1 ring-[#C86826]/20'
                        : 'bg-white border border-[#ECE4DA] hover:bg-[#FAF7F2] hover:border-[#D9CEC5]'
                    }`}
                  >
                    <div
                      className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-[#26160F] text-[#FDB882]'
                          : 'bg-[#EFE8E0] text-[#75645C]'
                      }`}
                    >
                      <Coffee className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#26160F] whitespace-nowrap">
                          {g.title}
                        </span>
                        {g.recommended && (
                          <span className="inline-flex items-center gap-1 text-[9.5px] font-extrabold bg-[#FDB882] text-[#26160F] px-2 py-0.5 rounded-full border border-[#C86826]/30">
                            <Sparkles className="w-2.5 h-2.5 text-[#C86826]" />
                            Rekomendasi
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#75645C] mt-0.5">
                        {g.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom Notes */}
          <div>
            <label className="text-xs font-bold text-[#26160F] block mb-1.5">
              Catatan Roaster / Request Khusus (Opsional)
            </label>
            <input
              type="text"
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="Contoh: Packing double seal, giling untuk V60 18g..."
              className="w-full min-h-[44px] bg-white border border-[#ECE4DA] rounded-xl px-3.5 py-2 text-xs text-[#26160F] focus:outline-hidden focus:border-[#C86826]"
            />
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="p-4 bg-white border-t border-[#ECE4DA] flex items-center gap-3 rim-light">
          <div className="flex items-center bg-[#EFE8E0] rounded-xl p-1 border border-[#ECE4DA]">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white text-[#26160F] cursor-pointer"
              aria-label="Kurangi"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-8 text-center text-xs font-bold text-[#26160F]">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white text-[#26160F] cursor-pointer"
              aria-label="Tambah"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            disabled={currentVariantStock < quantity}
            onClick={handleAdd}
            className="flex-1 min-h-[44px] bg-[#26160F] hover:bg-[#C86826] disabled:opacity-50 text-white px-4 py-3 rounded-xl font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <ShoppingBag className="w-4 h-4 text-[#FDB882]" />
            <span>
              {currentVariantStock < quantity
                ? 'Stok Habis'
                : `Tambah • Rp ${subtotal.toLocaleString('id-ID')}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
