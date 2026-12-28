import React, { useEffect, useState } from 'react';

const SESSION_KEY = 'david-hub-os::preloader-seen';
const FILL_DURATION_MS = 1250;
const HARD_TIMEOUT_MS = 2250;

interface PreloaderProps {
  forceShow?: boolean;
}

/**
 * Exact kodafrance.com opening Preloader with undulating liquid wave (.milk-fill):
 * - Pure #000000 fullscreen backdrop
 * - Centered Hub TechGenie emblem + bold "TechGenie" wordmark both filling
 *   simultaneously via a smooth JS-driven quadratic-Bézier SVG wave mask (0% -> 100%)
 * - Massive bold white percentage counter pinned bottom-right with muted '%' glyph
 * - Exit: opacity 0, scale(1.12), blur(6px) over 700ms cubic-bezier(0.22, 1, 0.36, 1)
 * - Safety: hard timeout 2.25s, sessionStorage (once per session), prefers-reduced-motion skip.
 */
export const Preloader: React.FC<PreloaderProps> = ({ forceShow = false }) => {
  const [phase, setPhase] = useState<'loading' | 'leaving' | 'done'>(() => {
    if (typeof window === 'undefined') return 'done';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'done';
    if (!forceShow) {
      try {
        if (sessionStorage.getItem(SESSION_KEY) === '1') return 'done';
      } catch {
        // ignore storage errors
      }
    }
    return 'loading';
  });

  const [progress, setProgress] = useState(0);
  const [waveOffset, setWaveOffset] = useState(0);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    if (phase === 'done') return;

    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignore
    }

    let start: number | null = null;
    let rafId = 0;

    const tick = (now: number) => {
      if (start === null) start = now;
      const elapsed = Math.max(0, now - start);
      const linear = Math.min(1, elapsed / FILL_DURATION_MS);
      const eased = 1 - Math.pow(1 - linear, 2);
      const nextPct = Math.min(100, Math.max(0, Math.round(eased * 100)));

      setProgress(nextPct);
      setWaveOffset((elapsed * 0.14) % 80);

      if (elapsed < FILL_DURATION_MS) {
        rafId = requestAnimationFrame(tick);
      } else {
        setProgress(100);
        setPhase('leaving');
      }
    };

    rafId = requestAnimationFrame(tick);

    const leaveTimer = window.setTimeout(() => setPhase('leaving'), 1450);
    const doneTimer = window.setTimeout(() => setPhase('done'), HARD_TIMEOUT_MS);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase === 'done']);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const t = window.setTimeout(() => setPhase('done'), 700);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === 'done') return null;

  // Compute exact vertical wave heights so fill sweeps from below bottom edge to fully covered
  const emblemWaveY = 122 - (progress / 100) * 144; // 122 -> -22 inside 0..120
  const textWaveY = 82 - (progress / 100) * 102;    // 82 -> -20 inside 0..100
  const waveD = 'M0,12 Q20,0 40,12 T80,12 T160,12 T240,12 T320,12 T400,12 T480,12 T560,12 V180 H0 Z';

  return (
    <div
      className="milk-loader"
      data-phase={phase}
      role="status"
      aria-live="polite"
      aria-label="Chargement de Hub TechGenie"
    >
      <div className="milk-loader-stage relative flex h-full w-full items-center justify-center p-6">
        {/* Centered lockup: Emblem + TechGenie wordmark both filled by rising liquid wave */}
        <div className="flex flex-col items-center gap-5">
          {/* Emblem with JS-driven SVG liquid-wave <mask> (100% Chromium/Safari reliable) */}
          <div className="relative h-28 w-28 sm:h-36 sm:w-36">
            {!logoError ? (
              <svg viewBox="0 0 120 120" className="h-full w-full">
                <defs>
                  <mask id="milk-mask-emblem">
                    <rect width="120" height="120" fill="black" />
                    <path
                      d={waveD}
                      fill="white"
                      transform={`translate(${-waveOffset}, ${emblemWaveY})`}
                    />
                  </mask>
                </defs>
                {/* Muted ghost emblem */}
                <image
                  href="/assets/brand/logo-mark.png"
                  width="120"
                  height="120"
                  preserveAspectRatio="xMidYMid meet"
                  opacity="0.18"
                  style={{ filter: 'grayscale(1)' }}
                  onError={() => setLogoError(true)}
                />
                {/* Crisp filled emblem revealed by the undulating wave */}
                <image
                  href="/assets/brand/logo-mark.png"
                  width="120"
                  height="120"
                  preserveAspectRatio="xMidYMid meet"
                  mask="url(#milk-mask-emblem)"
                  onError={() => setLogoError(true)}
                />
              </svg>
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-2xl border border-white/15">
                <span className="font-mono text-xs uppercase text-white/70">HTG</span>
              </div>
            )}
          </div>

          {/* "TechGenie" wordmark filling with the exact same liquid wave <mask> */}
          <svg
            viewBox="0 0 420 100"
            className="h-14 w-auto max-w-[85vw] sm:h-20"
            role="img"
            aria-label="TechGenie"
          >
            <defs>
              <mask id="milk-mask-wordmark">
                <rect width="420" height="100" fill="black" />
                <path
                  d={waveD}
                  fill="white"
                  transform={`translate(${-waveOffset}, ${textWaveY})`}
                />
              </mask>
            </defs>
            {/* Ghost outline */}
            <text
              x="210"
              y="72"
              textAnchor="middle"
              fill="rgba(255,255,255,0.14)"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
              style={{
                fontFamily: 'var(--font-wide)',
                fontWeight: 900,
                fontSize: '64px',
                letterSpacing: '-0.03em',
              }}
            >
              TechGenie
            </text>
            {/* Pure white liquid fill rising smoothly through the letters */}
            <text
              x="210"
              y="72"
              textAnchor="middle"
              fill="#FFFFFF"
              mask="url(#milk-mask-wordmark)"
              style={{
                fontFamily: 'var(--font-wide)',
                fontWeight: 900,
                fontSize: '64px',
                letterSpacing: '-0.03em',
              }}
            >
              TechGenie
            </text>
          </svg>
        </div>

        {/* Massive bottom-right numeric counter (exact Koda composition) */}
        <div className="pointer-events-none absolute bottom-6 right-6 flex items-baseline gap-1 sm:bottom-10 sm:right-10">
          <span className="font-display text-[clamp(3.75rem,11vw,7.5rem)] font-extrabold leading-none tracking-[-0.04em] text-white tabular-nums">
            {progress}
          </span>
          <span className="font-mono text-[clamp(1.5rem,3vw,2.75rem)] font-medium leading-none text-[#a1a1aa]">
            %
          </span>
        </div>

        {/* Subtle bottom-left status label */}
        <p className="pointer-events-none absolute bottom-8 left-6 font-mono text-[11px] uppercase tracking-[0.18em] text-[#8a8a90] sm:bottom-12 sm:left-10">
          Chargement
        </p>
      </div>
    </div>
  );
};
