import React, { useRef } from 'react';

interface SpotlightCardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'button';
  type?: 'button' | 'submit' | 'reset';
  children: React.ReactNode;
}

/**
 * Koda-inspired translucent bordered card with cursor-tracking radial glow
 * and 1px masked border highlight. Uses CSS custom properties (--x, --y)
 * directly on the DOM node so pointer tracking triggers zero React re-renders.
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  as = 'div',
  className = '',
  onPointerMove,
  children,
  ...rest
}) => {
  const ref = useRef<HTMLElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--x', `${e.clientX - rect.left}px`);
      el.style.setProperty('--y', `${e.clientY - rect.top}px`);
    }
    onPointerMove?.(e);
  };

  const Component = as as React.ElementType;
  return (
    <Component
      ref={ref}
      onPointerMove={handlePointerMove}
      className={`hub-card spotlight ${className}`}
      {...rest}
    >
      {children}
    </Component>
  );
};
