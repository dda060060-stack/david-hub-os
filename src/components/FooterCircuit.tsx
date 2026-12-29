import React from 'react';

/**
 * Monochrome animated SVG PCB circuit footer centerpiece inspired by kodafrance.com.
 * Uses pure CSS stroke-dashoffset pulses (zero neon colors, honors prefers-reduced-motion)
 * and frames the official Hub TechGenie logo-mark.png inside the central processor medallion.
 */
export const FooterCircuit: React.FC = () => {
  return (
    <div
      className="relative flex h-56 w-full items-center justify-center overflow-hidden sm:h-64"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1200 280"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full text-fg"
      >
        {/* Base orthogonal & 45-degree PCB traces */}
        <g stroke="currentColor" strokeOpacity="0.1" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          {/* Left bus traces */}
          <path d="M0 70 H260 L300 110 H520" />
          <path d="M0 110 H210 L250 140 H520" />
          <path d="M0 170 H240 L280 140 H520" />
          <path d="M0 215 H310 L355 170 H520" />
          <path d="M120 0 V45 L155 70" />
          <path d="M360 280 V220 L405 180 H520" />

          {/* Right bus traces */}
          <path d="M1200 70 H940 L900 110 H680" />
          <path d="M1200 110 H990 L950 140 H680" />
          <path d="M1200 170 H960 L920 140 H680" />
          <path d="M1200 215 H890 L845 170 H680" />
          <path d="M1080 0 V45 L1045 70" />
          <path d="M840 280 V220 L795 180 H680" />

          {/* Via pads */}
          <circle cx="260" cy="70" r="3" />
          <circle cx="210" cy="110" r="3" />
          <circle cx="240" cy="170" r="3" />
          <circle cx="310" cy="215" r="3" />
          <circle cx="120" cy="45" r="3" />
          <circle cx="940" cy="70" r="3" />
          <circle cx="990" cy="110" r="3" />
          <circle cx="960" cy="170" r="3" />
          <circle cx="890" cy="215" r="3" />
          <circle cx="1080" cy="45" r="3" />
        </g>

        {/* Animated monochrome signal pulses flowing into the central medallion */}
        <g
          stroke="currentColor"
          strokeOpacity="0.55"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="footer-circuit-pulses"
        >
          <path className="circuit-pulse-a" d="M0 70 H260 L300 110 H520" />
          <path className="circuit-pulse-b" d="M0 170 H240 L280 140 H520" />
          <path className="circuit-pulse-c" d="M0 215 H310 L355 170 H520" />
          <path className="circuit-pulse-a" d="M1200 70 H940 L900 110 H680" />
          <path className="circuit-pulse-b" d="M1200 170 H960 L920 140 H680" />
          <path className="circuit-pulse-c" d="M1200 215 H890 L845 170 H680" />
        </g>

        {/* Outer central IC chip frame */}
        <rect
          x="520"
          y="78"
          width="160"
          height="124"
          rx="20"
          fill="rgb(var(--surface))"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1.2"
        />
        <rect
          x="530"
          y="88"
          width="140"
          height="104"
          rx="14"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeWidth="1"
        />
      </svg>

      {/* Central logo-mark medallion */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-line-strong bg-ink/90 p-3 shadow-[0_0_40px_rgba(255,255,255,0.06)]">
          <img
            src="/assets/brand/logo-mark.png"
            alt="Hub TechGenie"
            className="h-full w-full object-contain"
          />
        </div>
      </div>
    </div>
  );
};
