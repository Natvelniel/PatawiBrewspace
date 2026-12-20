'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Coffee,
  Flame,
  Droplets,
  Gauge,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';

export const GrindGuideModal: React.FC = () => {
  const { showGrindGuide, setShowGrindGuide } = useBrewSpace();
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClose = useCallback(() => {
    if (isClosing || !showGrindGuide) return;
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setShowGrindGuide(false);
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 180);
  }, [isClosing, showGrindGuide, setShowGrindGuide]);

  useEffect(() => {
    if (!showGrindGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGrindGuide, handleClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!showGrindGuide) return null;

  const guides = [
    {
      title: 'Biji Utuh (Whole Bean)',
      icon: Coffee,
      desc: 'Sangat disarankan jika Anda memiliki grinder sendiri. Menjaga kesegaran maksimal, aroma, dan cita rasa hingga 2 bulan setelah resting.',
      gear: 'Manual Grinder / Electric Conical Burr',
      recommended: true,
    },
    {
      title: 'Giling Kasar (Coarse)',
      icon: Droplets,
      desc: 'Ukuran seperti garam kasar laut. Ekstraksi lambat untuk metode perendaman dingin atau steeping tanpa rasa pahit berlebih.',
      gear: 'Cold Brew, French Press, Cupping Bowl',
      recommended: false,
    },
    {
      title: 'Giling Sedang (Medium)',
      icon: Flame,
      desc: 'Ukuran mirip pasir pantai. Sangat ideal untuk seduhan pour-over filter kertas agar air mengalir dengan laju ekstraksi seimbang.',
      gear: 'V60, Aeropress, Kalita Wave, Clever Dripper',
      recommended: false,
    },
    {
      title: 'Giling Halus (Fine)',
      icon: Gauge,
      desc: 'Butiran halus seperti bubuk gula halus. Diperlukan tekanan tinggi untuk mengekstrak crema tebal dan rasa pekat.',
      gear: 'Mesin Espresso, Moka Pot, Kopi Tubruk Tradisional',
      recommended: false,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ptw-grind-modal-title"
      className={`fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4 bg-[#160C07]/55 backdrop-blur-md select-none ${
        isClosing ? 'ptw-backdrop-out' : 'ptw-backdrop-in'
      }`}
      onClick={handleClose}
    >
      <div
        className={`bg-[#FAF7F2] rounded-t-[28px] md:rounded-[28px] max-w-[460px] w-full p-5 pt-4 max-h-[90vh] overflow-y-auto overscroll-contain no-scrollbar ptw-surface-modal ${
          isClosing
            ? 'ptw-sheet-out md:ptw-modal-out'
            : 'ptw-sheet-in md:ptw-modal-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pb-3 flex justify-center md:hidden">
          <div className="w-12 h-1 bg-[#D9CEC5] rounded-full" />
        </div>
        <div className="flex items-center justify-between pb-3.5 border-b border-[#ECE4DA]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#26160F] text-[#FDB882] flex items-center justify-center shadow-xs shrink-0">
              <Coffee className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="ptw-grind-modal-title"
                className="font-serif text-[18px] font-bold text-[#26160F] leading-tight"
              >
                Panduan Profil Gilingan
              </h3>
              <p className="text-[11px] font-mono text-[#75645C] mt-0.5 uppercase tracking-wider">
                Patawi Coffee Roastery Purwokerto Utara
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full ptw-btn-orb text-[#5C4D46] hover:text-[#26160F] flex items-center justify-center cursor-pointer"
            title="Tutup Panduan"
            aria-label="Tutup Panduan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 mt-4">
          {guides.map((g, idx) => {
            const Icon = g.icon;
            return (
              <div
                key={idx}
                className={`p-3.5 rounded-2xl border transition-all ${
                  g.recommended
                    ? 'bg-[#FAF5EF] border-2 border-[#C86826] shadow-xs ring-1 ring-[#C86826]/20'
                    : 'bg-white border border-[#ECE4DA] depth-card hover:bg-[#FAF7F2]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                        g.recommended
                          ? 'bg-[#26160F] text-[#FDB882]'
                          : 'bg-[#EFE8E0] text-[#865225]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <h4 className="text-[13.5px] font-bold text-[#26160F] leading-tight whitespace-nowrap">
                      {g.title}
                    </h4>
                  </div>
                  {g.recommended && (
                    <span className="inline-flex items-center gap-1 text-[9.5px] font-extrabold bg-[#FDB882] text-[#26160F] px-2.5 py-0.5 rounded-full border border-[#C86826]/30 shadow-2xs shrink-0">
                      <Sparkles className="w-3 h-3 text-[#C86826]" />
                      Sangat Dianjurkan
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5C4D46] mt-2 leading-relaxed">
                  {g.desc}
                </p>
                <div className="mt-2.5 flex items-start gap-1.5 text-[11px] bg-[#F4EFE9] border border-[#ECE4DA] px-2.5 py-1.5 rounded-xl">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#C86826] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 leading-snug">
                    <span className="text-[#75645C]">Cocok untuk: </span>
                    <strong className="text-[#26160F]">{g.gear}</strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 pt-3.5 border-t border-[#ECE4DA]">
          <button
            type="button"
            onClick={handleClose}
            className="w-full min-h-[46px] ptw-btn-espresso py-3 rounded-full font-bold text-xs flex items-center justify-center cursor-pointer"
          >
            Mengerti, Lanjutkan Belanja
          </button>
        </div>
      </div>
    </div>
  );
};
