import { useLayoutEffect, useRef, useState } from "react";

const wrap = (x: number, length: number) => ((x % length) + length) % length;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Adjacent cards share the 16% enlargement. Moving their centres by half the
// extra width keeps the gutter constant, even halfway through a swipe.
export function placement(index: number, position: number, count: number) {
  const d = wrap(index - position + count / 2, count) - count / 2;
  const distance = Math.abs(d);
  const focus = distance < 1 ? (1 + Math.cos(Math.PI * d)) / 2 : 0;
  const shift = (d + Math.sign(d) * .08 * (1 - focus)) / 1.16;
  const scale = (1 + .16 * focus) / 1.16;
  return {
    transform: `translate3d(calc(${shift * 100 - 50}% + var(--gap) * ${d}), 0, 0) scale(${scale})`,
    "--focus": focus,
    "--distance": distance,
    "--drift": `${-shift * 51 / scale}%`,
  };
}

export function useProjectLoop(start: number, blocked: boolean, expanded: boolean) {
  const rail = useRef<HTMLDivElement>(null);
  const position = useRef(start);
  const step = useRef<(direction: number) => void>(() => {});
  const [paused, setPaused] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  useLayoutEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => { if (reduced.matches) setPaused(true); };
    change();
    reduced.addEventListener("change", change);
    return () => reduced.removeEventListener("change", change);
  }, []);

  useLayoutEffect(() => {
    const host = rail.current;
    if (!host || expanded) return;
    const track = host.querySelector<HTMLElement>("[data-track]")!;
    const cards = Array.from(track.querySelectorAll("button"));
    const count = cards.length;
    const mobile = window.matchMedia("(max-width: 579px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, timer = 0, last = 0, resume = 0, speed = 0, suppressClick = 0;
    let visible = false, hover = false;
    let keyboard = !!host.querySelector(":focus-visible");
    let slide: { from: number; to: number; start: number; duration: number } | undefined;
    let pointer: { id: number; x: number; y: number; time: number; velocity: number; dragged: boolean } | undefined;

    function paint() {
      cards.forEach((card, i) => {
        const style = placement(i, position.current, count);
        const distance = style["--distance"];
        const hidden = distance > (mobile.matches ? 1.6 : 2.25);
        if (card.hidden !== hidden) card.hidden = hidden;
        if (hidden) return;
        const tab = distance <= (mobile.matches ? .5 : 1.22) ? 0 : -1;
        if (card.tabIndex !== tab) card.tabIndex = tab;
        card.style.transform = style.transform;
        card.style.setProperty("--focus", String(style["--focus"]));
        card.style.setProperty("--distance", String(distance));
        card.style.setProperty("--drift", style["--drift"]);
      });
    }

    const playing = () => !paused && !hover && !keyboard && !timer && !pointer;
    function wake() {
      if (frame || blocked || !visible || document.hidden || (!slide && !playing())) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function rest(ms: number) {
      speed = 0;
      resume = performance.now() + ms;
      wake();
    }
    function settle(to: number) {
      slide = undefined;
      position.current = wrap(to, count);
      paint();
      setAnnouncement(`${cards[position.current].dataset.title}, ${position.current + 1} of ${count}`);
      rest(2300);
    }
    function tick(now: number) {
      frame = 0;
      if (!visible || document.hidden) return;
      const dt = clamp(now - last, 0, 50);
      last = now;
      if (slide) {
        const { from, to, start, duration } = slide;
        const t = clamp((now - start) / duration, 0, 1);
        if (t === 1) return settle(to);
        position.current = from + (to - from) * (1 - (1 - t) ** 3 * (1 + 3 * t));
        paint();
      } else {
        if (!playing()) return;
        if (now >= resume) {
          const rate = 1 / (mobile.matches ? 9520 : 8500);
          speed += (rate - speed) * (1 - Math.exp(-dt / 215));
          position.current = wrap(position.current + speed * dt, count);
          paint();
        }
      }
      frame = requestAnimationFrame(tick);
    }
    function glide(to: number) {
      window.clearTimeout(timer);
      timer = 0;
      const from = position.current;
      const distance = Math.abs(to - from);
      if (reduced.matches || distance < .001) return settle(to);
      slide = { from, to, start: performance.now(), duration: clamp(530 * Math.sqrt(distance), 210, 620) };
      wake();
    }
    step.current = direction => {
      if (pointer || blocked) return;
      const pos = position.current;
      const base = slide && (slide.to - pos) * direction > 0 ? slide.to : pos;
      const to = direction > 0 ? Math.floor(base + .17) + 1 : Math.ceil(base - .17) - 1;
      glide(clamp(to, Math.floor(pos) - 2, Math.ceil(pos) + 2));
    };

    const events = new AbortController();
    const { signal } = events;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });
    observer.observe(host);
    document.addEventListener("visibilitychange", wake, { signal });
    mobile.addEventListener("change", paint, { signal });
    host.addEventListener("focusin", e => {
      if (e.target instanceof HTMLElement && e.target.matches(":focus-visible")) keyboard = true;
    }, { signal });
    host.addEventListener("focusout", e => {
      if (!host.contains(e.relatedTarget as Node | null)) { keyboard = false; rest(420); }
    }, { signal });
    host.addEventListener("keydown", e => {
      keyboard = true;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const direction = e.key === "ArrowLeft" ? -1 : 1;
      if (track.contains(e.target as Node)) {
        host.querySelector<HTMLButtonElement>(`[data-direction="${direction}"]`)?.focus({ preventScroll: true });
      }
      step.current(direction);
    }, { signal });
    host.addEventListener("pointerdown", () => { keyboard = false; }, { signal });
    track.addEventListener("pointerleave", e => {
      if (e.pointerType === "mouse" && hover) { hover = false; rest(180); }
    }, { signal });
    // Measure only during direct manipulation, never in the frame loop.
    const pitch = () => cards.find(c => !c.hidden)!.offsetWidth * 1.08 / 1.16 + parseFloat(getComputedStyle(track).columnGap);
    track.addEventListener("pointerdown", e => {
      if (!e.isPrimary || pointer || e.button !== 0) return;
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now(), velocity: 0, dragged: false };
      suppressClick = 0;
    }, { signal });
    track.addEventListener("pointermove", e => {
      if (!pointer) {
        if (e.pointerType === "mouse") hover = true;
        return;
      }
      if (pointer.id !== e.pointerId) return;
      const dx = e.clientX - pointer.x;
      if (!pointer.dragged) {
        if (Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(e.clientY - pointer.y)) return;
        track.setPointerCapture(e.pointerId);
        pointer.dragged = true;
        slide = undefined;
        window.clearTimeout(timer);
        timer = 0;
        track.dataset.dragging = "";
      }
      const now = performance.now();
      const delta = -dx / pitch();
      pointer.velocity = pointer.velocity * .36 + .64 * delta / clamp(now - pointer.time, 5, 85);
      pointer.x = e.clientX;
      pointer.time = now;
      position.current += delta;
      paint();
    }, { signal });
    const release = (e: PointerEvent) => {
      if (!pointer || e.pointerId !== pointer.id) return;
      const p = pointer;
      pointer = undefined;
      delete track.dataset.dragging;
      if (!p.dragged) return rest(500);
      suppressClick = performance.now() + 380;
      const inertia = p.velocity * Math.exp(-(performance.now() - p.time) / 72) * 145;
      glide(Math.round(position.current + (e.type === "pointerup" ? clamp(inertia, -.75, .75) : 0)));
    };
    window.addEventListener("pointerup", release, { capture: true, signal });
    window.addEventListener("pointercancel", release, { capture: true, signal });
    track.addEventListener("lostpointercapture", e => {
      // Touch starts with implicit capture on the card. Its loss bubbles up
      // when the track takes over, while the swipe is still in progress.
      if (e.target === track) release(e);
    }, { signal });
    track.addEventListener("click", e => {
      if (e.detail && performance.now() < suppressClick) { e.preventDefault(); e.stopPropagation(); }
    }, { capture: true, signal });
    track.addEventListener("wheel", e => {
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (e.ctrlKey || pointer || !dx || (!e.shiftKey && Math.abs(e.deltaY) >= Math.abs(dx))) return;
      e.preventDefault();
      slide = undefined;
      window.clearTimeout(timer);
      position.current += dx * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? pitch() : 1) / pitch();
      paint();
      timer = window.setTimeout(() => glide(Math.round(position.current)), 130);
    }, { passive: false, signal });
    paint();
    return () => {
      events.abort();
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      observer.disconnect();
      delete track.dataset.dragging;
    };
  }, [blocked, expanded, paused]);
  return { rail, step, paused, setPaused, announcement };
}
