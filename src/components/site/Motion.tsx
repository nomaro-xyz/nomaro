"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/*
 * Site-wide scroll motion (referensi/recon-ui/MOTION.txt). Loops (tape, streaks, glows, arcs) are CSS keyframes in globals.css;
 * this adds what needs the scroll position:
 *   .rv / [data-reveal]  rises once in view (.in)
 *   .ink                 heading words run the colour sweep once
 *   .statement .w        words light up as the statement scrolls through the view
 *   [data-count]         numbers count up once in view
 * Everything is visible by default: hidden start states apply only under html.motion, set before paint by MOTION_BOOT (and
 * removed again if this never starts). Reduced motion: nothing moves. A hidden tab shows everything.
 */

const SEL = ".rv,[data-reveal],.ink,[data-count]";

function countUp(el: HTMLElement) {
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target)) return;
  const dec = Number(el.dataset.dec ?? 0);
  const pre = el.dataset.pre ?? "";
  const post = el.dataset.post ?? "";
  const t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / 900);
    const v = target * (1 - Math.pow(1 - k, 3));
    el.textContent = `${pre}${v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}${post}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function Motion() {
  const path = usePathname();

  useEffect(() => {
    (window as unknown as { __nmMotion?: boolean }).__nmMotion = true;
    const root = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.remove("motion");
      document.querySelectorAll<HTMLElement>(".statement .w").forEach((w) => w.classList.add("on"));
      return;
    }
    root.classList.add("motion");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          e.target.classList.add("in");
          if ((e.target as HTMLElement).dataset.count) countUp(e.target as HTMLElement);
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
    );
    const seen = new WeakSet<Element>();
    const observe = (scope: ParentNode) =>
      scope.querySelectorAll<HTMLElement>(SEL).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        el.querySelectorAll<HTMLElement>(".iw").forEach((w, i) => w.style.setProperty("--i", String(i)));
        io.observe(el);
      });
    observe(document);
    const mo = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => n instanceof HTMLElement && observe(n.parentNode ?? n))));
    mo.observe(document.body, { childList: true, subtree: true });

    const onScroll = () => {
      const vh = window.innerHeight || 800;
      document.querySelectorAll<HTMLElement>(".statement").forEach((s) => {
        const r = s.getBoundingClientRect();
        const k = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (vh * 0.5)));
        const words = s.querySelectorAll<HTMLElement>(".w");
        const lit = Math.round(k * words.length);
        words.forEach((w, i) => w.classList.toggle("on", i < lit));
      });
      document.querySelector(".nm-header")?.classList.toggle("scrolled", window.scrollY > 8);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      document.querySelectorAll<HTMLElement>(SEL).forEach((el) => el.classList.add("in"));
      document.querySelectorAll<HTMLElement>(".statement .w").forEach((w) => w.classList.add("on"));
    };
    document.addEventListener("visibilitychange", onHide);
    onHide();
    return () => {
      io.disconnect();
      mo.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [path]);

  return null;
}

/** A heading whose words run the colour sweep once in view. */
export function Ink({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`ink ${className}`}>
      {text.split(" ").map((w, i) => (
        <span key={i} className="iw">
          {w}
          {i < text.split(" ").length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}
