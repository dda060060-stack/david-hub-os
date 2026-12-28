import React, { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';

interface TracePoint {
  x: number;
  y: number;
}

interface Trace {
  points: TracePoint[];
  lengths: number[];
  totalLength: number;
}

interface Pulse {
  traceIndex: number;
  progress: number; // 0..1
  speed: number;
  length: number;
  delay: number;
}

interface CircuitBackgroundProps {
  active: boolean;
}

function buildTraces(w: number, h: number): Trace[] {
  const step = 48;
  const cols = Math.ceil(w / step) + 2;
  const rows = Math.ceil(h / step) + 2;
  const traces: Trace[] = [];

  // Deterministic pseudo-random generator for clean stable layout
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const count = Math.min(26, Math.max(12, Math.floor((w * h) / 48000)));

  for (let i = 0; i < count; i += 1) {
    const startCol = Math.floor(rand() * cols);
    const startRow = Math.floor(rand() * rows);
    const pts: TracePoint[] = [{ x: startCol * step, y: startRow * step }];
    const segments = 3 + Math.floor(rand() * 4);

    let cx = startCol;
    let cy = startRow;
    let dir = Math.floor(rand() * 4); // 0:right, 1:down, 2:left, 3:up

    for (let s = 0; s < segments; s += 1) {
      const len = 1 + Math.floor(rand() * 4);
      const dx = dir === 0 ? len : dir === 2 ? -len : 0;
      const dy = dir === 1 ? len : dir === 3 ? -len : 0;

      // Occasional 45-degree PCB bevel bend
      if (s > 0 && rand() > 0.45) {
        const bx = dir === 0 || dir === 2 ? Math.sign(dx) : rand() > 0.5 ? 1 : -1;
        const by = dir === 1 || dir === 3 ? Math.sign(dy) : rand() > 0.5 ? 1 : -1;
        cx += bx;
        cy += by;
        pts.push({ x: cx * step, y: cy * step });
      }

      cx += dx;
      cy += dy;
      pts.push({ x: cx * step, y: cy * step });
      dir = (dir + (rand() > 0.5 ? 1 : 3)) % 4;
    }

    const lengths: number[] = [];
    let totalLength = 0;
    for (let k = 1; k < pts.length; k += 1) {
      const d = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
      lengths.push(d);
      totalLength += d;
    }
    if (totalLength > step * 2) {
      traces.push({ points: pts, lengths, totalLength });
    }
  }

  return traces;
}

function pointAtDistance(trace: Trace, dist: number): TracePoint {
  let acc = 0;
  for (let i = 0; i < trace.lengths.length; i += 1) {
    const segLen = trace.lengths[i];
    if (acc + segLen >= dist || i === trace.lengths.length - 1) {
      const t = segLen > 0 ? Math.min(1, Math.max(0, (dist - acc) / segLen)) : 0;
      const a = trace.points[i];
      const b = trace.points[i + 1];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    acc += segLen;
  }
  return trace.points[0];
}

/**
 * Animated 2D PCB Circuit Canvas inspired by kodafrance.com's opening backdrop.
 * - Lightweight HTML5 Canvas (zero heavy WebGL bundle).
 * - Subtle pointer + scroll parallax offset.
 * - Traveling Periwinkle/Cobalt electrical pulses along 45°-beveled PCB traces.
 * - Pauses when tab is hidden; draws static blueprint frame under prefers-reduced-motion.
 */
export const CircuitBackground: React.FC<CircuitBackgroundProps> = ({ active }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let traces: Trace[] = [];
    let pulses: Pulse[] = [];
    let pointerX = 0;
    let pointerY = 0;
    let scrollY = window.scrollY;
    let rafId = 0;
    let lastTime = performance.now();

    const isDark = theme === 'dark';
    const traceColor = isDark ? 'rgba(255, 255, 255, 0.065)' : 'rgba(28, 25, 21, 0.065)';
    const padStroke = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(28, 25, 21, 0.11)';
    const pulseRGB = isDark ? '198, 213, 252' : '59, 91, 219';

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      traces = buildTraces(width, height);
      pulses = traces.map((_, idx) => ({
        traceIndex: idx,
        progress: (idx * 0.17) % 1,
        speed: 0.08 + (idx % 5) * 0.022,
        length: 68 + (idx % 3) * 32,
        delay: 0,
      }));
    };

    const draw = (dt: number) => {
      ctx.clearRect(0, 0, width, height);

      const offsetX = pointerX * -14;
      const offsetY = (pointerY * -10) + ((scrollY * -0.06) % 48);

      ctx.save();
      ctx.translate(offsetX, offsetY);

      // Draw base PCB traces & circular pads
      ctx.lineWidth = 1;
      ctx.strokeStyle = traceColor;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const trace of traces) {
        ctx.beginPath();
        trace.points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();

        // Start & end via pads
        const first = trace.points[0];
        const last = trace.points[trace.points.length - 1];
        ctx.beginPath();
        ctx.strokeStyle = padStroke;
        ctx.arc(first.x, first.y, 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = traceColor;
      }

      // Draw traveling signal pulses (skip when reduced motion is preferred)
      if (!reduceMotion) {
        for (const pulse of pulses) {
          pulse.progress += pulse.speed * dt;
          if (pulse.progress > 1.25) {
            pulse.progress = -0.15;
          }
          const trace = traces[pulse.traceIndex];
          if (!trace) continue;
          const headDist = pulse.progress * trace.totalLength;
          if (headDist < 0 || headDist > trace.totalLength + pulse.length) continue;

          const tailDist = Math.max(0, headDist - pulse.length);
          const clampedHead = Math.min(trace.totalLength, headDist);
          if (clampedHead <= tailDist) continue;

          const steps = 10;
          const headPt = pointAtDistance(trace, clampedHead);
          const tailPt = pointAtDistance(trace, tailDist);

          const grad = ctx.createLinearGradient(tailPt.x, tailPt.y, headPt.x, headPt.y);
          grad.addColorStop(0, `rgba(${pulseRGB}, 0)`);
          grad.addColorStop(0.7, `rgba(${pulseRGB}, ${isDark ? 0.38 : 0.28})`);
          grad.addColorStop(1, `rgba(${pulseRGB}, ${isDark ? 0.85 : 0.6})`);

          ctx.beginPath();
          for (let s = 0; s <= steps; s += 1) {
            const pt = pointAtDistance(trace, tailDist + ((clampedHead - tailDist) * s) / steps);
            if (s === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Bright leading signal dot
          ctx.beginPath();
          ctx.fillStyle = `rgba(${pulseRGB}, ${isDark ? 0.95 : 0.7})`;
          ctx.arc(headPt.x, headPt.y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    const loop = (now: number) => {
      if (!document.hidden) {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        draw(dt);
      } else {
        lastTime = now;
      }
      if (!reduceMotion) {
        rafId = requestAnimationFrame(loop);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / width - 0.5) * 2;
      pointerY = (e.clientY / height - 0.5) * 2;
    };

    const onScroll = () => {
      scrollY = window.scrollY;
      if (reduceMotion) draw(0);
    };

    resize();
    draw(0);
    if (!reduceMotion) {
      rafId = requestAnimationFrame(loop);
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, [active, theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-700 ease-koda-out ${
        active ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
};
