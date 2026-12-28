import React, { useEffect, useRef, useState } from 'react';

interface RevealOnScrollProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * Fail-safe scroll reveal wrapper:
 * - Immediately visible when prefers-reduced-motion is enabled.
 * - Immediately visible if IntersectionObserver is unavailable.
 * - Safety timeout guarantees fast scrolling never leaves any block stuck at opacity: 0.
 */
export const RevealOnScroll: React.FC<RevealOnScrollProps> = ({
  children,
  className = '',
  delayMs = 0,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'visible' | 'pending'>('visible');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setState('visible');
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setState('visible');
      return;
    }

    const rect = el.getBoundingClientRect();
    // Already inside or above viewport on mount: keep immediately visible
    if (rect.top < window.innerHeight * 0.95) {
      setState('visible');
      return;
    }

    setState('pending');

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState('visible');
          observer.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px -24px 0px' }
    );
    observer.observe(el);

    // Safety fallback for rapid programmatic scrolls
    const fallbackTimer = window.setTimeout(() => {
      setState('visible');
      observer.disconnect();
    }, 900);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  return (
    <div
      ref={ref}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`reveal ${state === 'pending' ? 'reveal-pending' : 'is-visible'} ${className}`}
    >
      {children}
    </div>
  );
};
