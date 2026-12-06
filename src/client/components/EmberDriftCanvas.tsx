import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/audioEngine';

type AtmosphereMode = 'ember' | 'snow';

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  twinkleSpeed: number;
  phase: number;
  tone: 'silver' | 'amber' | 'accent';
}

interface EmberDriftCanvasProps {
  active: boolean;
  isPlaying: boolean;
  mode?: AtmosphereMode;
}

const EMBER_TONE_RGB: Record<Mote['tone'], string> = {
  silver: '226, 232, 228',
  amber: '224, 194, 152',
  accent: '46, 184, 114',
};

const SNOW_TONE_RGB: Record<Mote['tone'], string> = {
  silver: '236, 244, 252',
  amber: '198, 224, 246',
  accent: '255, 255, 255',
};

function createMote(
  width: number,
  height: number,
  scatterY = true,
  mode: AtmosphereMode = 'ember'
): Mote {
  const roll = Math.random();
  const tone: Mote['tone'] = roll < 0.62 ? 'silver' : roll < 0.85 ? 'amber' : 'accent';
  const isSnow = mode === 'snow';
  return {
    x: Math.random() * width,
    y: scatterY ? Math.random() * height : isSnow ? -10 - Math.random() * 20 : height + Math.random() * 20,
    vx: (Math.random() - 0.5) * 8,
    vy: isSnow ? 7 + Math.random() * 14 : -(5 + Math.random() * 11),
    radius: isSnow ? 0.85 + Math.random() * 1.45 : 0.75 + Math.random() * 1.15,
    baseAlpha: isSnow ? 0.16 + Math.random() * 0.28 : 0.14 + Math.random() * 0.24,
    twinkleSpeed: 0.55 + Math.random() * 1.15,
    phase: Math.random() * Math.PI * 2,
    tone,
  };
}

/**
 * Minimal starlight / ember drift (or winter snow drift) backdrop for the Now Playing stage.
 * Uses smooth star-like shimmer as the base and lets damped bass/energy inertia
 * gently carry drift velocity without distracting flashes.
 */
export const EmberDriftCanvas: React.FC<EmberDriftCanvasProps> = ({
  active,
  isPlaying,
  mode = 'ember',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playingRef = useRef(isPlaying);
  playingRef.current = isPlaying;

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let motes: Mote[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.min(72, Math.max(36, Math.round((width * height) / 22000)));
      if (motes.length === 0) {
        motes = Array.from({ length: targetCount }, () => createMote(width, height, true, mode));
      } else if (motes.length < targetCount) {
        while (motes.length < targetCount) motes.push(createMote(width, height, true, mode));
      } else if (motes.length > targetCount) {
        motes.length = targetCount;
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const palette = mode === 'snow' ? SNOW_TONE_RGB : EMBER_TONE_RGB;
    const isSnow = mode === 'snow';

    const drawFrame = (nowSec: number, dt: number, smoothBass: number, smoothEnergy: number) => {
      ctx.clearRect(0, 0, width, height);
      const playing = playingRef.current;
      // Calm starfield / gentle snowfall when paused; smooth lift or drift when playing
      const driftScale = isSnow
        ? playing
          ? 0.7 + smoothEnergy * 0.85 + smoothBass * 0.55
          : 0.45
        : playing
          ? 0.45 + smoothEnergy * 1.15 + smoothBass * 0.85
          : 0.08;
      const warmthBoost = playing ? smoothBass * 0.12 + smoothEnergy * 0.08 : 0;

      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        if (!reducedMotion) {
          const sway = isSnow ? Math.sin(nowSec * m.twinkleSpeed + m.phase) * 7 : 0;
          m.x += (m.vx + sway) * dt * driftScale;
          m.y += m.vy * dt * driftScale;

          if (isSnow && m.y > height + 12) {
            m.y = -10;
            m.x = Math.random() * width;
          } else if (!isSnow && m.y < -12) {
            m.y = height + 10;
            m.x = Math.random() * width;
          }
          if (m.x < -12) m.x = width + 10;
          else if (m.x > width + 12) m.x = -10;
        }

        const twinkle = 0.65 + 0.35 * Math.sin(nowSec * m.twinkleSpeed + m.phase);
        const alpha = Math.min(0.55, m.baseAlpha * twinkle + (m.tone !== 'silver' ? warmthBoost : warmthBoost * 0.45));
        ctx.fillStyle = `rgba(${palette[m.tone]}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (reducedMotion) {
      drawFrame(0, 0, 0, 0);
      return () => ro?.disconnect();
    }

    let rafId = 0;
    let lastTs = performance.now();
    let smoothBass = 0;
    let smoothEnergy = 0;

    const isWindowActive = () =>
      document.visibilityState === 'visible' &&
      (typeof document.hasFocus !== 'function' || document.hasFocus());

    const tick = (ts: number) => {
      if (!isWindowActive()) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const sample = playingRef.current ? audioEngine.sampleAtmosphere() : { bass: 0, overall: 0 };
      const lerp = 1 - Math.exp(-dt * 4.5);
      smoothBass += (sample.bass - smoothBass) * lerp;
      smoothEnergy += (sample.overall - smoothEnergy) * lerp;

      drawFrame(ts / 1000, dt, smoothBass, smoothEnergy);
      rafId = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (isWindowActive()) {
        lastTs = performance.now();
        if (!rafId) rafId = requestAnimationFrame(tick);
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    if (isWindowActive()) {
      rafId = requestAnimationFrame(tick);
    }
    document.addEventListener('visibilitychange', syncLoop);
    window.addEventListener('focus', syncLoop);
    window.addEventListener('blur', syncLoop);

    return () => {
      document.removeEventListener('visibilitychange', syncLoop);
      window.removeEventListener('focus', syncLoop);
      window.removeEventListener('blur', syncLoop);
      ro?.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [active, mode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0"
    />
  );
};
