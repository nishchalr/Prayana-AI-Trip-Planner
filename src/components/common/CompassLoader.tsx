import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import * as THREE from 'three';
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

/**
 * Interactive canvas grid that smoothly bends radially outward around the center emblem.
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

/**
 * Lightweight Three.js 3D revolving wireframe + shaded globe centered inside the emblem.
 */
const RevolvingGlobe3D: React.FC<{ isLight: boolean; className?: string }> = ({
  isLight,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parent = canvas.parentElement;
    const size = Math.max(120, parent ? Math.min(parent.clientWidth, parent.clientHeight) : 160);
    renderer.setPixelRatio(dpr);
    renderer.setSize(size, size, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(0, 0.35, 3.6);
    camera.lookAt(0, 0, 0);

    const group = new THREE.Group();
    group.rotation.z = THREE.MathUtils.degToRad(23.4);
    scene.add(group);

    // Core shaded metallic sphere
    const coreGeo = new THREE.SphereGeometry(0.96, 32, 24);
    const coreMat = new THREE.MeshStandardMaterial({
      color: isLight ? '#E6E3DA' : '#191B20',
      roughness: 0.38,
      metalness: 0.72,
      transparent: true,
      opacity: isLight ? 0.85 : 0.88,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    // Revolving meridian & latitude wireframe cage
    const wireGeo = new THREE.SphereGeometry(1.0, 18, 12);
    const wireMat = new THREE.MeshBasicMaterial({
      color: isLight ? '#181818' : '#EAE7E0',
      wireframe: true,
      transparent: true,
      opacity: isLight ? 0.32 : 0.36,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    group.add(wireMesh);

    // Equatorial emerald orbit ring
    const eqGeo = new THREE.TorusGeometry(1.04, 0.014, 12, 72);
    const eqMat = new THREE.MeshBasicMaterial({
      color: '#10B981',
      transparent: true,
      opacity: isLight ? 0.65 : 0.75,
    });
    const eqRing = new THREE.Mesh(eqGeo, eqMat);
    eqRing.rotation.x = Math.PI / 2;
    group.add(eqRing);

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 2.2);
    keyLight.position.set(3, 3, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#8FB29A', 1.4);
    rimLight.position.set(-3, -2, 2);
    scene.add(rimLight);

    scene.add(new THREE.AmbientLight('#FFFFFF', 0.65));

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      group.rotation.y += dt * 0.75;
      renderer?.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      coreGeo.dispose();
      coreMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      eqGeo.dispose();
      eqMat.dispose();
      renderer?.dispose();
    };
  }, [isLight]);

  if (webglFailed) {
    return (
      <motion.svg
        viewBox="0 0 100 100"
        animate={{ rotate: 360 }}
        transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
        className={`w-full h-full ${className}`}
      >
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity="0.35"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="20"
          ry="42"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          opacity="0.35"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="42"
          ry="16"
          fill="none"
          stroke="#10B981"
          strokeWidth="1.2"
          opacity="0.55"
        />
      </motion.svg>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none w-full h-full ${className}`}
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

  // Animate crisp 0% -> 100% progress over ~1400ms on fullscreen startup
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

  const ringRadius = 104;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = circumference * (1 - progress / 100);

  // Compact translucent 'overlay' and 'inline' variants for all in-app loading states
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
            ? 'bg-[#F4F3EF]/82 text-[#111111]'
            : 'bg-[#0E0E0E]/74 text-[#F2F0EB]'
        } ${className}`}
      >
        <BendingGridCanvas isLight={isLight} compact />

        <div className="relative z-10 flex flex-col items-center space-y-3.5">
          <div className="relative w-32 h-32 flex items-center justify-center">
            {/* Full 360 Smooth Circular Sweep Progress Ring */}
            <svg viewBox="0 0 220 220" className="absolute inset-0 w-full h-full -rotate-90">
              <circle
                cx="110"
                cy="110"
                r={ringRadius}
                fill="none"
                stroke={bezelMuted}
                strokeWidth="3"
              />
              <motion.circle
                cx="110"
                cy="110"
                r={ringRadius}
                fill="none"
                stroke={bezelPrimary}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={`${circumference * 0.68} ${circumference * 0.32}`}
                animate={{ rotate: 360 }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }}
                style={{ transformOrigin: '110px 110px' }}
              />
            </svg>

            {/* 3D Revolving Globe centered inside the emblem */}
            <div className="relative w-24 h-24 rounded-full flex items-center justify-center overflow-hidden">
              <RevolvingGlobe3D isLight={isLight} className="absolute inset-0 opacity-90" />
              <div className="relative z-10 p-1 rounded-full bg-[var(--bg-canvas)]/65 backdrop-blur-xs">
                <PrayanaLogo className="w-11 h-11" showRing />
              </div>
            </div>
          </div>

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
      {/* Interactive Bending Coordinate Grid */}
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

      {/* Center Larger Emblem (w-36 h-36 sm:w-44 sm:h-44) + 3D Revolving Globe + Full 360 Circular SVG Ring */}
      <div className="relative z-20 flex flex-col items-center justify-center my-auto space-y-6">
        <div className="relative w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center">
          {/* Outer Rotating Smooth Compass Bezel */}
          <motion.svg
            viewBox="0 0 220 220"
            className="absolute inset-0 w-full h-full"
            animate={{ rotate: 360 }}
            transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
            style={{ willChange: 'transform' }}
          >
            <circle
              cx="110"
              cy="110"
              r="98"
              fill="none"
              stroke={bezelMuted}
              strokeWidth="1.25"
              strokeDasharray="6 10"
            />
            {Array.from({ length: 24 }).map((_, i) => {
              const angle = i * 15;
              const isCardinal = i % 6 === 0;
              return (
                <line
                  key={i}
                  x1="110"
                  y1={isCardinal ? '3' : '7'}
                  x2="110"
                  y2={isCardinal ? '14' : '12'}
                  stroke={i === 0 ? '#10B981' : bezelPrimary}
                  strokeWidth={isCardinal ? '2.2' : '1'}
                  strokeOpacity={isCardinal ? 0.9 : 0.35}
                  transform={`rotate(${angle} 110 110)`}
                />
              );
            })}
          </motion.svg>

          {/* Full 360° Circular SVG Progress Ring (0% -> 100%) */}
          <svg
            viewBox="0 0 220 220"
            className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          >
            <circle
              cx="110"
              cy="110"
              r={ringRadius}
              fill="none"
              stroke={bezelMuted}
              strokeWidth="3"
            />
            <circle
              cx="110"
              cy="110"
              r={ringRadius}
              fill="none"
              stroke={bezelPrimary}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 60ms linear' }}
            />
          </svg>

          {/* Center Emblem Container (w-36 h-36 sm:w-44 sm:h-44) with Three.js 3D Revolving Globe */}
          <div className="relative z-10 w-36 h-36 sm:w-44 sm:h-44 rounded-full flex items-center justify-center overflow-hidden shadow-[0_0_40px_rgba(16,185,129,0.12)]">
            <RevolvingGlobe3D isLight={isLight} className="absolute inset-0" />
            <motion.div
              animate={{ rotate: [-10, 8, -5, 2, 0] }}
              transition={{
                duration: 1.35,
                times: [0, 0.25, 0.5, 0.78, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ willChange: 'transform' }}
              className="relative z-10 p-1.5 rounded-full bg-[var(--bg-canvas)]/65 backdrop-blur-xs"
            >
              <PrayanaLogo className="w-16 h-16 sm:w-20 sm:h-20" showRing />
            </motion.div>
          </div>

          {/* Subtle Cardinal N / E / S / W Markers */}
          <div className="pointer-events-none absolute inset-0 font-mono text-[10px] font-bold tracking-widest">
            <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-semantic-nominal">N</span>
            <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 opacity-55">S</span>
            <span className="absolute top-1/2 -right-4 -translate-y-1/2 opacity-55">E</span>
            <span className="absolute top-1/2 -left-4 -translate-y-1/2 opacity-55">W</span>
          </div>
        </div>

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
