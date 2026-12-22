'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

type IntroPhase = 'playing' | 'exit' | 'done';

const INTRO_DURATION_MS = 2850;
const EXIT_DURATION_MS = 850;
const BRAND_LETTERS = ['P', 'a', 't', 'a', 'w', 'i'];

function getStageLabel(progress: number): string {
  if (progress < 35) return 'Menyiapkan sangrai segar...';
  if (progress < 75) return 'Menghadirkan koleksi roastery';
  return 'Selamat datang di Patawi';
}

interface BrewSpaceIntroLoaderProps {
  onRevealStart?: () => void;
}

export const BrewSpaceIntroLoader: React.FC<BrewSpaceIntroLoaderProps> = ({
  onRevealStart,
}) => {
  const [phase, setPhase] = useState<IntroPhase>('playing');
  const [progress, setProgress] = useState(0);
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number>(0);
  const revealedRef = useRef(false);

  const triggerRevealOnce = () => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    onRevealStart?.();
  };

  // Lock page scrollbar during full-screen intro so no grey bar sits on the edge.
  useEffect(() => {
    if (phase === 'done') return;
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevOverflow;
    };
  }, [phase]);

  // Dismiss synchronously before paint on repeat visits in the same session to avoid dark flashes.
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

    const startTime = performance.now();
    const fillSpan = INTRO_DURATION_MS - 180;
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const raw = Math.min(1, elapsed / fillSpan);
      // Smooth cinema ease-in-out with gentle finish settle
      const eased =
        raw < 0.5 ? 2.1 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2.2) / 2;
      setProgress(Math.min(100, Math.round(eased * 100)));
      if (raw < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        setProgress(100);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);

    const tExit = window.setTimeout(() => {
      setPhase('exit');
      triggerRevealOnce();
    }, INTRO_DURATION_MS);

    const tDone = window.setTimeout(() => {
      setPhase('done');
    }, INTRO_DURATION_MS + EXIT_DURATION_MS);

    timersRef.current = [tExit, tDone];

    return () => {
      window.cancelAnimationFrame(rafRef.current);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSkip = () => {
    if (phase === 'exit' || phase === 'done') return;
    window.cancelAnimationFrame(rafRef.current);
    timersRef.current.forEach((id) => window.clearTimeout(id));
    setProgress(100);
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
  const paddedProgress = String(progress).padStart(2, '0');

  return (
    <div
      className={`ptw-cine-root ${isExiting ? 'is-exit' : ''}`}
      role="presentation"
      aria-label="Memuat Patawi BrewSpace"
      onClick={handleSkip}
    >
      {/* Trailing warm crema reveal wipe (lifts just behind main dark curtain) */}
      <div
        aria-hidden="true"
        className={`ptw-cine-wipe-crema ${isExiting ? 'is-exit' : ''}`}
      />

      {/* Seamless main dark espresso cinema stage (zero grid seams!) */}
      <div
        aria-hidden="true"
        className={`ptw-cine-backdrop ${isExiting ? 'is-exit' : ''}`}
      >
        {/* Subtle warm spotlight breathing behind the coffee aperture */}
        <div className="ptw-cine-spotlight" />
        {/* Delicate analog film grain overlay */}
        <div className="ptw-cine-grain" />
      </div>

      {/* Foreground cinema frame (fades cleanly upward as curtain peels) */}
      <div className={`ptw-cine-content ${isExiting ? 'is-exit' : ''}`}>
        {/* Top corner editorial frame labels */}
        <header className="w-full flex items-center justify-between px-6 sm:px-12 pt-6 sm:pt-9">
          <span className="ptw-cine-meta text-[11px] sm:text-xs font-medium uppercase tracking-[0.24em] text-[#E3D1BE]/80">
            Purwokerto Utara
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleSkip();
            }}
            className="ptw-cine-meta min-h-[40px] px-4 rounded-full border border-[#FDB882]/25 bg-white/5 hover:bg-white/12 text-[11px] sm:text-xs font-medium uppercase tracking-[0.18em] text-[#F6E4D1] transition-colors"
          >
            Lewati
          </button>
        </header>

        {/* Center Monumental Stage: Real Roastery Aperture + Oversized Serif */}
        <div className="relative flex-1 w-full flex items-center justify-center px-6 sm:px-12 py-6">
          {/* Corner viewfinder hairline brackets */}
          <div
            aria-hidden="true"
            className="ptw-cine-frame pointer-events-none relative w-full max-w-5xl h-[54vh] min-h-[300px] max-h-[540px] flex items-center justify-center"
          >
            <span className="absolute top-0 left-0 w-7 h-7 border-t border-l border-[#FDB882]/45" />
            <span className="absolute top-0 right-0 w-7 h-7 border-t border-r border-[#FDB882]/45" />
            <span className="absolute bottom-0 left-0 w-7 h-7 border-b border-l border-[#FDB882]/45" />
            <span className="absolute bottom-0 right-0 w-7 h-7 border-b border-r border-[#FDB882]/45" />

            {/* Cinematic Coffee Aperture Window (uses real cached hero photo) */}
            <div className="ptw-cine-aperture relative w-[78vw] sm:w-[62vw] max-w-[760px] h-[38vh] sm:h-[44vh] min-h-[210px] max-h-[420px] overflow-hidden rounded-[22px] sm:rounded-[28px] shadow-[0_32px_90px_-16px_rgba(0,0,0,0.8)]">
              <img
                src="/assets/c291c.png"
                alt=""
                aria-hidden="true"
                fetchPriority="high"
                className="ptw-cine-photo w-full h-full object-cover"
              />
              {/* Moody cinema grading over photo so ivory title sings */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(18,10,6,0.42) 0%, rgba(18,10,6,0.34) 45%, rgba(18,10,6,0.72) 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 75% 75% at 50% 50%, rgba(18,10,6,0.08) 0%, rgba(18,10,6,0.58) 100%)',
                }}
              />
            </div>

            {/* Monumental Display Wordmark straddling the aperture */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 select-none">
              <div className="overflow-hidden flex items-baseline justify-center pb-2">
                {BRAND_LETTERS.map((letter, idx) => (
                  <span
                    key={`${letter}-${idx}`}
                    className="ptw-cine-letter font-serif text-[clamp(4rem,13vw,9.25rem)] font-bold tracking-[-0.03em] text-[#FFF9F2] leading-[0.94] drop-shadow-[0_12px_34px_rgba(12,6,3,0.68)] inline-block"
                    style={{ animationDelay: `${420 + idx * 65}ms` }}
                  >
                    {letter}
                  </span>
                ))}
              </div>

              <div className="mt-1 sm:mt-2 flex items-center gap-4 sm:gap-5">
                <span
                  className="ptw-cine-rule h-[1px] w-10 sm:w-16 bg-[#FDB882]/80 origin-right"
                  style={{ animationDelay: '860ms' }}
                />
                <span className="overflow-hidden inline-block">
                  <span
                    className="ptw-cine-sub inline-block font-serif italic text-[clamp(1.25rem,2.6vw,2.2rem)] font-medium tracking-[0.04em] text-[#FDB882] drop-shadow-[0_6px_18px_rgba(12,6,3,0.65)]"
                    style={{ animationDelay: '880ms' }}
                  >
                    BrewSpace
                  </span>
                </span>
                <span
                  className="ptw-cine-rule h-[1px] w-10 sm:w-16 bg-[#FDB882]/80 origin-left"
                  style={{ animationDelay: '860ms' }}
                />
              </div>

              <p
                className="ptw-cine-tagline mt-4 text-[11px] sm:text-xs font-medium uppercase tracking-[0.3em] text-[#F2E4D5]/90 drop-shadow-[0_2px_10px_rgba(12,6,3,0.8)]"
                style={{ animationDelay: '1040ms' }}
              >
                Coffee Roastery · Sangrai Segar Mingguan
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Cinema Title-Card Progress Rail */}
        <footer className="w-full px-6 sm:px-12 pb-7 sm:pb-10">
          <div className="max-w-5xl mx-auto flex items-end gap-5 sm:gap-8">
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium tracking-[0.08em] text-[#E6D5C3]/90 truncate">
                  {getStageLabel(progress)}
                </span>
                <span className="hidden sm:inline text-[11px] uppercase tracking-[0.22em] text-[#C8B29D]">
                  Patawi · IDN
                </span>
              </div>
              <div className="relative h-[1px] w-full bg-[#FDB882]/20 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 w-full origin-left bg-gradient-to-r from-[#B5581A] via-[#FDB882] to-[#FFF7EE]"
                  style={{ transform: `scaleX(${progress / 100})` }}
                />
              </div>
            </div>

            <div className="shrink-0 flex items-baseline gap-0.5 leading-none tabular-nums">
              <span className="font-serif text-4xl sm:text-5xl font-bold text-[#FFF7EE]">
                {paddedProgress}
              </span>
              <span className="text-xs font-semibold text-[#FDB882] pb-0.5">%</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
