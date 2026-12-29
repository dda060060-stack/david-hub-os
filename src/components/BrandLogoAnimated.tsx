import React from 'react';

export interface BrandLogoAnimatedProps {
  /** 'color' keeps the official brand colors; 'mono' adapts to dark/light mode without losing internal details */
  variant: 'color' | 'mono';
  /** Enables continuous subtle GPU-composited levitation, sheen & pulse animation */
  animated?: boolean;
  /** Synchronizes an outer pulse ring with incoming PCB circuit pulses */
  pulseSync?: boolean;
  /** Additional classes for sizing/positioning (e.g. "h-24 w-24") */
  className?: string;
  /** Accessible alt text (defaults to "Hub TechGenie") */
  alt?: string;
}

/**
 * Animated wrapper for the official Hub TechGenie symbol (`public/assets/brand/logo-mark.png`).
 * Preserves the exact original PNG geometry, proportions and transparency without redrawing or distorting.
 * Uses pure GPU-composited CSS animations neutralized under prefers-reduced-motion.
 *
 * NOTE on monochrome mode: `logo-mark.png` has an opaque navy octagon interior, so `brightness(0)`
 * would collapse it into a solid silhouette. We use `grayscale(1) contrast(...)` to preserve the
 * chevron, inner bars and PCB bevels clearly in both dark mode (#000) and light mode (#f6f2ea).
 */
export const BrandLogoAnimated: React.FC<BrandLogoAnimatedProps> = ({
  variant,
  animated = true,
  pulseSync = false,
  className = 'h-24 w-24',
  alt = 'Hub TechGenie',
}) => {
  const isMono = variant === 'mono';

  return (
    <div
      className={`brand-logo-animated relative inline-flex select-none items-center justify-center ${
        animated ? 'brand-logo-float' : ''
      } ${pulseSync && animated ? 'brand-logo-pulse-sync' : ''} ${className}`}
      data-variant={variant}
    >
      {/* Synchronized ultra-fine outer wave rings when pulseSync is active */}
      {pulseSync && animated && (
        <>
          <span
            className="brand-logo-wave pointer-events-none absolute -inset-3 rounded-full"
            aria-hidden="true"
          />
          <span
            className="brand-logo-wave brand-logo-wave-delayed pointer-events-none absolute -inset-3 rounded-full"
            aria-hidden="true"
          />
        </>
      )}

      {/* Official PNG symbol — zero frame, zero border, zero distortion */}
      <img
        src="/assets/brand/logo-mark.png"
        alt={alt}
        draggable={false}
        className={`relative z-10 h-full w-full object-contain transition-transform duration-500 ease-koda-out hover:scale-[1.04] ${
          isMono ? 'brand-logo-mono-filter' : 'brand-logo-color-glow'
        }`}
      />

      {/* Soft diagonal light sheen masked gently across the symbol */}
      {animated && (
        <span
          className="brand-logo-sheen pointer-events-none absolute inset-[8%] z-20 rounded-full"
          aria-hidden="true"
        />
      )}
    </div>
  );
};
