'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Minus, Plus, ShoppingBag, Coffee } from 'lucide-react';
import {
  useBrewSpace,
  type BrewGrindProfile,
  type BrewPackageWeight,
} from '@/context/BrewSpaceProvider';

function scoreLabelToPercent(raw: string): number {
  const s = raw.toLowerCase().trim();
  const numMatch = s.match(/(\d+(?:\.\d+)?)/);
  if (numMatch && !s.includes('sedang') && !s.includes('medium')) {
    const val = Number(numMatch[1]);
    if (val <= 10) return Math.min(95, Math.max(25, Math.round(val * 10)));
    if (val <= 100) return Math.min(95, Math.max(25, Math.round(val)));
  }
  if (s.includes('sangat') || s.includes('intense') || s.includes('rich')) return 90;
  if (s.includes('sedang-tinggi') || s.includes('medium-high') || s.includes('bright') || s.includes('cerah')) return 78;
  if (s.includes('tinggi') || s.includes('high') || s.includes('pekat') || s.includes('tebal') || s.includes('full')) return 84;
  if (s.includes('manis') || s.includes('sweet') || s.includes('creamy')) return 82;
  if (s.includes('sedang') || s.includes('medium') || s.includes('seimbang') || s.includes('balanced')) return 64;
  if (s.includes('ringan') || s.includes('rendah') || s.includes('low') || s.includes('lembut') || s.includes('clean')) return 48;
  return 68;
}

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
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClose = useCallback(() => {
    if (isClosing || !selectedProductModal) return;
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setSelectedProductModal(null);
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 180);
  }, [isClosing, selectedProductModal, setSelectedProductModal]);

  useEffect(() => {
    if (!selectedProductModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProductModal, handleClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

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

  const acidityPct = scoreLabelToPercent(product.scores.acidity);
  const bodyPct = scoreLabelToPercent(product.scores.body);
  const sweetnessPct = scoreLabelToPercent(product.scores.sweetness);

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
    handleClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ptw-product-modal-title"
      className={`fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#1E1916]/45 backdrop-blur-md p-0 md:p-6 select-none ${
        isClosing ? 'ptw-backdrop-out' : 'ptw-backdrop-in'
      }`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-[460px] md:max-w-[740px] bg-[#FCFBF8] rounded-t-3xl md:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden ptw-surface-modal font-sans ${
          isClosing
            ? 'ptw-sheet-out md:ptw-modal-out'
            : 'ptw-sheet-in md:ptw-modal-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden shrink-0">
          <div className="w-12 h-1 bg-[#D8D0C4] rounded-full" />
        </div>

        {/* Mobile Compact Header */}
        <div className="px-5 py-3.5 flex md:hidden items-start gap-3 border-b border-[#E5DFD5] bg-white shrink-0">
          <div className="w-16 h-16 rounded-[10px] overflow-hidden bg-[#F5F0E7] shrink-0 ptw-img-frame">
            <img
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6E645E] flex-wrap">
              <span className="truncate">{product.region}</span>
              <span>·</span>
              <span className="whitespace-nowrap px-2 py-0.5 bg-[#F3EFE8] text-[#1E1916] rounded-md text-[10.5px]">
                {product.roastLevel}
              </span>
            </div>
            <h3 className="font-serif text-[18px] font-bold text-[#1E1916] leading-snug mt-0.5 line-clamp-2">
              {product.name}
            </h3>
            <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
              <span className="font-serif text-[18px] font-bold text-[#1E1916]">
                Rp {calculatedUnitPrice.toLocaleString('id-ID')}
              </span>
              <span className="text-xs text-[#6E645E]">/{selectedWeight}</span>
              <span className="text-[11px] font-mono text-[#6E645E] ml-1">
                (Stok {currentVariantStock})
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#6E645E] hover:text-[#1E1916] flex items-center justify-center cursor-pointer"
            aria-label="Tutup Pratinjau Produk"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Desktop 2-Column Editorial + Mobile Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar md:grid md:grid-cols-12 md:overflow-hidden">
          {/* Desktop Left Column: Visual Showcase */}
          <div className="hidden md:flex md:col-span-5 flex-col justify-between bg-[#F5F0E7] border-r border-[#E5DFD5] p-5 gap-4 overflow-y-auto overscroll-contain no-scrollbar">
            <div className="space-y-3.5">
              <div className="relative aspect-[4/5] w-full rounded-xl overflow-hidden ptw-img-frame bg-[#FCFBF8]">
                <img
                  src={product.image}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-3 left-3 text-[10.5px] font-medium bg-white/92 text-[#1E1916] border border-[#E5DFD5] px-2.5 py-0.5 rounded-lg">
                  {product.roastLevel}
                </span>
                <span className="absolute bottom-3 right-3 font-mono tabular-nums text-[11px] font-semibold bg-white/95 text-[#1E1916] px-2.5 py-1 rounded-lg border border-[#E5DFD5]">
                  {product.scores.cuppingScore} pts
                </span>
              </div>

              <div>
                <span className="text-[11px] font-semibold text-[#6E645E] block mb-1.5">
                  Catatan Rasa &amp; Proses ({product.process})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {product.flavorNotes.map((note) => (
                    <span
                      key={note}
                      className="text-[11px] font-medium bg-white text-[#1E1916] border border-[#E5DFD5] px-2.5 py-1 rounded-lg"
                    >
                      {note}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E5DFD5] flex items-center justify-between text-[11px] font-mono text-[#6E645E]">
              <span>{product.altitude || 'Single Origin'}</span>
              <span>{product.roastDate}</span>
            </div>
          </div>

          {/* Right Column (Desktop) / Main Scrollable Body (Mobile) */}
          <div className="md:col-span-7 flex flex-col md:overflow-hidden">
            {/* Desktop Editorial Header */}
            <div className="hidden md:flex items-start justify-between gap-3 px-6 pt-5 pb-3.5 border-b border-[#E5DFD5] bg-white shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-medium text-[#6E645E]">
                  <span>{product.region}</span>
                  {product.altitude && (
                    <>
                      <span>·</span>
                      <span>{product.altitude}</span>
                    </>
                  )}
                </div>
                <h3
                  id="ptw-product-modal-title"
                  className="font-serif text-[22px] font-bold text-[#1E1916] leading-snug mt-0.5"
                >
                  {product.name}
                </h3>
                <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
                  <span className="font-serif text-[20px] font-bold text-[#1E1916]">
                    Rp {calculatedUnitPrice.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs text-[#6E645E]">/{selectedWeight}</span>
                  <span className="text-[11px] font-mono text-[#6E645E] ml-1.5 bg-[#F3EFE8] px-2 py-0.5 rounded-md border border-[#E5DFD5]">
                    Stok {currentVariantStock}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#6E645E] hover:text-[#1E1916] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Tutup Pratinjau Produk"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 md:overflow-y-auto overscroll-contain px-5 md:px-6 py-4 space-y-5 no-scrollbar">
              {/* Cupping Score & Flavor Profile Card */}
              <div className="ptw-surface-card p-4 rounded-xl">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#EFEAE1]">
                  <div className="text-xs font-semibold text-[#1E1916]">
                    Profil Rasa{' '}
                    <span className="font-mono text-[#6E645E] tabular-nums">
                      ({product.scores.cuppingScore} pts)
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#6E645E]">
                    {product.roastDate}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3">
                  <div className="bg-[#FCFBF8] p-2.5 rounded-lg border border-[#E5DFD5] flex flex-col justify-between">
                    <span className="text-[10.5px] font-medium text-[#6E645E] block">
                      Keasaman
                    </span>
                    <span className="text-xs font-semibold text-[#1E1916] my-1 block">
                      {product.scores.acidity}
                    </span>
                    <div className="w-full h-1.5 bg-[#EAE4DA] rounded-full overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-[#B85D2B] rounded-full ptw-bar-grow"
                        style={{ width: `${acidityPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="bg-[#FCFBF8] p-2.5 rounded-lg border border-[#E5DFD5] flex flex-col justify-between">
                    <span className="text-[10.5px] font-medium text-[#6E645E] block">
                      Ketebalan
                    </span>
                    <span className="text-xs font-semibold text-[#1E1916] my-1 block">
                      {product.scores.body}
                    </span>
                    <div className="w-full h-1.5 bg-[#EAE4DA] rounded-full overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-[#1E1916] rounded-full ptw-bar-grow"
                        style={{ width: `${bodyPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="bg-[#FCFBF8] p-2.5 rounded-lg border border-[#E5DFD5] flex flex-col justify-between">
                    <span className="text-[10.5px] font-medium text-[#6E645E] block">
                      Manis
                    </span>
                    <span className="text-xs font-semibold text-[#1E1916] my-1 block">
                      {product.scores.sweetness}
                    </span>
                    <div className="w-full h-1.5 bg-[#EAE4DA] rounded-full overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-[#B85D2B] rounded-full ptw-bar-grow"
                        style={{ width: `${sweetnessPct}%` }}
                      />
                    </div>
                  </div>
                </div>
                {product.description && (
                  <p className="text-xs text-[#4A423D] mt-3 leading-relaxed">
                    {product.description}
                  </p>
                )}
              </div>

              {/* Size Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-[#1E1916]">
                    Pilih Berat Kemasan
                  </label>
                  <span className="text-[11px] text-[#6E645E]">
                    Zipper + Valve
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {(['200g', '500g', '1kg'] as BrewPackageWeight[]).map((w) => {
                    const isSelected = selectedWeight === w;
                    const price = getPriceForWeight(w);
                    const badge =
                      w === '200g'
                        ? 'Standar'
                        : w === '500g'
                          ? 'Hemat 8%'
                          : 'Hemat 20%';

                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setSelectedWeight(w)}
                        className={`flex flex-col items-center justify-center p-3 rounded-xl text-center cursor-pointer tabular-nums ${
                          isSelected
                            ? 'ptw-btn-espresso'
                            : 'ptw-btn-surface text-[#1E1916]'
                        }`}
                      >
                        <span className="text-sm font-bold font-mono">{w}</span>
                        <span
                          className={`text-xs mt-0.5 ${
                            isSelected ? 'text-[#E5DFD5]' : 'text-[#6E645E]'
                          }`}
                        >
                          Rp {price.toLocaleString('id-ID')}
                        </span>
                        <span
                          className={`mt-1.5 text-[10px] font-medium px-2 py-0.5 rounded-md ${
                            isSelected
                              ? 'bg-[#B85D2B] text-white'
                              : 'bg-[#F3EFE8] text-[#4A423D]'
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
                  <label className="text-xs font-semibold text-[#1E1916]">
                    Pilih Profil Gilingan
                  </label>
                </div>
                <div className="space-y-2">
                  {grindOptions.map((g) => {
                    const isSelected = selectedGrind === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGrind(g.id)}
                        className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl transition-all cursor-pointer active:scale-[0.99] ${
                          isSelected
                            ? 'bg-[#FAF6F0] border-2 border-[#1E1916]'
                            : 'ptw-surface-card hover:border-[#CFC5B7]'
                        }`}
                      >
                        <div
                          className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                            isSelected
                              ? 'bg-[#1E1916] text-[#FCFBF8]'
                              : 'bg-[#F3EFE8] text-[#6E645E]'
                          }`}
                        >
                          <Coffee className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold text-[#1E1916] whitespace-nowrap">
                              {g.title}
                            </span>
                            {g.recommended && (
                              <span className="text-[10px] font-semibold bg-[#F3EFE8] text-[#B85D2B] px-2 py-0.5 rounded-md border border-[#E5DFD5]">
                                Rekomendasi
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#6E645E] mt-0.5">
                            {g.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Notes */}
              <div>
                <label className="text-xs font-semibold text-[#1E1916] block mb-1.5">
                  Catatan Roaster (Opsional)
                </label>
                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Contoh: Packing double seal, giling untuk V60 18g..."
                  className="w-full min-h-[44px] bg-white border border-[#E5DFD5] rounded-xl px-3.5 py-2 text-xs text-[#1E1916] focus:outline-hidden focus:border-[#1E1916]"
                />
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="p-4 md:px-6 bg-white border-t border-[#E5DFD5] flex items-center gap-3 shrink-0">
              <div className="flex items-center bg-[#F3EFE8] rounded-full p-1 border border-[#E5DFD5]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white text-[#1E1916] cursor-pointer active:scale-95 transition-all"
                  aria-label="Kurangi"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center text-xs font-bold font-mono tabular-nums text-[#1E1916]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white text-[#1E1916] cursor-pointer active:scale-95 transition-all"
                  aria-label="Tambah"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={currentVariantStock < quantity}
                onClick={handleAdd}
                className="flex-1 min-h-[46px] ptw-btn-espresso px-5 py-3 rounded-full font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer tabular-nums"
              >
                <ShoppingBag className="w-4 h-4 text-[#FCFBF8]" />
                <span>
                  {currentVariantStock < quantity
                    ? 'Stok Habis'
                    : `Tambah • Rp ${subtotal.toLocaleString('id-ID')}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
