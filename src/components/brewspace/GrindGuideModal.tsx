'use client';

import React, { useCallback, useRef } from 'react';
import {
  X,
  Coffee,
  Flame,
  Droplets,
  Gauge,
  CheckCircle2,
} from 'lucide-react';
import { useBrewSpace } from '@/context/BrewSpaceProvider';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';

const GrindGuideModalContent: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const captureOpener = useDialogFocusRestore(true);

  useDialogKeyTrap({
    dialogRef,
    onCaptureOpener: captureOpener,
    onClose,
  });

  const guides = [
    {
      title: 'Biji Utuh (Whole Bean)',
      icon: Coffee,
      desc: 'Disarankan jika Anda memiliki grinder sendiri agar aroma dan kesegaran terjaga lebih lama.',
      gear: 'Manual Grinder / Electric Burr Grinder',
      recommended: true,
    },
    {
      title: 'Giling Kasar (Coarse)',
      icon: Droplets,
      desc: 'Tekstur seperti garam kasar laut untuk metode rendaman dingin atau steeping.',
      gear: 'Cold Brew, French Press, Cupping Bowl',
      recommended: false,
    },
    {
      title: 'Giling Sedang (Medium)',
      icon: Flame,
      desc: 'Tekstur mirip pasir pantai agar laju ekstraksi seduh pour-over tetap seimbang.',
      gear: 'V60, AeroPress, Kalita Wave, Clever Dripper',
      recommended: false,
    },
    {
      title: 'Giling Halus (Fine)',
      icon: Gauge,
      desc: 'Tekstur halus untuk ekstraksi bertekanan tinggi dan crema pekat.',
      gear: 'Mesin Espresso, Moka Pot, Kopi Tubruk',
      recommended: false,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4 bg-[#160C07]/65 ptw-backdrop-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ptw-grind-modal-title"
        className="bg-[var(--color-bg-soft)] rounded-t-[28px] md:rounded-[28px] max-w-[480px] w-full max-h-[90vh] flex flex-col overflow-hidden ptw-surface-modal font-sans ptw-sheet-in md:ptw-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center md:hidden bg-white shrink-0">
          <div className="w-12 h-1 bg-[var(--color-border-strong)] rounded-full" />
        </div>

        <div className="px-5 py-4 flex items-center justify-between border-b border-[var(--color-border)] bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--color-bg-anchor)] text-[var(--ptw-crema-300)] flex items-center justify-center shrink-0">
              <Coffee className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="ptw-grind-modal-title"
                className="font-serif text-lg font-bold text-[var(--color-text-primary)] leading-tight"
              >
                Panduan Profil Gilingan
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Patawi Coffee Roastery
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full ptw-btn-surface flex items-center justify-center shrink-0"
            aria-label="Tutup panduan gilingan"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {guides.map((g) => {
            const Icon = g.icon;
            return (
              <div
                key={g.title}
                className={`p-3.5 rounded-[14px] border ${
                  g.recommended
                    ? 'bg-[#FDF6F0] border-2 border-[var(--color-accent)]'
                    : 'bg-white border-[var(--color-border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${
                        g.recommended
                          ? 'bg-[var(--color-bg-anchor)] text-[var(--ptw-crema-300)]'
                          : 'bg-[var(--color-bg-oat)] text-[var(--color-text-accent)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                      {g.title}
                    </h3>
                  </div>
                  {g.recommended && (
                    <span className="inline-flex items-center text-xs font-bold bg-[var(--ptw-crema-300)] text-[var(--ptw-espresso-900)] px-2.5 py-0.5 rounded-full">
                      Rekomendasi
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--color-text-secondary)] mt-2 leading-relaxed">
                  {g.desc}
                </p>
                <div className="mt-2.5 flex items-start gap-2 text-xs bg-[var(--color-bg-soft)] border border-[var(--color-border)] px-3 py-2 rounded-[8px]">
                  <CheckCircle2
                    className="w-4 h-4 text-[var(--color-text-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="text-[var(--color-text-secondary)]">
                    Cocok untuk:{' '}
                    <strong className="text-[var(--color-text-primary)]">
                      {g.gear}
                    </strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-4 bg-white border-t border-[var(--color-border)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] ptw-btn-espresso rounded-full font-semibold text-sm"
          >
            Mengerti, Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
};

export const GrindGuideModal: React.FC = () => {
  const { showGrindGuide, setShowGrindGuide } = useBrewSpace();
  const handleClose = useCallback(() => {
    setShowGrindGuide(false);
  }, [setShowGrindGuide]);

  if (!showGrindGuide) return null;
  return <GrindGuideModalContent onClose={handleClose} />;
};
