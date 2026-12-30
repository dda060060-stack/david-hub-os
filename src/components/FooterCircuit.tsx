import React from 'react';
import { BrandLogoAnimated } from './BrandLogoAnimated';
import { RevealOnScroll } from './RevealOnScroll';

/**
 * Full-width PCB circuit footer centerpiece inspired by kodafrance.com.
 * ZERO frames, ZERO nested boxes around the official Hub TechGenie symbol.
 * All SVG traces extend directly behind the central octagon so they physically
 * connect to the logo at every viewport width (390px -> 1920px).
 *
 * To use the full-color official symbol instead of monochrome, change
 * `variant="mono"` below to `variant="color"`.
 */
export const FooterCircuit: React.FC = () => {
  return (
    <div className="relative flex w-full flex-col items-center justify-center overflow-hidden py-4 sm:py-10">
      {/* PCB traces + bare central logo */}
      <div className="relative flex h-32 w-full items-center justify-center sm:h-52">
        <svg
          viewBox="0 0 1200 280"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full text-fg"
          aria-hidden="true"
        >
          {/* Base orthogonal & 45-degree PCB traces converging directly onto the logo center */}
          <g
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="opacity-[0.24] dark:opacity-[0.14]"
          >
            {/* Left bus traces running straight to the logo edge & center */}
            <path d="M0 64 H250 L294 108 H490 L522 140 H600" />
            <path d="M0 108 H200 L236 140 H600" />
            <path d="M0 172 H220 L256 140 H600" />
            <path d="M0 218 H300 L348 170 H492 L522 140 H600" />
            <path d="M120 0 V42 L152 64" />
            <path d="M360 280 V222 L404 178 H504 L540 142 H600" />

            {/* Right bus traces running straight to the logo edge & center */}
            <path d="M1200 64 H950 L906 108 H710 L678 140 H600" />
            <path d="M1200 108 H1000 L964 140 H600" />
            <path d="M1200 172 H980 L944 140 H600" />
            <path d="M1200 218 H900 L852 170 H708 L678 140 H600" />
            <path d="M1080 0 V42 L1048 64" />
            <path d="M840 280 V222 L796 178 H696 L660 142 H600" />

            {/* Outer via pads */}
            <circle cx="250" cy="64" r="3" />
            <circle cx="200" cy="108" r="3" />
            <circle cx="220" cy="172" r="3" />
            <circle cx="300" cy="218" r="3" />
            <circle cx="120" cy="42" r="3" />
            <circle cx="950" cy="64" r="3" />
            <circle cx="1000" cy="108" r="3" />
            <circle cx="980" cy="172" r="3" />
            <circle cx="900" cy="218" r="3" />
            <circle cx="1080" cy="42" r="3" />

            {/* Subtle junction dots hugging the octagon perimeter */}
            <circle cx="522" cy="140" r="2.8" fill="currentColor" fillOpacity="0.28" />
            <circle cx="678" cy="140" r="2.8" fill="currentColor" fillOpacity="0.28" />
          </g>

          {/* Animated signal pulses traveling from edges directly into the logo */}
          <g
            stroke="rgb(var(--brand-blue))"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="footer-circuit-pulses opacity-[0.88] dark:opacity-[0.72]"
          >
            <path className="circuit-pulse-a" d="M0 64 H250 L294 108 H490 L522 140 H600" />
            <path className="circuit-pulse-b" d="M0 172 H220 L256 140 H600" />
            <path className="circuit-pulse-c" d="M0 218 H300 L348 170 H492 L522 140 H600" />
            <path className="circuit-pulse-a" d="M1200 64 H950 L906 108 H710 L678 140 H600" />
            <path className="circuit-pulse-b" d="M1200 172 H980 L944 140 H600" />
            <path className="circuit-pulse-c" d="M1200 218 H900 L852 170 H708 L678 140 H600" />
          </g>
        </svg>

        {/* Bare official logo — zero border, zero card, zero box */}
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center">
          <BrandLogoAnimated
            variant="mono"
            pulseSync
            className="h-24 w-24 sm:h-28 sm:w-28"
            alt="Hub TechGenie"
          />
        </div>
      </div>

      {/* Animated wordmark directly underneath the bare logo */}
      <RevealOnScroll className="mt-1 flex flex-col items-center text-center">
        <span className="font-display footer-wordmark-shimmer text-lg font-extrabold tracking-[0.06em] sm:text-xl">
          Hub TechGenie
        </span>
        <span className="mt-1 font-mono text-[10px] uppercase leading-tight tracking-[0.16em] text-fg-subtle sm:text-[11px] sm:tracking-[0.22em]">
          <span className="block sm:inline">Électronique · Robotique</span>
          <span className="hidden sm:inline"> · </span>
          <span className="block sm:inline">Automatisme · Électricité</span>
        </span>
      </RevealOnScroll>
    </div>
  );
};
