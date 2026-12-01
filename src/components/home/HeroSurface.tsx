"use client";

import { useEffect, useRef } from "react";

/*
 * The landing's signature effect: a field of contour lines forming a slow, glowing "margin surface". Drawn with SVG paths and
 * moved with requestAnimationFrame; still under reduced motion, paused when off screen or the tab is hidden.
 */
const LINES = 26;
const W = 1440;
const H = 340;

function surface(t: number) {
  const out: string[] = [];
  for (let j = 0; j < LINES; j++) {
    const depth = j / (LINES - 1);
    const y0 = 40 + depth * (H - 60);
    let d = "";
    for (let i = 0; i <= 72; i++) {
      const x = (i / 72) * W;
      const u = i / 72;
      const ridge = Math.exp(-Math.pow((u - 0.52) / 0.22, 2)) * (70 - depth * 40);
      const wave = Math.sin(u * 6.2 + t + depth * 2.1) * (10 + depth * 8) + Math.sin(u * 13 - t * 0.7 + j) * 3;
      const y = y0 - ridge * (1 - depth * 0.5) + wave * (0.6 + depth * 0.4);
      d += `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    }
    out.push(d);
  }
  return out;
}

export function HeroSurface() {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const paths = [...svg.querySelectorAll<SVGPathElement>("path.ln")];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(svg);
    const t0 = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.visibilityState === "hidden") return;
      const d = surface(((now - t0) / 1000) * 0.15 * Math.PI);
      paths.forEach((p, i) => p.setAttribute("d", d[i]));
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, []);
  const d = surface(0);
  return (
    <svg ref={ref} className="surface" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="sf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e1ff66" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ccff00" stopOpacity="0.05" />
        </linearGradient>
        <radialGradient id="sg" cx="0.52" cy="0.35" r="0.6">
          <stop offset="0" stopColor="#ccff00" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ccff00" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#sg)" />
      {d.map((p, i) => (
        <path key={i} className="ln" d={p} fill="none" stroke={i === 9 ? "#e2eac4" : "url(#sf)"} strokeWidth={i === 9 ? 1.6 : 1} opacity={i === 9 ? 0.9 : 0.35 + (i / LINES) * 0.5} />
      ))}
    </svg>
  );
}
