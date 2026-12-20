'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Minus, Plus, ShoppingBag, Coffee, Sparkles } from 'lucide-react';
import {
  useBrewSpace,
  type BrewGrindProfile,
  type BrewPackageWeight,
} from '@/context/BrewSpaceProvider';

function gramsToPackageWeight(grams: number): BrewPackageWeight | null {
  if (grams === 200) return '200g';
  if (grams === 500) return '500g';
  if (grams === 1000) return '1kg';
  return null;
}

function getAvailableWeights(
  variants: { sizeGrams: number; isActive: boolean }[],
): BrewPackageWeight[] {
  const seen = new Set<BrewPackageWeight>();
  return [...variants]
    .filter((v) => v.isActive)
    .sort((a, b) => a.sizeGrams - b.sizeGrams)
    .map((v) => gramsToPackageWeight(v.sizeGrams))
    .filter((w): w is BrewPackageWeight => {
      if (!w || seen.has(w)) return false;
      seen.add(w);
      return true;
    });
}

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

  const availableWeights = useMemo(
    () =>
      selectedProductModal
        ? getAvailableWeights(selectedProductModal.variants)
        : [],
    [selectedProductModal],
  );

  useEffect(() => {
    if (!selectedProductModal) return;
    const nextWeights = getAvailableWeights(selectedProductModal.variants);
    const defaultWeight = nextWeights[0] ?? '200g';
    setSelectedWeight(defaultWeight);
    setQuantity(1);
  }, [selectedProductModal]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!selectedProductModal) return null;

  const product = selectedProductModal;
  const weightOptions: BrewPackageWeight[] =
    availableWeights.length > 0 ? availableWeights : ['200g'];
  const effectiveWeight: BrewPackageWeight = weightOptions.includes(
    selectedWeight,
  )
    ? selectedWeight
    : weightOptions[0];

  const weightToGrams = (w: BrewPackageWeight): number =>
    w === '1kg' ? 1000 : w === '500g' ? 500 : 200;

  const getPriceForWeight = (w: BrewPackageWeight): number => {
    const targetGrams = weightToGrams(w);
    const matched = product.variants.find(
      (v) => v.sizeGrams === targetGrams && v.isActive,
    );
    if (matched) {
      return isMemberActive ? matched.priceMember : matched.priceRegular;
    }
    return product.basePrice;
  };

  const getStockForWeight = (w: BrewPackageWeight): number => {
    const targetGrams = weightToGrams(w);
    return (
      product.variants.find((v) => v.sizeGrams === targetGrams && v.isActive)
        ?.stock ?? 0
    );
  };

  const baseWeight = weightOptions[0];
  const baseUnitPrice = getPriceForWeight(baseWeight) / weightToGrams(baseWeight);

  const calculatedUnitPrice = getPriceForWeight(effectiveWeight);
  const currentVariantStock = getStockForWeight(effectiveWeight);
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
      effectiveWeight,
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
      className={`fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#160C07]/55 backdrop-blur-md p-0 md:p-6 select-none ${
        isClosing ? 'ptw-backdrop-out' : 'ptw-backdrop-in'
      }`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-[460px] md:max-w-[740px] bg-[#FAF7F2] rounded-t-[28px] md:rounded-[28px] max-h-[90vh] flex flex-col overflow-hidden ptw-surface-modal font-sans ${
          isClosing
            ? 'ptw-sheet-out md:ptw-modal-out'
            : 'ptw-sheet-in md:ptw-modal-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden shrink-0">
          <div className="w-12 h-1 bg-[#D9CEC5] rounded-full" />
        </div>

        {/* Mobile Compact Header */}
        <div className="p-4 flex md:hidden items-start gap-3 border-b border-[#ECE4DA] bg-white/85 backdrop-blur-xs shrink-0">
          <div className="w-16 h-16 aspect-square rounded-[12px] overflow-hidden bg-[#F4EFE9] shrink-0 ptw-img-frame">
            <img
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[10.5px] font-mono font-bold text-[#865225] tracking-wider uppercase flex-wrap">
              <span className="truncate">{product.region}</span>
              <span className="text-[#C86826]">•</span>
              <span className="whitespace-nowrap px-1.5 py-0.5 bg-[#F4EFE9] text-[#5C4D46] rounded-md text-[10px]">
                {product.roastLevel}
              </span>
            </div>
            <h3 className="font-serif text-[18px] font-bold text-[#26160F] leading-snug mt-0.5 line-clamp-2">
              {product.name}
            </h3>
            <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
              <span className="font-serif text-[18px] font-bold text-[#26160F]">
                Rp {calculatedUnitPrice.toLocaleString('id-ID')}
              </span>
              <span className="text-xs text-[#75645C]">/{effectiveWeight}</span>
              <span className="text-[10.5px] font-mono text-[#865225] font-semibold ml-1">
                (Stok {currentVariantStock})
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#5C4D46] hover:text-[#26160F] flex items-center justify-center cursor-pointer"
            aria-label="Tutup Pratinjau Produk"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Desktop 2-Column Editorial + Mobile Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar md:grid md:grid-cols-12 md:overflow-hidden">
          {/* Desktop Left Column: Visual Showcase & Roast Log */}
          <div className="hidden md:flex md:col-span-5 flex-col justify-between bg-[#F3ECE3] border-r border-[#ECE4DA] p-4 gap-4 overflow-y-auto overscroll-contain no-scrollbar">
            <div className="space-y-3.5">
              <div className="relative aspect-square w-full rounded-[12px] overflow-hidden ptw-img-frame bg-[#FAF7F2]">
                <img
                  src={product.image}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider bg-[#26160F] text-[#FDB882] px-2.5 py-1 rounded-full border border-white/10">
                  {product.roastLevel}
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold bg-white text-[#26160F] px-2.5 py-1 rounded-full shadow-xs border border-[#ECE4DA]">
                  {product.scores.cuppingScore} PTS
                </span>
              </div>

              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#865225] block mb-1.5">
                  Catatan Rasa &amp; Proses ({product.process})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {product.flavorNotes.map((note) => (
                    <span
                      key={note}
                      className="text-[11px] font-semibold bg-white text-[#26160F] border border-[#ECE4DA] px-2.5 py-1 rounded-full shadow-2xs"
                    >
                      {note}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E4D9CC] flex items-center justify-between text-[11px] font-mono text-[#5C4D46]">
              <span>{product.altitude || 'Single Origin'}</span>
              <span>{product.roastDate}</span>
            </div>
          </div>

          {/* Right Column (Desktop) / Main Scrollable Body (Mobile) */}
          <div className="md:col-span-7 flex flex-col md:overflow-hidden">
            {/* Desktop Editorial Header */}
            <div className="hidden md:flex items-start justify-between gap-3 px-6 pt-5 pb-3.5 border-b border-[#ECE4DA] bg-white/75 backdrop-blur-xs shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[10.5px] font-bold text-[#865225] uppercase tracking-wider">
                  <span>{product.region}</span>
                  {product.altitude && (
                    <>
                      <span className="text-[#C86826]">•</span>
                      <span>{product.altitude}</span>
                    </>
                  )}
                </div>
                <h3
                  id="ptw-product-modal-title"
                  className="font-serif text-[22px] font-bold text-[#26160F] leading-snug mt-0.5"
                >
                  {product.name}
                </h3>
                <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
                  <span className="font-serif text-[20px] font-bold text-[#26160F]">
                    Rp {calculatedUnitPrice.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs text-[#75645C]">/{effectiveWeight}</span>
                  <span className="text-[11px] font-mono text-[#865225] font-semibold ml-1.5 bg-[#FDF3EB] px-2 py-0.5 rounded-full border border-[#FDB882]/40">
                    Stok {currentVariantStock}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#5C4D46] hover:text-[#26160F] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Tutup Pratinjau Produk"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 md:overflow-y-auto overscroll-contain p-4 space-y-4 no-scrollbar">
              {/* Cupping Score & Flavor Profile Card */}
              <div className="ptw-surface-card p-3 rounded-[16px]">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#F4EFE9]">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#865225] uppercase tracking-wider">
                    <Sparkles className="w-4 h-4 text-[#C86826]" />
                    Profil Rasa{' '}
                    <span className="font-mono tabular-nums">
                      ({product.scores.cuppingScore} PTS)
                    </span>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-[#75645C]">
                    {product.roastDate}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3">
                  <div className="bg-[#FAF7F2] p-2 rounded-[8px] border border-[#ECE4DA] flex flex-col justify-between">
                    <span className="text-[10px] font-mono font-bold text-[#75645C] uppercase tracking-wider block">
                      Keasaman
                    </span>
                    <span className="text-xs font-extrabold text-[#26160F] my-1 block">
                      {product.scores.acidity}
                    </span>
                    <div className="w-full h-1.5 bg-[#EAE3D9] rounded-full overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-[#E08A44] rounded-full ptw-bar-grow"
                        style={{ width: `${acidityPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="bg-[#FAF7F2] p-2 rounded-[8px] border border-[#ECE4DA] flex flex-col justify-between">
                    <span className="text-[10px] font-mono font-bold text-[#75645C] uppercase tracking-wider block">
                      Ketebalan
                    </span>
                    <span className="text-xs font-extrabold text-[#26160F] my-1 block">
                      {product.scores.body}
                    </span>
                    <div className="w-full h-1.5 bg-[#EAE3D9] rounded-full overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-[#26160F] rounded-full ptw-bar-grow"
                        style={{ width: `${bodyPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="bg-[#FAF7F2] p-2 rounded-[8px] border border-[#ECE4DA] flex flex-col justify-between">
                    <span className="text-[10px] font-mono font-bold text-[#75645C] uppercase tracking-wider block">
                      Manis
                    </span>
                    <span className="text-xs font-extrabold text-[#26160F] my-1 block">
                      {product.scores.sweetness}
                    </span>
                    <div className="w-full h-1.5 bg-[#EAE3D9] rounded-full overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-[#C86826] rounded-full ptw-bar-grow"
                        style={{ width: `${sweetnessPct}%` }}
                      />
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
                    Pilih Berat Kemasan
                  </label>
                  <span className="text-[10.5px] font-mono text-[#865225] font-semibold">
                    {isMemberActive ? 'Harga Member · Zipper + Valve' : 'Zipper + Valve'}
                  </span>
                </div>
                <div
                  className={`grid gap-2.5 ${
                    weightOptions.length === 1
                      ? 'grid-cols-1'
                      : weightOptions.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3'
                  }`}
                >
                  {weightOptions.map((w) => {
                    const isSelected = effectiveWeight === w;
                    const price = getPriceForWeight(w);
                    const grams = weightToGrams(w);
                    let badge = 'Kemasan Besar';
                    if (weightOptions.length === 1) {
                      badge = w === '1kg' ? 'Kemasan 1kg' : 'Kemasan Utama';
                    } else if (w === baseWeight) {
                      badge = 'Favorit';
                    } else if (baseUnitPrice > 0) {
                      const savingsPct = Math.round(
                        (1 - price / grams / baseUnitPrice) * 100,
                      );
                      badge =
                        savingsPct > 0 ? `Hemat ${savingsPct}%` : 'Kemasan Besar';
                    }

                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setSelectedWeight(w)}
                        className={`flex flex-col items-center justify-center p-2.5 rounded-[12px] text-center cursor-pointer tabular-nums ${
                          isSelected
                            ? 'ptw-btn-espresso'
                            : 'ptw-btn-surface text-[#26160F]'
                        }`}
                      >
                        <span className="text-sm font-bold font-mono">{w}</span>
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
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGrind(g.id)}
                        className={`w-full text-left flex items-start gap-3 p-2.5 rounded-[16px] transition-all cursor-pointer active:scale-[0.99] ${
                          isSelected
                            ? 'bg-[#FDF6F0] border-2 border-[#C86826] shadow-xs ring-1 ring-[#C86826]/20'
                            : 'ptw-surface-card hover:border-[#D9CEC5]'
                        }`}
                      >
                        <div
                          className={`p-2 rounded-[8px] shrink-0 mt-0.5 ${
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
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-[#FDB882] text-[#26160F] px-2 py-0.5 rounded-full border border-[#C86826]/30">
                                <Sparkles className="w-2.5 h-2.5 text-[#C86826]" />
                                Rekomendasi
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#75645C] mt-0.5">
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
                <label className="text-xs font-bold text-[#26160F] block mb-1.5">
                  Catatan Roaster / Request Khusus (Opsional)
                </label>
                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Contoh: Packing double seal, giling untuk V60 18g..."
                  className="w-full min-h-[44px] bg-white border border-[#ECE4DA] rounded-[12px] px-3.5 py-2 text-xs text-[#26160F] focus:outline-hidden focus:border-[#C86826]"
                />
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="p-4 bg-white border-t border-[#ECE4DA] flex items-center gap-3 rim-light shrink-0">
              <div className="flex items-center bg-[#EFE8E0] rounded-full p-1 border border-[#ECE4DA]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white text-[#26160F] cursor-pointer active:scale-95 transition-all"
                  aria-label="Kurangi"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center text-xs font-bold font-mono tabular-nums text-[#26160F]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white text-[#26160F] cursor-pointer active:scale-95 transition-all"
                  aria-label="Tambah"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={currentVariantStock < quantity}
                onClick={handleAdd}
                className="flex-1 min-h-[46px] ptw-btn-espresso px-5 py-3 rounded-full font-bold text-xs flex items-center justify-center gap-2 cursor-pointer tabular-nums"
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
      </div>
    </div>
  );
};
