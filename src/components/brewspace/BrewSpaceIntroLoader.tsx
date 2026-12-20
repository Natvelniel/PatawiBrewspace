'use client';

import React, { useEffect, useState } from 'react';

type IntroPhase = 'enter' | 'exit' | 'done';

const INTRO_HOLD_MS = 1150;
const INTRO_EXIT_MS = 520;

export const BrewSpaceIntroLoader: React.FC = () => {
  const [phase, setPhase] = useState<IntroPhase>('enter');

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const immediate = window.setTimeout(() => setPhase('done'), 0);
      return () => window.clearTimeout(immediate);
    }

    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
    }, INTRO_HOLD_MS);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, INTRO_HOLD_MS + INTRO_EXIT_MS);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'done') return null;

  const handleSkip = () => {
    if (phase === 'exit') return;
    setPhase('exit');
    window.setTimeout(() => setPhase('done'), INTRO_EXIT_MS);
  };

  return (
    <div
      className={`ptw-intro-overlay ${phase === 'exit' ? 'ptw-intro-exit' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Memuat Patawi BrewSpace"
      onClick={handleSkip}
    >
      {/* Subtle warm roastery aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(181, 88, 26, 0.24) 0%, rgba(22, 12, 7, 0) 58%)',
        }}
      />

      <div className="relative z-10 flex flex-col items-center px-6 text-center select-none">
        {/* Hand-drawn SVG coffee cup + steam mark */}
        <svg
          width="76"
          height="76"
          viewBox="0 0 76 76"
          fill="none"
          aria-hidden="true"
          className="mb-5"
        >
          {/* Steam curls */}
          <path
            d="M27 23 C25 18, 29 15, 27 10"
            stroke="#FDB882"
            strokeWidth="2.2"
            strokeLinecap="round"
            pathLength={100}
            className="ptw-intro-steam"
            style={{ animationDelay: '120ms' }}
          />
          <path
            d="M38 21 C36 15, 40 12, 38 6"
            stroke="#FDB882"
            strokeWidth="2.2"
            strokeLinecap="round"
            pathLength={100}
            className="ptw-intro-steam"
            style={{ animationDelay: '220ms' }}
          />
          <path
            d="M49 23 C47 18, 51 15, 49 10"
            stroke="#FDB882"
            strokeWidth="2.2"
            strokeLinecap="round"
            pathLength={100}
            className="ptw-intro-steam"
            style={{ animationDelay: '320ms' }}
          />

          {/* Cup body */}
          <path
            d="M18 31 H52 V45 C52 54.5 44.5 60 35 60 C25.5 60 18 54.5 18 45 Z"
            stroke="#FAF6F0"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={100}
            className="ptw-intro-draw"
          />

          {/* Cup handle */}
          <path
            d="M52 35 H57.5 C61.5 35 64 38 64 41.5 C64 45.2 61.2 48 57.2 48 H51.5"
            stroke="#FDB882"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={100}
            className="ptw-intro-draw"
            style={{ animationDelay: '160ms' }}
          />

          {/* Saucer line */}
          <path
            d="M14 66 H58"
            stroke="#FDB882"
            strokeWidth="2.5"
            strokeLinecap="round"
            pathLength={100}
            className="ptw-intro-draw"
            style={{ animationDelay: '240ms' }}
          />
        </svg>

        {/* Masked editorial wordmark */}
        <div className="overflow-hidden">
          <p className="ptw-intro-mask-up font-serif text-4xl sm:text-5xl font-bold tracking-[-0.02em] text-[#FAF6F0] leading-none">
            Patawi
          </p>
        </div>
        <div className="overflow-hidden mt-1">
          <p
            className="ptw-intro-mask-up font-serif text-xl sm:text-2xl font-medium tracking-[0.02em] text-[#FDB882] leading-tight"
            style={{ animationDelay: '140ms' }}
          >
            BrewSpace
          </p>
        </div>

        <p
          className="ptw-intro-fade mt-3 text-xs font-medium uppercase tracking-[0.18em] text-[#D8C7B7]"
          style={{ animationDelay: '260ms' }}
        >
          Sangrai segar · Purwokerto Utara
        </p>

        {/* Hairline crema sweep progress bar */}
        <div className="mt-7 h-[2px] w-44 sm:w-52 rounded-full bg-white/12 overflow-hidden">
          <div className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#B5581A] via-[#FDB882] to-[#FAF6F0] ptw-intro-bar" />
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
        className="absolute bottom-7 right-6 sm:bottom-8 sm:right-8 z-10 min-h-[40px] px-4 rounded-full border border-white/18 bg-white/6 hover:bg-white/14 text-xs font-semibold text-[#EFE6D9] transition-colors"
      >
        Lewati
      </button>
    </div>
  );
};
