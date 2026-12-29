import React from 'react';

interface ProjectEmblemProps {
  className?: string;
}

/**
 * Dedicated vector emblem for "Projet Génie Électrique".
 * Octagonal symmetry matching Hub TechGenie's visual language + stylized
 * high-voltage lightning bolt + fine circuit terminal pins.
 * Strictly neutral + --brand-blue (zero green, zero orange).
 */
export const ProjectEmblem: React.FC<ProjectEmblemProps> = ({ className = 'h-12 w-12 sm:h-14 sm:w-14' }) => {
  return (
    <div
      className={`group relative inline-flex shrink-0 items-center justify-center rounded-2xl border border-line bg-surface p-1.5 transition-colors duration-300 hover:border-brand-blue/50 ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className="h-full w-full text-fg-strong transition-transform duration-500 ease-koda-out group-hover:scale-105"
      >
        {/* Outer octagonal frame */}
        <polygon
          points="22,6 42,6 58,22 58,42 42,58 22,58 6,42 6,22"
          stroke="currentColor"
          strokeOpacity="0.82"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Subtle inner octagon hairline */}
        <polygon
          points="24.5,11.5 39.5,11.5 52.5,24.5 52.5,39.5 39.5,52.5 24.5,52.5 11.5,39.5 11.5,24.5"
          stroke="rgb(var(--brand-blue))"
          strokeOpacity="0.4"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Circuit terminal leads & nodes */}
        <g stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round">
          <path d="M32 6 V11.5" />
          <path d="M32 52.5 V58" />
          <path d="M6 32 H13" />
          <path d="M51 32 H58" />
          <circle cx="32" cy="6" r="2" fill="rgb(var(--brand-blue))" stroke="none" />
          <circle cx="32" cy="58" r="2" fill="rgb(var(--brand-blue))" stroke="none" />
          <circle cx="6" cy="32" r="2" fill="currentColor" stroke="none" />
          <circle cx="58" cy="32" r="2" fill="currentColor" stroke="none" />
        </g>

        {/* Stylized high-voltage lightning bolt (accented in --brand-blue) */}
        <path
          d="M35.5 16 L21.5 34 H31.5 L28.5 48 L42.5 30 H32.5 L35.5 16Z"
          fill="rgb(var(--brand-blue))"
          stroke="rgb(var(--brand-blue))"
          strokeWidth="0.75"
          strokeLinejoin="round"
          className="project-emblem-bolt"
        />
      </svg>
    </div>
  );
};
