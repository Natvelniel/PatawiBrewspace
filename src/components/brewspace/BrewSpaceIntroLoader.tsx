'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

type IntroPhase = 'playing' | 'exit' | 'done';

const INTRO_DURATION_MS = 1950;
const EXIT_DURATION_MS = 900;

interface BrewSpaceIntroLoaderProps {
  onRevealStart?: () => void;
}

export const BrewSpaceIntroLoader: React.FC<BrewSpaceIntroLoaderProps> = ({
  onRevealStart,
}) => {
  const [phase, setPhase] = useState<IntroPhase>('playing');
  const timersRef = useRef<number[]>([]);
  const revealedRef = useRef(false);

  const triggerRevealOnce = () => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    onRevealStart?.();
  };

  useEffect(() => {
    if (phase === 'done') return;
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevOverflow;
    };
  }, [phase]);

  // Dismiss synchronously before paint on repeat visits in the same session.
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const alreadySeen = (() => {
      try {
        return sessionStorage.getItem('ptw_intro_seen_v1') === '1';
      } catch {
        return false;
      }
    })();

    if (
      alreadySeen ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      triggerRevealOnce();
      setPhase('done');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || phase === 'done') return;

    const alreadySeen = (() => {
      try {
        return sessionStorage.getItem('ptw_intro_seen_v1') === '1';
      } catch {
        return false;
      }
    })();
    if (alreadySeen) return;

    try {
      sessionStorage.setItem('ptw_intro_seen_v1', '1');
    } catch {
      // Ignore storage restrictions.
    }

    const tExit = window.setTimeout(() => {
      setPhase('exit');
      const tReveal = window.setTimeout(() => triggerRevealOnce(), 110);
      timersRef.current.push(tReveal);
    }, INTRO_DURATION_MS);

    const tDone = window.setTimeout(() => {
      setPhase('done');
    }, INTRO_DURATION_MS + EXIT_DURATION_MS);

    timersRef.current = [tExit, tDone];

    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSkip = () => {
    if (phase === 'exit' || phase === 'done') return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    setPhase('exit');
    triggerRevealOnce();
    const tDone = window.setTimeout(() => setPhase('done'), EXIT_DURATION_MS);
    timersRef.current = [tDone];
  };

  useEffect(() => {
    if (phase === 'done') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  if (phase === 'done') return null;

  const isExiting = phase === 'exit';

  return (
    <div
      className={`ptw-cine-root ${isExiting ? 'is-exit' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Memuat Patawi BrewSpace"
      onClick={handleSkip}
    >
      {/* Clean warm-crema trailing edge behind the rising espresso curtain */}
      <div
        aria-hidden="true"
        className={`ptw-cine-wipe-crema ${isExiting ? 'is-exit' : ''}`}
      />

      {/* Seamless deep espresso stage with one subtle warm vignette */}
      <div
        aria-hidden="true"
        className={`ptw-cine-backdrop ${isExiting ? 'is-exit' : ''}`}
      >
        <div className="ptw-intro-vignette" />
      </div>

      {/* Single calm centered lockup: Emblem + Wordmark + Hairline */}
      <div className={`ptw-intro-center ${isExiting ? 'is-exit' : ''}`}>
        <div className="relative flex items-center justify-center mb-6">
          {/* Subtle expanding hairline ring */}
          <span
            aria-hidden="true"
            className="ptw-intro-ring absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full border border-[#FDB882]/25"
          />
          <img
            src="/assets/patawi-logo-light.png"
            alt=""
            aria-hidden="true"
            width={76}
            height={76}
            className="ptw-intro-mark w-14 h-14 sm:w-[72px] sm:h-[72px] object-contain"
          />
        </div>

        <div className="overflow-hidden">
          <span className="ptw-intro-wordmark block font-serif text-4xl sm:text-5xl font-bold tracking-[-0.02em] text-[#FFF9F2] leading-none">
            Patawi
          </span>
        </div>

        <span className="ptw-intro-sub block mt-2 text-[11px] sm:text-xs font-medium uppercase tracking-[0.34em] text-[#FDB882]/90">
          BrewSpace
        </span>

        {/* Smooth GPU-only progress bar */}
        <div
          aria-hidden="true"
          className="mt-8 w-36 sm:w-44 h-[4px] bg-[#FDB882]/20 overflow-hidden rounded-full"
        >
          <div className="ptw-intro-bar h-full w-full origin-left rounded-full bg-gradient-to-r from-[#C87A3F] via-[#FDB882] to-[#FFF9F2]" />
        </div>
      </div>

      {/* Discreet skip link */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
        className="ptw-intro-skip fixed bottom-7 right-7 z-10 min-h-[40px] px-3 text-[11px] font-medium uppercase tracking-[0.22em] text-[#E6D5C3]/55 hover:text-[#FFF9F2] transition-colors"
      >
        Lewati
      </button>
    </div>
  );
};
