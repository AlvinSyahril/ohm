import React, { useEffect, useRef, useState } from 'react';
import lottie, { AnimationItem } from 'lottie-web';
import santaSleighData from '../assets/santa-sleigh.json';

interface Snowflake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  bokeh: boolean;
}

/**
 * Shared activity & motion preference hook so every seasonal animation pauses
 * whenever the window loses focus/visibility or prefers-reduced-motion is set.
 */
function useSeasonalAnimationState() {
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [windowActive, setWindowActive] = useState(() => {
    if (typeof document === 'undefined') return true;
    return (
      document.visibilityState === 'visible' &&
      (typeof document.hasFocus !== 'function' || document.hasFocus())
    );
  });

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => setReducedMotion(Boolean(mq?.matches));
    mq?.addEventListener?.('change', onMotionChange);

    const syncWindow = () => {
      setWindowActive(
        document.visibilityState === 'visible' &&
          (typeof document.hasFocus !== 'function' || document.hasFocus())
      );
    };
    document.addEventListener('visibilitychange', syncWindow);
    window.addEventListener('focus', syncWindow);
    window.addEventListener('blur', syncWindow);

    return () => {
      mq?.removeEventListener?.('change', onMotionChange);
      document.removeEventListener('visibilitychange', syncWindow);
      window.removeEventListener('focus', syncWindow);
      window.removeEventListener('blur', syncWindow);
    };
  }, []);

  return { reducedMotion, windowActive };
}

function createSnowflake(width: number, height: number, scatterY = true): Snowflake {
  const bokeh = Math.random() < 0.15;
  return {
    x: Math.random() * width,
    y: scatterY ? Math.random() * height : -8 - Math.random() * 24,
    vx: (Math.random() - 0.5) * 6,
    vy: bokeh ? 12 + Math.random() * 12 : 18 + Math.random() * 22,
    radius: bokeh ? 2.6 + Math.random() * 1.8 : 0.75 + Math.random() * 1.55,
    alpha: bokeh ? 0.08 + Math.random() * 0.1 : 0.28 + Math.random() * 0.42,
    swayAmp: bokeh ? 6 + Math.random() * 8 : 8 + Math.random() * 14,
    swaySpeed: 0.45 + Math.random() * 0.65,
    phase: Math.random() * Math.PI * 2,
    bokeh,
  };
}

/**
 * Full-viewport ambient winter snow overlay kept strictly non-interactive
 * (`pointer-events-none`) above the obsidian workspace.
 */
export const WinterSnowCanvas: React.FC<{ active: boolean }> = ({ active }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes: Snowflake[] = [];
    let rafId = 0;
    let lastTs = performance.now();

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const target = Math.min(72, Math.max(26, Math.round((width * height) / 28000)));
      while (flakes.length < target) flakes.push(createSnowflake(width, height, true));
      if (flakes.length > target) flakes.length = target;
    };

    const drawFrame = (tSec: number, dt: number, advance: boolean) => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        if (advance) {
          const sway = Math.sin(tSec * f.swaySpeed + f.phase) * f.swayAmp;
          f.x += (f.vx + sway) * dt;
          f.y += f.vy * dt;
          if (f.y > height + 10) {
            flakes[i] = createSnowflake(width, height, false);
            continue;
          }
          if (f.x < -12) f.x = width + 10;
          if (f.x > width + 12) f.x = -10;
        }

        if (f.bokeh) {
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 2.2);
          grad.addColorStop(0, `rgba(226, 240, 252, ${f.alpha})`);
          grad.addColorStop(1, 'rgba(226, 240, 252, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius * 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(236, 244, 252, ${f.alpha})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const shouldAnimate = () =>
      !mq?.matches &&
      document.visibilityState === 'visible' &&
      (typeof document.hasFocus !== 'function' || document.hasFocus());

    const tick = (ts: number) => {
      if (!shouldAnimate()) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      drawFrame(ts / 1000, dt, true);
      rafId = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (shouldAnimate()) {
        lastTs = performance.now();
        if (!rafId) rafId = requestAnimationFrame(tick);
      } else {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        drawFrame(0, 0, false);
      }
    };

    resize();
    drawFrame(0, 0, false);
    if (shouldAnimate()) {
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', syncLoop);
    window.addEventListener('focus', syncLoop);
    window.addEventListener('blur', syncLoop);
    mq?.addEventListener?.('change', syncLoop);

    return () => {
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', syncLoop);
      window.removeEventListener('focus', syncLoop);
      window.removeEventListener('blur', syncLoop);
      mq?.removeEventListener?.('change', syncLoop);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-holiday-snow="true"
      className="pointer-events-none fixed inset-0 z-[46]"
    />
  );
};

function createSeededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedural dense crystalline frost & rime-ice corner texture modeled after
 * frosted glass corners (powdery frost haze + micro ice shards + soft radial fade).
 */
const CornerFrostCluster: React.FC<{ side: 'left' | 'right' }> = ({ side }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 168;
    const h = 76;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const rand = createSeededRandom(side === 'left' ? 12252026 : 12262026);

    // 1. Dense glacial mist hugging the corner
    const baseMist = ctx.createRadialGradient(0, h, 2, 10, h - 4, 152);
    baseMist.addColorStop(0, 'rgba(232, 244, 255, 0.52)');
    baseMist.addColorStop(0.28, 'rgba(205, 228, 248, 0.30)');
    baseMist.addColorStop(0.58, 'rgba(176, 210, 238, 0.11)');
    baseMist.addColorStop(1, 'rgba(176, 210, 238, 0)');
    ctx.fillStyle = baseMist;
    ctx.fillRect(0, 0, w, h);

    // Subtle secondary ice pocket higher up the vertical edge
    const sideMist = ctx.createRadialGradient(0, 18, 0, 0, 24, 72);
    sideMist.addColorStop(0, 'rgba(224, 240, 252, 0.24)');
    sideMist.addColorStop(1, 'rgba(224, 240, 252, 0)');
    ctx.fillStyle = sideMist;
    ctx.fillRect(0, 0, w, h);

    // 2. Organic blotchy rime-ice patches (cloudy frosted glass feel)
    for (let i = 0; i < 42; i++) {
      const dist = Math.pow(rand(), 1.35);
      const angle = rand() * (Math.PI * 0.48);
      const cx = Math.cos(angle) * dist * 138;
      const cy = h - Math.sin(angle) * dist * 70;
      const rad = 5 + rand() * 14 * (1 - dist * 0.55);
      const patch = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      const alpha = (0.14 + rand() * 0.16) * (1 - dist * 0.65);
      patch.addColorStop(0, `rgba(236, 246, 255, ${alpha.toFixed(3)})`);
      patch.addColorStop(1, 'rgba(236, 246, 255, 0)');
      ctx.fillStyle = patch;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Crystalline frost needles & 60-degree micro-shards
    ctx.lineCap = 'round';
    for (let i = 0; i < 210; i++) {
      const dist = Math.pow(rand(), 1.4);
      const angle = rand() * (Math.PI * 0.48);
      const x = Math.cos(angle) * dist * 142;
      const y = h - Math.sin(angle) * dist * 70;
      const len = 1.8 + rand() * 5.2 * (1 - dist * 0.45);
      const dir = -angle + (rand() - 0.5) * 1.1;
      const alpha = (0.16 + rand() * 0.34) * (1 - dist * 0.72);

      ctx.strokeStyle =
        rand() > 0.35
          ? `rgba(242, 249, 255, ${alpha.toFixed(3)})`
          : `rgba(186, 224, 250, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.55 + rand() * 0.75;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const x2 = x + Math.cos(dir) * len;
      const y2 = y + Math.sin(dir) * len;
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (len > 3.8 && rand() > 0.45) {
        const branchDir = dir + (rand() > 0.5 ? 0.85 : -0.85);
        ctx.beginPath();
        ctx.moveTo((x + x2) * 0.5, (y + y2) * 0.5);
        ctx.lineTo(
          (x + x2) * 0.5 + Math.cos(branchDir) * (len * 0.55),
          (y + y2) * 0.5 + Math.sin(branchDir) * (len * 0.55)
        );
        ctx.stroke();
      }
    }

    // 4. Powdery ice grain & bright frost glints
    for (let i = 0; i < 360; i++) {
      const dist = Math.pow(rand(), 1.5);
      const angle = rand() * (Math.PI * 0.49);
      const x = Math.cos(angle) * dist * 150;
      const y = h - Math.sin(angle) * dist * 72;
      const r = 0.4 + rand() * 1.05;
      const alpha = (0.18 + rand() * 0.52) * (1 - dist * 0.72);
      ctx.fillStyle = `rgba(248, 252, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Soft feathered corner mask so the frost dissolves naturally
    ctx.globalCompositeOperation = 'destination-in';
    const mask = ctx.createRadialGradient(0, h, 8, 8, h - 4, 158);
    mask.addColorStop(0, 'rgba(0, 0, 0, 1)');
    mask.addColorStop(0.55, 'rgba(0, 0, 0, 0.82)');
    mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }, [side]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`absolute bottom-0 pointer-events-none ${
        side === 'left' ? 'left-0' : 'right-0 -scale-x-100'
      }`}
    />
  );
};

/**
 * Draped organic snow ridge along the top edge + dense frosted ice corners inside
 * FloatingPlayerDeck without obstructing the interactive Seek Slider or controls.
 */
export const PlayerBarFrostOverlay: React.FC = () => (
  <div
    aria-hidden
    data-holiday-frost="true"
    className="pointer-events-none select-none absolute inset-0"
  >
    {/* Subtle chilled frost mist along the top inner border */}
    <div className="absolute top-0 inset-x-0 h-3 z-[2] bg-gradient-to-b from-[#dbeeff]/[0.11] to-transparent" />

    {/* Undulating drifted snow cap perched gently along the top edge beneath the snow seeker */}
    <svg
      viewBox="0 0 1200 18"
      preserveAspectRatio="none"
      className="absolute -top-[7px] inset-x-0 w-full h-[10px] z-[5] opacity-90"
    >
      <defs>
        <linearGradient id="ohm-snow-ridge-fill" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(236, 245, 255, 0.35)" />
          <stop offset="6%" stopColor="rgba(241, 247, 253, 0.86)" />
          <stop offset="50%" stopColor="rgba(247, 251, 255, 0.9)" />
          <stop offset="94%" stopColor="rgba(241, 247, 253, 0.86)" />
          <stop offset="100%" stopColor="rgba(236, 245, 255, 0.35)" />
        </linearGradient>
        <linearGradient id="ohm-snow-ridge-shadow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgba(255, 255, 255, 0.92)" />
          <stop offset="68%" stopColor="rgba(216, 234, 250, 0.72)" />
          <stop offset="100%" stopColor="rgba(165, 200, 228, 0.2)" />
        </linearGradient>
      </defs>
      <path
        d="M0,18 L0,13 C24,9 46,6 76,10 C102,13 128,4 162,7 C194,10 218,12 246,8 C278,4 306,11 340,9 C374,7 398,3 434,8 C468,12 496,6 528,7 C560,8 584,12 618,8 C652,4 680,10 712,9 C746,8 776,3 812,7 C846,11 872,12 904,8 C936,4 966,11 1002,8 C1038,5 1068,11 1102,9 C1132,7 1166,8 1200,13 L1200,18 Z"
        fill="url(#ohm-snow-ridge-fill)"
      />
      <path
        d="M0,13 C24,9 46,6 76,10 C102,13 128,4 162,7 C194,10 218,12 246,8 C278,4 306,11 340,9 C374,7 398,3 434,8 C468,12 496,6 528,7 C560,8 584,12 618,8 C652,4 680,10 712,9 C746,8 776,3 812,7 C846,11 872,12 904,8 C936,4 966,11 1002,8 C1038,5 1068,11 1102,9 C1132,7 1166,8 1200,13"
        fill="none"
        stroke="url(#ohm-snow-ridge-shadow)"
        strokeWidth="1.2"
      />
    </svg>

    {/* Clipped corner frost textures inside the bar background */}
    <div className="absolute inset-0 overflow-hidden z-[1]">
      <CornerFrostCluster side="left" />
      <CornerFrostCluster side="right" />
    </div>
  </div>
);

/**
 * Option A header animation: Santa's sleigh stacked with wrapped gift boxes
 * pulled by two trotting reindeer gliding periodically beside SearchBox.
 */
export const SantaSleighGlide: React.FC = () => {
  const laneRef = useRef<HTMLDivElement | null>(null);
  const lottieRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<AnimationItem | null>(null);
  const [runwayWidth, setRunwayWidth] = useState(420);
  const { reducedMotion, windowActive } = useSeasonalAnimationState();

  useEffect(() => {
    const el = laneRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = el.clientWidth;
      if (next > 0) setRunwayWidth(next);
    };
    updateWidth();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateWidth) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion || !lottieRef.current) return;
    const anim = lottie.loadAnimation({
      container: lottieRef.current,
      renderer: 'svg',
      loop: true,
      autoplay: false,
      animationData: santaSleighData,
      rendererSettings: {
        preserveAspectRatio: 'xMidYMid meet',
      },
    });
    animRef.current = anim;
    return () => {
      animRef.current = null;
      anim.destroy();
    };
  }, [reducedMotion]);

  useEffect(() => {
    const anim = animRef.current;
    if (!anim) return;
    if (windowActive && !reducedMotion) {
      anim.play();
    } else {
      anim.pause();
    }
  }, [windowActive, reducedMotion]);

  if (reducedMotion) return null;

  return (
    <div
      ref={laneRef}
      aria-hidden
      data-holiday-santa="true"
      style={{
        ['--santa-runway-w' as string]: `${runwayWidth}px`,
        maskImage: 'linear-gradient(to right, transparent 0%, black 7%, black 91%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to right, transparent 0%, black 7%, black 91%, transparent 100%)',
      }}
      className="hidden md:block flex-1 min-w-[140px] h-12 relative overflow-hidden pointer-events-none select-none"
    >
      <div
        className="santa-sleigh-track absolute top-1/2 -translate-y-1/2 left-0 w-[154px] h-[45px]"
        style={{
          animationPlayState: windowActive ? 'running' : 'paused',
        }}
      >
        <div
          ref={lottieRef}
          className="w-full h-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
        />
      </div>
    </div>
  );
};
