import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { PrayanaLogo } from './PrayanaLogo';
import {
  attachCompassAudioUnlockListeners,
  playCompassTick,
  unlockCompassAudio,
} from '../../utils/compassAudio';

interface CompassLoaderProps {
  theme?: 'light' | 'dark';
  variant?: 'fullscreen' | 'overlay' | 'inline';
  statusText?: string;
  className?: string;
}

const CLICK_MILESTONES = [18, 36, 54, 72, 88, 100];

const COLORS = {
  terracotta: '#C44D34',
  cobalt: '#42528C',
  ochre: '#DDA838',
};

/**
 * Interactive coordinate grid canvas that smoothly bends radially outward around the center logo.
 */
const BendingGridCanvas: React.FC<{ isLight: boolean; compact?: boolean }> = ({
  isLight,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: -1000, y: -1000, active: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const startTime = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      };
    };
    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);

    const GRID = 48;
    const STEP = 18;
    const CENTER_RADIUS = compact ? 130 : 210;
    const CURSOR_RADIUS = 175;

    const warpPoint = (px: number, py: number, elapsedSec: number) => {
      let wx = px;
      let wy = py;
      const cx = width / 2;
      const cy = height / 2;

      const cdx = wx - cx;
      const cdy = wy - cy;
      const cDist = Math.sqrt(cdx * cdx + cdy * cdy) || 0.001;
      if (cDist < CENTER_RADIUS) {
        const t = 1 - cDist / CENTER_RADIUS;
        const pulse = 1 + 0.14 * Math.sin(elapsedSec * 3.2);
        const push = Math.pow(t, 1.55) * (compact ? 11 : 20) * pulse;
        wx += (cdx / cDist) * push;
        wy += (cdy / cDist) * push;
      }

      const p = pointerRef.current;
      if (p.active) {
        const pdx = wx - p.x;
        const pdy = wy - p.y;
        const pDist = Math.sqrt(pdx * pdx + pdy * pdy) || 0.001;
        if (pDist < CURSOR_RADIUS) {
          const t = 1 - pDist / CURSOR_RADIUS;
          const push = Math.pow(t, 1.6) * 14;
          wx += (pdx / pDist) * push;
          wy += (pdy / pDist) * push;
        }
      }

      return [wx, wy];
    };

    const draw = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      ctx.clearRect(0, 0, width, height);

      const baseLineAlpha = isLight
        ? compact
          ? 0.08
          : 0.12
        : compact
        ? 0.05
        : 0.08;
      const strokeRgb = isLight ? '14, 14, 14' : '242, 240, 235';
      ctx.strokeStyle = `rgba(${strokeRgb}, ${baseLineAlpha})`;
      ctx.lineWidth = 1;

      const cols = Math.ceil(width / GRID);
      const rows = Math.ceil(height / GRID);

      for (let i = 0; i <= cols; i += 1) {
        const x = i * GRID;
        ctx.beginPath();
        for (let y = 0; y <= height; y += STEP) {
          const [wx, wy] = warpPoint(x, y, elapsedSec);
          if (y === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      }

      for (let j = 0; j <= rows; j += 1) {
        const y = j * GRID;
        ctx.beginPath();
        for (let x = 0; x <= width; x += STEP) {
          const [wx, wy] = warpPoint(x, y, elapsedSec);
          if (x === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [isLight, compact]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 w-full h-full"
    />
  );
};

export const CompassLoader: React.FC<CompassLoaderProps> = ({
  theme = 'dark',
  variant = 'fullscreen',
  statusText,
  className = '',
}) => {
  const isLight = theme === 'light';
  const [progress, setProgress] = useState<number>(0);
  const firedMilestonesRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    attachCompassAudioUnlockListeners();
    void unlockCompassAudio(false);
  }, []);

  useEffect(() => {
    if (variant !== 'fullscreen') return;

    firedMilestonesRef.current = new Set();
    setProgress(0);
    const DURATION_MS = 1350;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - startTime) / DURATION_MS));
      const eased = 1 - Math.pow(1 - t, 2.2);
      const pct = Math.max(0, Math.min(100, Math.round(eased * 100)));
      setProgress(pct);

      for (const milestone of CLICK_MILESTONES) {
        if (pct >= milestone && !firedMilestonesRef.current.has(milestone)) {
          firedMilestonesRef.current.add(milestone);
          playCompassTick();
          break;
        }
      }

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [variant]);

  const borderSubtle = isLight ? 'rgba(14, 14, 14, 0.14)' : 'rgba(242, 240, 235, 0.14)';
  const bezelPrimary = isLight ? '#111111' : '#F2F0EB';
  const bezelMuted = isLight ? 'rgba(17, 17, 17, 0.18)' : 'rgba(242, 240, 235, 0.18)';

  const progressRadius = 114;
  const circumference = 2 * Math.PI * progressRadius;
  const strokeDashoffset = circumference * (1 - progress / 100);

  const renderEmblemWithRings = (isCompact: boolean) => (
    <div
      className={`relative flex items-center justify-center ${
        isCompact ? 'w-36 h-36 sm:w-40 sm:h-40' : 'w-52 h-52 sm:w-64 sm:h-64'
      }`}
    >
      {/* 1. Outer Counter-Rotating Degree-Tick Compass Ring */}
      <motion.svg
        viewBox="0 0 280 280"
        className="pointer-events-none absolute inset-0 w-full h-full"
        animate={{ rotate: -360 }}
        transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
        style={{ willChange: 'transform' }}
      >
        <circle
          cx="140"
          cy="140"
          r="130"
          fill="none"
          stroke={bezelMuted}
          strokeWidth="1.25"
        />
        <circle
          cx="140"
          cy="140"
          r="130"
          fill="none"
          stroke={COLORS.ochre}
          strokeWidth="2.5"
          strokeDasharray="68 748"
          strokeLinecap="round"
        />
        {Array.from({ length: 36 }).map((_, i) => {
          const angle = i * 10;
          const isCardinal = i % 9 === 0;
          return (
            <line
              key={i}
              x1="140"
              y1={isCardinal ? '2' : '6'}
              x2="140"
              y2={isCardinal ? '14' : '11'}
              stroke={i === 0 ? COLORS.terracotta : bezelPrimary}
              strokeWidth={isCardinal ? '2.4' : '1'}
              strokeOpacity={isCardinal ? 0.92 : 0.36}
              transform={`rotate(${angle} 140 140)`}
            />
          );
        })}
      </motion.svg>

      {/* 2. Main Circular 0% -> 100% Progress Ring */}
      <svg
        viewBox="0 0 280 280"
        className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
      >
        <circle
          cx="140"
          cy="140"
          r={progressRadius}
          fill="none"
          stroke={bezelMuted}
          strokeWidth="2.5"
        />
        {isCompact ? (
          <motion.circle
            cx="140"
            cy="140"
            r={progressRadius}
            fill="none"
            stroke={bezelPrimary}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.65} ${circumference * 0.35}`}
            animate={{ rotate: 360 }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
            style={{ transformOrigin: '140px 140px' }}
          />
        ) : (
          <circle
            cx="140"
            cy="140"
            r={progressRadius}
            fill="none"
            stroke={bezelPrimary}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{ transition: 'stroke-dashoffset 60ms linear' }}
          />
        )}
      </svg>

      {/* 3. Inner Rotating Dashed Telemetry Ring */}
      <motion.svg
        viewBox="0 0 280 280"
        className="pointer-events-none absolute inset-0 w-full h-full"
        animate={{ rotate: 360 }}
        transition={{ duration: 11, repeat: Infinity, ease: 'linear' }}
        style={{ willChange: 'transform' }}
      >
        <circle
          cx="140"
          cy="140"
          r="98"
          fill="none"
          stroke={COLORS.cobalt}
          strokeWidth="2"
          strokeOpacity="0.72"
          strokeDasharray="4 8"
        />
      </motion.svg>

      {/* Fixed Cardinal N / E / S / W Markers */}
      <div className="pointer-events-none absolute inset-0 font-mono text-[10px] font-bold tracking-widest">
        <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[#C44D34]">N</span>
        <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 opacity-60">S</span>
        <span className="absolute top-1/2 -right-4 -translate-y-1/2 opacity-60">E</span>
        <span className="absolute top-1/2 -left-4 -translate-y-1/2 opacity-60">W</span>
      </div>

      {/* Original Crisp 2D PrayanaLogo rocking gently like a compass needle */}
      <motion.div
        animate={{ rotate: [-14, 12, -8, 5, 0] }}
        transition={{
          duration: 1.35,
          times: [0, 0.24, 0.5, 0.78, 1],
          ease: [0.22, 1, 0.36, 1],
          ...(isCompact ? { repeat: Infinity, repeatDelay: 0.45 } : {}),
        }}
        style={{ willChange: 'transform' }}
        className="relative z-10 flex items-center justify-center"
      >
        <PrayanaLogo
          className={isCompact ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-24 h-24 sm:w-28 sm:h-28'}
          showRing
        />
      </motion.div>
    </div>
  );

  // Compact translucent 'overlay' and 'inline' variants for in-app loading states
  if (variant !== 'fullscreen') {
    const isOverlay = variant === 'overlay';
    return (
      <div
        className={`${
          isOverlay
            ? 'absolute inset-0 z-30 backdrop-blur-md'
            : 'relative w-full min-h-[200px] border border-[var(--hairline)] backdrop-blur-md'
        } flex flex-col items-center justify-center p-6 overflow-hidden select-none transition-colors duration-200 ${
          isLight
            ? 'bg-[#F4F3EF]/84 text-[#111111]'
            : 'bg-[#0E0E0E]/78 text-[#F2F0EB]'
        } ${className}`}
      >
        <BendingGridCanvas isLight={isLight} compact />

        <div className="relative z-10 flex flex-col items-center space-y-4">
          {renderEmblemWithRings(true)}

          <div className="text-center space-y-0.5">
            <div className="font-serif text-lg tracking-tight">Prayana</div>
            <div className="font-mono text-[11px] sm:text-xs tracking-wide opacity-80">
              {statusText || 'Loading your trips & maps...'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative h-screen w-screen flex flex-col items-center justify-between p-6 sm:p-8 overflow-hidden select-none transition-colors duration-200 ${
        isLight ? 'bg-[#F4F3EF] text-[#111111]' : 'bg-[#0E0E0E] text-[#F2F0EB]'
      } ${className}`}
    >
      <BendingGridCanvas isLight={isLight} />

      {/* Top Clean Header Bar */}
      <div
        className="relative z-20 w-full flex items-center justify-between text-xs tracking-wide border-b pb-3"
        style={{ borderColor: borderSubtle }}
      >
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-semantic-nominal animate-pulse" />
          <span className="font-serif text-base tracking-tight">Prayana</span>
        </div>

        <span className="font-mono text-[11px] opacity-75">Preparing your workspace</span>
      </div>

      {/* Center Crisp 2D PrayanaLogo + Motion Borders + 0% -> 100% Readout */}
      <div className="relative z-20 flex flex-col items-center justify-center my-auto space-y-6">
        {renderEmblemWithRings(false)}

        <div className="text-center space-y-1.5">
          <div className="font-mono text-3xl sm:text-4xl font-semibold tracking-[0.16em] tabular-nums">
            {progress}%
          </div>
          <div className="font-sans text-sm tracking-wide opacity-80">
            {statusText || 'Loading your trips & maps...'}
          </div>
        </div>
      </div>

      {/* Bottom Friendly Line */}
      <div
        className="relative z-20 w-full flex items-center justify-between text-xs opacity-70 border-t pt-2.5"
        style={{ borderColor: borderSubtle }}
      >
        <span>Prayana Travel Companion</span>
        <span>Syncing saved trips</span>
      </div>
    </div>
  );
};
