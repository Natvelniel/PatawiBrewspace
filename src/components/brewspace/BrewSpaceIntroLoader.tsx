'use client';

import React, { useEffect, useRef, useState } from 'react';

type IntroPhase = 'playing' | 'content-exit' | 'shutter-exit' | 'done';

const INTRO_DURATION_MS = 3100;
const CONTENT_EXIT_MS = 280;
const SHUTTER_EXIT_MS = 920;
const BRAND_LETTERS = ['P', 'a', 't', 'a', 'w', 'i'];
const SHUTTER_BLADES = [0, 1, 2, 3, 4];
const DIAL_TICKS = Array.from({ length: 24 }, (_, i) => i * 15);

function getStageLabel(progress: number): string {
  if (progress < 32) return 'Giling segar · 18g espresso dose';
  if (progress < 74) return 'Ekstraksi crema emas · 9 bar';
  return 'Ready to pour · Patawi BrewSpace';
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

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const t = window.setTimeout(() => {
        triggerRevealOnce();
        setPhase('done');
      }, 0);
      timersRef.current.push(t);
      return () => {
        window.clearTimeout(t);
      };
    }

    const startTime = performance.now();
    const fillSpan = INTRO_DURATION_MS - 260;
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const raw = Math.min(1, elapsed / fillSpan);
      // Smooth ease-in-out feel so the shot builds and settles like a real espresso pull
      const eased =
        raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
      setProgress(Math.round(eased * 100));
      if (raw < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);

    const t1 = window.setTimeout(() => {
      setPhase('content-exit');
    }, INTRO_DURATION_MS);

    const t2 = window.setTimeout(() => {
      setPhase('shutter-exit');
      triggerRevealOnce();
    }, INTRO_DURATION_MS + CONTENT_EXIT_MS);

    const t3 = window.setTimeout(() => {
      setPhase('done');
    }, INTRO_DURATION_MS + CONTENT_EXIT_MS + SHUTTER_EXIT_MS);

    timersRef.current = [t1, t2, t3];

    return () => {
      window.cancelAnimationFrame(rafRef.current);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSkip = () => {
    if (phase === 'shutter-exit' || phase === 'done') return;
    window.cancelAnimationFrame(rafRef.current);
    timersRef.current.forEach((id) => window.clearTimeout(id));
    setProgress(100);
    setPhase('shutter-exit');
    triggerRevealOnce();
    const tDone = window.setTimeout(() => setPhase('done'), SHUTTER_EXIT_MS);
    timersRef.current = [tDone];
  };

  if (phase === 'done') return null;

  const isContentExiting = phase === 'content-exit' || phase === 'shutter-exit';
  const isShutterExiting = phase === 'shutter-exit';
  const isPouring = progress >= 14 && progress <= 82;
  const shotSeconds = ((progress / 100) * 28).toFixed(1);
  // Liquid rises inside cup from y=76 (empty) to y=42 (full)
  const liquidTopY = 76 - (progress / 100) * 34;

  return (
    <div
      className="ptw-intro-root"
      role="status"
      aria-live="polite"
      aria-label="Memuat Patawi BrewSpace"
      data-phase={phase}
      onClick={handleSkip}
    >
      {/* 5-Blade Staggered Espresso Morning-Shutter Reveal */}
      <div
        aria-hidden="true"
        className="absolute inset-0 grid grid-cols-5 pointer-events-none"
      >
        {SHUTTER_BLADES.map((idx) => (
          <div
            key={idx}
            className={`ptw-intro-blade ${isShutterExiting ? 'is-exit' : ''}`}
            style={{
              transitionDelay: isShutterExiting ? `${idx * 65}ms` : '0ms',
            }}
          >
            {/* Warm crema lip on the trailing bottom edge of each shutter blade */}
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#9E4B14] via-[#FDB882] to-[#9E4B14] opacity-75" />
          </div>
        ))}
      </div>

      {/* Subtle ambient glow & kinetic ghost typography behind the stage */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 overflow-hidden pointer-events-none transition-opacity duration-300 ${
          isContentExiting ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 62% 52% at 50% 44%, rgba(181, 88, 26, 0.30) 0%, rgba(42, 22, 13, 0.14) 46%, rgba(16, 8, 4, 0) 76%)',
          }}
        />
        <div className="ptw-intro-ghost-top font-serif text-[clamp(4.5rem,14vw,11rem)] font-bold tracking-[-0.03em] whitespace-nowrap leading-none">
          PATAWI ROASTERY · PATAWI ROASTERY
        </div>
        <div className="ptw-intro-ghost-bottom font-serif text-[clamp(4.5rem,14vw,11rem)] font-bold tracking-[-0.03em] whitespace-nowrap leading-none">
          FRESH ROAST · PURWOKERTO · FRESH ROAST
        </div>
      </div>

      {/* Center Stage: Live Espresso Extraction */}
      <div className={`ptw-intro-stage ${isContentExiting ? 'is-exit' : ''}`}>
        {/* Extraction Telemetry Bar (top micro-label) */}
        <div
          className="ptw-intro-fade mb-4 inline-flex items-center gap-2.5 rounded-full border border-[#FDB882]/25 bg-[#1B0F09]/65 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F6D2AF] tabular-nums"
          style={{ animationDelay: '100ms' }}
        >
          <span
            aria-hidden="true"
            className="inline-block w-1.5 h-1.5 rounded-full bg-[#FDB882]"
          />
          <span>93°C</span>
          <span aria-hidden="true" className="opacity-35">·</span>
          <span>18g → 36g</span>
          <span aria-hidden="true" className="opacity-35">·</span>
          <span className="text-[#FDB882] w-10 text-right">{shotSeconds}s</span>
        </div>

        {/* Espresso Portafilter + Pour Stream + Waving Liquid Cup + Roast Dial */}
        <div className="relative w-44 h-44 sm:w-48 sm:h-48 flex items-center justify-center mb-5">
          {/* Technical Roast Dial Ticks */}
          <svg
            viewBox="0 0 180 180"
            className="absolute inset-0 w-full h-full ptw-intro-dial"
            aria-hidden="true"
          >
            {DIAL_TICKS.map((deg) => (
              <line
                key={deg}
                x1="90"
                y1="10"
                x2="90"
                y2={deg % 90 === 0 ? '20' : '15'}
                stroke={deg % 90 === 0 ? '#FDB882' : 'rgba(246, 210, 175, 0.25)'}
                strokeWidth={deg % 90 === 0 ? '2' : '1.2'}
                strokeLinecap="round"
                transform={`rotate(${deg} 90 90)`}
              />
            ))}
          </svg>

          {/* Animated floating coffee bean accents */}
          <span aria-hidden="true" className="ptw-intro-bean ptw-intro-bean-1">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <ellipse cx="12" cy="12" rx="7.5" ry="10" fill="#B5581A" stroke="#FDB882" strokeWidth="1.2" />
              <path d="M12 2.5 C9 7.5, 15 16.5, 12 21.5" stroke="#1E100A" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
          <span aria-hidden="true" className="ptw-intro-bean ptw-intro-bean-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <ellipse cx="12" cy="12" rx="7.5" ry="10" fill="#6F3716" stroke="#FDB882" strokeWidth="1.2" />
              <path d="M12 2.5 C9.5 8, 14.5 16, 12 21.5" stroke="#1E100A" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
          <span aria-hidden="true" className="ptw-intro-bean ptw-intro-bean-3">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <ellipse cx="12" cy="12" rx="7.5" ry="10" fill="#9E4B14" stroke="#F6D2AF" strokeWidth="1.2" />
              <path d="M12 2.5 C9 7.5, 15 16.5, 12 21.5" stroke="#1E100A" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>

          {/* Main Extraction Scene */}
          <svg
            width="104"
            height="104"
            viewBox="0 0 100 100"
            fill="none"
            aria-hidden="true"
            className="relative z-10"
          >
            <defs>
              <clipPath id="ptw-shot-cup-clip">
                <path d="M27 42 H67 V58 C67 69.5 58 76 47 76 C36 76 27 69.5 27 58 Z" />
              </clipPath>
              <linearGradient id="ptw-shot-stream" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FDB882" />
                <stop offset="45%" stopColor="#C46A28" />
                <stop offset="100%" stopColor="#6F3312" />
              </linearGradient>
              <linearGradient id="ptw-shot-body" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8F4314" />
                <stop offset="55%" stopColor="#4F240D" />
                <stop offset="100%" stopColor="#261209" />
              </linearGradient>
            </defs>

            {/* Portafilter spout sliding down from top */}
            <g className="ptw-intro-spout">
              <rect x="33" y="8" width="28" height="7" rx="3" fill="#2A170E" stroke="#FDB882" strokeWidth="1.6" />
              <path d="M43 15 L45 21 H49 L51 15 Z" fill="#FDB882" />
              <rect x="61" y="10" width="22" height="3.6" rx="1.8" fill="#B5581A" />
            </g>

            {/* Continuous golden espresso pour stream */}
            <g
              style={{
                opacity: isPouring ? 1 : 0,
                transition: 'opacity 220ms ease-out',
              }}
            >
              <rect
                x="45.6"
                y="21"
                width="2.8"
                height={Math.max(0, liquidTopY - 19)}
                rx="1.4"
                fill="url(#ptw-shot-stream)"
                className="ptw-intro-stream"
              />
            </g>

            {/* Rising espresso + sloshing crema wave */}
            <g clipPath="url(#ptw-shot-cup-clip)">
              <g
                style={{
                  transform: `translateY(${liquidTopY - 40}px)`,
                  transition: 'transform 60ms linear',
                }}
              >
                {/* Wave crema layer */}
                <path
                  d="M0 40 Q12.5 36.5 25 40 T50 40 T75 40 T100 40 T125 40 T150 40 V86 H0 Z"
                  fill="url(#ptw-shot-body)"
                  className="ptw-intro-wave"
                />
                {/* Golden crema foam crest */}
                <path
                  d="M0 40 Q12.5 36.5 25 40 T50 40 T75 40 T100 40 T125 40 T150 40"
                  stroke="#FDB882"
                  strokeWidth="4.2"
                  fill="none"
                  className="ptw-intro-wave"
                />
              </g>
            </g>

            {/* Steam ribbons appearing after shot builds */}
            <path
              d="M37 36 C34 29, 40 24, 37 17"
              stroke="#FDB882"
              strokeWidth="2"
              strokeLinecap="round"
              pathLength={100}
              className="ptw-intro-steam"
              style={{ animationDelay: '1650ms' }}
            />
            <path
              d="M57 36 C54 29, 60 24, 57 17"
              stroke="#FAF6F0"
              strokeWidth="2"
              strokeLinecap="round"
              pathLength={100}
              className="ptw-intro-steam"
              style={{ animationDelay: '1900ms' }}
            />

            {/* Espresso cup glass outline */}
            <path
              d="M25 40 H69 V58 C69 71 59.2 78.5 47 78.5 C34.8 78.5 25 71 25 58 Z"
              stroke="#FAF6F0"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={100}
              className="ptw-intro-draw"
            />
            {/* Cup handle */}
            <path
              d="M69 45 H75 C79.5 45 83 48.5 83 53 C83 57.5 79.5 61 75 61 H68"
              stroke="#FDB882"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={100}
              className="ptw-intro-draw"
              style={{ animationDelay: '200ms' }}
            />
            {/* Saucer */}
            <path
              d="M19 85 H75"
              stroke="#FDB882"
              strokeWidth="2.6"
              strokeLinecap="round"
              pathLength={100}
              className="ptw-intro-draw"
              style={{ animationDelay: '320ms' }}
            />
          </svg>
        </div>

        {/* Expressive Tilted Masked Wordmark */}
        <div
          className="overflow-hidden flex items-baseline justify-center pb-1"
          aria-hidden="true"
        >
          {BRAND_LETTERS.map((letter, idx) => (
            <span
              key={`${letter}-${idx}`}
              className="ptw-intro-letter font-serif text-5xl sm:text-6xl font-bold tracking-[-0.025em] text-[#FAF6F0] leading-none inline-block"
              style={{ animationDelay: `${360 + idx * 70}ms` }}
            >
              {letter}
            </span>
          ))}
        </div>

        <div
          aria-hidden="true"
          className="ptw-intro-rule h-[1px] w-32 sm:w-44 bg-gradient-to-r from-transparent via-[#FDB882] to-transparent my-3"
          style={{ animationDelay: '860ms' }}
        />

        <div className="overflow-hidden">
          <p
            className="ptw-intro-mask-up font-serif text-lg sm:text-2xl font-medium tracking-[0.22em] uppercase text-[#FDB882] leading-tight"
            style={{ animationDelay: '900ms' }}
          >
            BrewSpace
          </p>
        </div>

        {/* Live extraction status + progress bar */}
        <div
          className="ptw-intro-fade mt-5 flex flex-col items-center gap-2.5"
          style={{ animationDelay: '980ms' }}
        >
          <p className="text-xs font-medium tracking-[0.04em] text-[#E6D6C6] min-h-[18px]">
            {getStageLabel(progress)}
          </p>

          <div className="flex items-center gap-3">
            <div className="h-[3px] w-48 sm:w-56 rounded-full bg-white/14 overflow-hidden">
              <div
                className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#9E4B14] via-[#FDB882] to-[#FAF6F0]"
                style={{ transform: `scaleX(${progress / 100})` }}
              />
            </div>
            <span className="text-xs font-bold tabular-nums text-[#FDB882] w-10 text-right">
              {progress}%
            </span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
        className={`ptw-intro-skip ${isContentExiting ? 'is-exit' : ''}`}
      >
        Lewati
      </button>
    </div>
  );
};
