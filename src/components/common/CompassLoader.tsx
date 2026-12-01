import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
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

const COLORS = {
  terracotta: '#C44D34',
  cobalt: '#42528C',
  ochre: '#DDA838',
  lead: '#121214',
  chrome: '#C8CDD6',
};

/**
 * Sutherland-Hodgman polygon clipper for convex disk polygon vs axis-aligned rectangle.
 */
function clipPolygonToRect(
  poly: Array<[number, number]>,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number
): Array<[number, number]> {
  const clipHalfPlane = (
    pts: Array<[number, number]>,
    inside: (p: [number, number]) => boolean,
    intersect: (a: [number, number], b: [number, number]) => [number, number]
  ): Array<[number, number]> => {
    if (pts.length === 0) return [];
    const out: Array<[number, number]> = [];
    for (let i = 0; i < pts.length; i += 1) {
      const curr = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const currIn = inside(curr);
      const prevIn = inside(prev);
      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
    }
    return out;
  };

  let res = poly;
  res = clipHalfPlane(
    res,
    p => p[0] >= xMin,
    (a, b) => {
      const t = (xMin - a[0]) / (b[0] - a[0] || 1e-6);
      return [xMin, a[1] + t * (b[1] - a[1])];
    }
  );
  res = clipHalfPlane(
    res,
    p => p[0] <= xMax,
    (a, b) => {
      const t = (xMax - a[0]) / (b[0] - a[0] || 1e-6);
      return [xMax, a[1] + t * (b[1] - a[1])];
    }
  );
  res = clipHalfPlane(
    res,
    p => p[1] >= yMin,
    (a, b) => {
      const t = (yMin - a[1]) / (b[1] - a[1] || 1e-6);
      return [a[0] + t * (b[0] - a[0]), yMin];
    }
  );
  res = clipHalfPlane(
    res,
    p => p[1] <= yMax,
    (a, b) => {
      const t = (yMax - a[1]) / (b[1] - a[1] || 1e-6);
      return [a[0] + t * (b[0] - a[0]), yMax];
    }
  );
  return res;
}

function createDiskOuterShape(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  rOuter = 0.895
): THREE.Shape | null {
  const N = 72;
  const circlePts: Array<[number, number]> = [];
  for (let i = 0; i < N; i += 1) {
    const a = (i / N) * Math.PI * 2;
    circlePts.push([Math.cos(a) * rOuter, Math.sin(a) * rOuter]);
  }
  const clipped = clipPolygonToRect(circlePts, xMin, xMax, yMin, yMax);
  if (clipped.length < 3) return null;

  const shape = new THREE.Shape();
  shape.moveTo(clipped[0][0], clipped[0][1]);
  for (let i = 1; i < clipped.length; i += 1) {
    shape.lineTo(clipped[i][0], clipped[i][1]);
  }
  shape.closePath();
  return shape;
}

/**
 * Inner quadrant stained-glass panel bounded by |x|<=0.48, |y|<=0.48 and circular cutout r>=0.43.
 */
function createInnerQuadrantShape(sX: 1 | -1, sY: 1 | -1, rInner = 0.43, box = 0.48): THREE.Shape {
  const pts: Array<[number, number]> = [];
  const arcSteps = 20;
  for (let i = 0; i <= arcSteps; i += 1) {
    const theta = (i / arcSteps) * (Math.PI / 2);
    pts.push([sX * Math.cos(theta) * rInner, sY * Math.sin(theta) * rInner]);
  }
  pts.push([0, sY * box]);
  pts.push([sX * box, sY * box]);
  pts.push([sX * box, 0]);

  // Ensure counter-clockwise winding when mirrored
  let area = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    area += p1[0] * p2[1] - p2[0] * p1[1];
  }
  const ordered = area < 0 ? [...pts].reverse() : pts;

  const shape = new THREE.Shape();
  shape.moveTo(ordered[0][0], ordered[0][1]);
  for (let i = 1; i < ordered.length; i += 1) {
    shape.lineTo(ordered[i][0], ordered[i][1]);
  }
  shape.closePath();
  return shape;
}

/**
 * Procedural 512x256 canvas world map matching the Golden Ochre & Dark Charcoal globe aesthetic.
 */
function createGlobeCanvasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Golden Ochre ocean gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 256);
    bgGrad.addColorStop(0, '#E3B649');
    bgGrad.addColorStop(0.5, COLORS.ochre);
    bgGrad.addColorStop(1, '#C59028');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle cartographic graticule lines
    ctx.strokeStyle = 'rgba(18, 18, 20, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 512; x += 42.66) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 32; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    const drawPoly = (coords: Array<[number, number]>) => {
      ctx.beginPath();
      coords.forEach(([lon, lat], i) => {
        const px = ((lon + 180) / 360) * 512;
        const py = ((90 - lat) / 180) * 256;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
    };

    ctx.fillStyle = COLORS.lead;

    // North America + Greenland
    drawPoly([
      [-168, 66], [-145, 70], [-125, 71], [-95, 73], [-80, 64], [-66, 52],
      [-74, 42], [-81, 31], [-83, 25], [-90, 29], [-97, 26], [-94, 18],
      [-86, 13], [-79, 9], [-85, 11], [-95, 16], [-106, 22], [-115, 32],
      [-124, 41], [-131, 54], [-152, 60], [-166, 62],
    ]);
    drawPoly([
      [-55, 81], [-30, 82], [-18, 75], [-38, 61], [-51, 66],
    ]);

    // South America
    drawPoly([
      [-78, 10], [-65, 11], [-50, 1], [-35, -6], [-39, -18], [-48, -28],
      [-59, -40], [-66, -53], [-73, -52], [-75, -40], [-71, -24], [-80, -6],
      [-79, 4],
    ]);

    // Europe + UK + Scandinavia
    drawPoly([
      [-9, 37], [-9, 43], [-2, 44], [-5, 49], [2, 51], [8, 55], [6, 61],
      [17, 69], [31, 70], [42, 66], [40, 52], [35, 45], [27, 41], [23, 37],
      [16, 40], [12, 44], [6, 43], [1, 39], [-5, 36],
    ]);

    // Africa + Madagascar
    drawPoly([
      [-17, 15], [-13, 28], [-6, 35], [10, 37], [25, 32], [33, 31], [41, 16],
      [51, 12], [47, 2], [40, -10], [34, -24], [27, -33], [18, -34], [14, -22],
      [11, -6], [8, 4], [-5, 5], [-15, 11],
    ]);
    drawPoly([[45, -14], [50, -16], [47, -25], [44, -23]]);

    // Asia + India + SE Asia
    drawPoly([
      [34, 38], [41, 43], [52, 46], [58, 56], [66, 68], [95, 75], [135, 72],
      [172, 66], [164, 57], [145, 51], [138, 42], [129, 36], [122, 31],
      [116, 23], [108, 17], [104, 10], [101, 2], [98, 12], [92, 21], [86, 20],
      [80, 12], [77, 8], [73, 18], [67, 24], [57, 26], [49, 29], [43, 14], [36, 28],
    ]);
    // Maritime Asia + Japan
    drawPoly([[131, 32], [138, 36], [144, 44], [141, 40], [135, 34]]);
    drawPoly([[106, -6], [116, -8], [115, -3], [108, -2]]);
    drawPoly([[110, 1], [118, 4], [117, -3], [111, -2]]);

    // Australia + New Zealand
    drawPoly([
      [114, -22], [128, -14], [137, -12], [143, -11], [153, -26], [148, -38],
      [137, -35], [123, -34], [115, -34], [113, -27],
    ]);
    drawPoly([[172, -36], [177, -39], [169, -46], [167, -42]]);

    // Subtle Antarctica arc
    ctx.fillRect(0, 242, 512, 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Interactive canvas grid behind the loader.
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
 * Full 3D Steel-Chrome Prayana Medallion matching edited-image.jpg with:
 * - Outer double steel-chrome rings + dark lead separator
 * - Extruded stained-glass outer mosaic (r = 0.43..0.89, clean transparent cutout r < 0.42)
 * - 4 beveled 3D compass star needles + 8 curved sun-flame rays
 * - Revolving 3D inner globe (r = 0.34) textured with golden ochre & dark continents
 */
const PrayanaMedallion3DScene: React.FC = () => {
  const medallionRef = useRef<THREE.Group | null>(null);
  const globeRef = useRef<THREE.Mesh | null>(null);

  const chromeMatProps = {
    color: COLORS.chrome,
    metalness: 0.92,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.8,
  };

  const leadMatProps = {
    color: COLORS.lead,
    metalness: 0.45,
    roughness: 0.32,
    clearcoat: 0.6,
    envMapIntensity: 1.2,
  };

  const glassMatBase = {
    metalness: 0.35,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.4,
  };

  const geometries = useMemo(() => {
    const mosaicDefs: Array<{
      key: string;
      color: string;
      shape: THREE.Shape | null;
    }> = [
      // Top outer cap
      { key: 'top-left-cap', color: COLORS.terracotta, shape: createDiskOuterShape(-0.47, -0.01, 0.49, 0.90) },
      { key: 'top-right-cap', color: COLORS.cobalt, shape: createDiskOuterShape(0.01, 0.47, 0.49, 0.90) },
      // Bottom outer cap
      { key: 'bot-left-cap', color: COLORS.cobalt, shape: createDiskOuterShape(-0.47, -0.01, -0.90, -0.49) },
      { key: 'bot-right-cap', color: COLORS.terracotta, shape: createDiskOuterShape(0.01, 0.47, -0.90, -0.49) },
      // Left outer edge
      { key: 'left-upper', color: COLORS.terracotta, shape: createDiskOuterShape(-0.90, -0.49, 0.01, 0.47) },
      { key: 'left-lower', color: COLORS.ochre, shape: createDiskOuterShape(-0.90, -0.49, -0.47, -0.01) },
      // Right outer edge
      { key: 'right-upper', color: COLORS.ochre, shape: createDiskOuterShape(0.49, 0.90, 0.01, 0.47) },
      { key: 'right-lower', color: COLORS.cobalt, shape: createDiskOuterShape(0.49, 0.90, -0.47, -0.01) },
      // 4 subtle outer corners outside +-0.48 square
      { key: 'corner-tl', color: COLORS.ochre, shape: createDiskOuterShape(-0.90, -0.49, 0.49, 0.90) },
      { key: 'corner-tr', color: COLORS.terracotta, shape: createDiskOuterShape(0.49, 0.90, 0.49, 0.90) },
      { key: 'corner-bl', color: COLORS.ochre, shape: createDiskOuterShape(-0.90, -0.49, -0.90, -0.49) },
      { key: 'corner-br', color: COLORS.ochre, shape: createDiskOuterShape(0.49, 0.90, -0.90, -0.49) },
      // 4 inner quadrant panels (around r = 0.43 circular cutout)
      { key: 'in-tl', color: COLORS.ochre, shape: createInnerQuadrantShape(-1, 1) },
      { key: 'in-tr', color: COLORS.ochre, shape: createInnerQuadrantShape(1, 1) },
      { key: 'in-bl', color: COLORS.ochre, shape: createInnerQuadrantShape(-1, -1) },
      { key: 'in-br', color: COLORS.terracotta, shape: createInnerQuadrantShape(1, -1) },
    ];

    const panelExtrudeOpts: THREE.ExtrudeGeometryOptions = {
      steps: 1,
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 32,
    };

    const panels = mosaicDefs
      .filter((d): d is { key: string; color: string; shape: THREE.Shape } => Boolean(d.shape))
      .map(d => ({
        key: d.key,
        color: d.color,
        geo: new THREE.ExtrudeGeometry(d.shape, panelExtrudeOpts),
      }));

    // 4-point Compass Needle Geometry (half-width 0.11, r = 0.425 -> 0.905, left + right facets for sharp 3D bevel)
    const needleLeftShape = new THREE.Shape();
    needleLeftShape.moveTo(0, 0.425);
    needleLeftShape.lineTo(-0.11, 0.465);
    needleLeftShape.lineTo(0, 0.905);
    needleLeftShape.closePath();

    const needleRightShape = new THREE.Shape();
    needleRightShape.moveTo(0, 0.425);
    needleRightShape.lineTo(0, 0.905);
    needleRightShape.lineTo(0.11, 0.465);
    needleRightShape.closePath();

    const needleLeadShape = new THREE.Shape();
    needleLeadShape.moveTo(0, 0.42);
    needleLeadShape.lineTo(-0.125, 0.462);
    needleLeadShape.lineTo(0, 0.918);
    needleLeadShape.lineTo(0.125, 0.462);
    needleLeadShape.closePath();

    const needleLeftGeo = new THREE.ExtrudeGeometry(needleLeftShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    const needleRightGeo = new THREE.ExtrudeGeometry(needleRightShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    const needleLeadGeo = new THREE.ExtrudeGeometry(needleLeadShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });

    // Curved sun-flame ray shape (extending radially from 0.425 -> 0.635 along +Y, then rotated per ray)
    const flameShape = new THREE.Shape();
    flameShape.moveTo(-0.055, 0.425);
    flameShape.bezierCurveTo(-0.075, 0.49, -0.005, 0.56, 0.02, 0.635);
    flameShape.bezierCurveTo(0.05, 0.56, 0.065, 0.49, 0.055, 0.425);
    flameShape.closePath();

    const flameBorderShape = new THREE.Shape();
    flameBorderShape.moveTo(-0.07, 0.42);
    flameBorderShape.bezierCurveTo(-0.092, 0.49, -0.012, 0.568, 0.024, 0.65);
    flameBorderShape.bezierCurveTo(0.064, 0.568, 0.082, 0.49, 0.07, 0.42);
    flameBorderShape.closePath();

    const flameGeo = new THREE.ExtrudeGeometry(flameShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 16,
    });
    const flameBorderGeo = new THREE.ExtrudeGeometry(flameBorderShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 16,
    });

    const globeTex = createGlobeCanvasTexture();

    return {
      panels,
      needleLeftGeo,
      needleRightGeo,
      needleLeadGeo,
      flameGeo,
      flameBorderGeo,
      globeTex,
    };
  }, []);

  useEffect(() => {
    return () => {
      geometries.panels.forEach(p => p.geo.dispose());
      geometries.needleLeftGeo.dispose();
      geometries.needleRightGeo.dispose();
      geometries.needleLeadGeo.dispose();
      geometries.flameGeo.dispose();
      geometries.flameBorderGeo.dispose();
      geometries.globeTex.dispose();
    };
  }, [geometries]);

  // Continuous inner globe revolution (Y) + gentle damped compass rock (+-10 deg) on outer medallion
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (globeRef.current) {
      globeRef.current.rotation.y += dt * 1.25;
    }
    if (medallionRef.current) {
      const t = state.clock.elapsedTime;
      const targetRotY = Math.sin(t * 1.35) * 0.17; // +-10 deg
      const targetRotZ = Math.cos(t * 0.95) * 0.09; // subtle compass tilt
      const targetRotX = Math.sin(t * 0.8) * 0.06;
      medallionRef.current.rotation.y = THREE.MathUtils.damp(
        medallionRef.current.rotation.y,
        targetRotY,
        4.5,
        dt
      );
      medallionRef.current.rotation.z = THREE.MathUtils.damp(
        medallionRef.current.rotation.z,
        targetRotZ,
        4.5,
        dt
      );
      medallionRef.current.rotation.x = THREE.MathUtils.damp(
        medallionRef.current.rotation.x,
        targetRotX,
        4.5,
        dt
      );
    }
  });

  const compassAngles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  const flameAngles = Array.from({ length: 8 }, (_, i) => ((22.5 + i * 45) * Math.PI) / 180);

  return (
    <>
      <Environment resolution={64} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.4}
          position={[3, 4, 5]}
          scale={[6, 6, 1]}
          color="#FFFFFF"
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          position={[-4, -2, 3]}
          scale={[5, 4, 1]}
          color="#FDE68A"
        />
        <Lightformer
          form="ring"
          intensity={1.3}
          position={[0, 3, -4]}
          scale={[6, 6, 1]}
          color="#E2E8F0"
        />
      </Environment>

      {/* Lightweight 3-point studio rig */}
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 4, 5]} intensity={1.7} color="#FFFFFF" />
      <directionalLight position={[-4, 2, 3]} intensity={0.9} color="#FDF6E9" />
      <directionalLight position={[0, -3, 2]} intensity={0.65} color="#CBD5E1" />

      <group ref={medallionRef} scale={0.98}>
        {/* Outer Double Steel-Chrome Bezel + Dark Lead Separator Ring */}
        <mesh position={[0, 0, 0.008]}>
          <torusGeometry args={[1.0, 0.032, 24, 96]} />
          <meshPhysicalMaterial {...chromeMatProps} />
        </mesh>
        <mesh position={[0, 0, 0.006]}>
          <torusGeometry args={[0.955, 0.02, 18, 96]} />
          <meshPhysicalMaterial {...leadMatProps} />
        </mesh>
        <mesh position={[0, 0, 0.008]}>
          <torusGeometry args={[0.91, 0.022, 24, 96]} />
          <meshPhysicalMaterial {...chromeMatProps} />
        </mesh>

        {/* Inner Cutout Dark Lead Ring (r = 0.425, leaves transparent air gap around r = 0.34 globe) */}
        <mesh position={[0, 0, 0.012]}>
          <torusGeometry args={[0.426, 0.018, 16, 72]} />
          <meshPhysicalMaterial {...leadMatProps} />
        </mesh>

        {/* Extruded Stained-Glass Outer Mosaic (r = 0.43..0.895) */}
        <group position={[0, 0, -0.014]}>
          {geometries.panels.map(panel => (
            <mesh key={panel.key} geometry={panel.geo}>
              <meshPhysicalMaterial color={panel.color} {...glassMatBase} />
            </mesh>
          ))}
        </group>

        {/* Lead Partition Square Grid (+/- 0.48) & Cardinal Ribs */}
        <group position={[0, 0, 0.004]}>
          <mesh position={[0, 0.48, 0]}>
            <boxGeometry args={[1.5, 0.022, 0.048]} />
            <meshPhysicalMaterial {...leadMatProps} />
          </mesh>
          <mesh position={[0, -0.48, 0]}>
            <boxGeometry args={[1.5, 0.022, 0.048]} />
            <meshPhysicalMaterial {...leadMatProps} />
          </mesh>
          <mesh position={[-0.48, 0, 0]}>
            <boxGeometry args={[0.022, 1.5, 0.048]} />
            <meshPhysicalMaterial {...leadMatProps} />
          </mesh>
          <mesh position={[0.48, 0, 0]}>
            <boxGeometry args={[0.022, 1.5, 0.048]} />
            <meshPhysicalMaterial {...leadMatProps} />
          </mesh>
          {/* Steel-chrome corner pins on grid intersections */}
          {[
            [-0.48, 0.48],
            [0.48, 0.48],
            [-0.48, -0.48],
            [0.48, -0.48],
          ].map(([px, py], i) => (
            <mesh key={`pin-${i}`} position={[px, py, 0.022]}>
              <sphereGeometry args={[0.022, 12, 12]} />
              <meshPhysicalMaterial {...chromeMatProps} />
            </mesh>
          ))}
        </group>

        {/* 8 Extruded Curved Sun-Flame Rays (22.5 deg intervals) */}
        {flameAngles.map((ang, i) => (
          <group key={`flame-${i}`} rotation={[0, 0, ang]}>
            <mesh geometry={geometries.flameBorderGeo} position={[0, 0, -0.006]}>
              <meshPhysicalMaterial {...leadMatProps} />
            </mesh>
            <mesh geometry={geometries.flameGeo} position={[0, 0, 0.006]}>
              <meshPhysicalMaterial
                color={i % 2 === 0 ? COLORS.terracotta : COLORS.ochre}
                {...glassMatBase}
              />
            </mesh>
          </group>
        ))}

        {/* 4 Beveled 3D Compass Needles (0, 90, 180, 270 deg) */}
        {compassAngles.map((ang, i) => (
          <group key={`needle-${i}`} rotation={[0, 0, ang]}>
            <mesh geometry={geometries.needleLeadGeo} position={[0, 0, 0.002]}>
              <meshPhysicalMaterial {...leadMatProps} />
            </mesh>
            <mesh geometry={geometries.needleLeftGeo} position={[0, 0, 0.012]}>
              <meshPhysicalMaterial color={COLORS.ochre} {...glassMatBase} />
            </mesh>
            <mesh geometry={geometries.needleRightGeo} position={[0, 0, 0.012]}>
              <meshPhysicalMaterial {...chromeMatProps} color="#E6C260" metalness={0.82} roughness={0.16} />
            </mesh>
          </group>
        ))}

        {/* Revolving 3D Center Globe (r = 0.34, clear transparent gap 0.34 -> 0.42) */}
        <mesh
          ref={globeRef}
          position={[0, 0, 0]}
          rotation={[0.18, -1.35, 0.08]}
        >
          <sphereGeometry args={[0.34, 36, 36]} />
          <meshPhysicalMaterial
            map={geometries.globeTex}
            clearcoat={1.0}
            clearcoatRoughness={0.08}
            metalness={0.28}
            roughness={0.16}
            envMapIntensity={1.4}
          />
        </mesh>
      </group>
    </>
  );
};

class MedallionErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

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

  const renderMedallionWithRings = (isCompact: boolean) => (
    <div
      className={`relative flex items-center justify-center ${
        isCompact ? 'w-40 h-40 sm:w-44 sm:h-44' : 'w-60 h-60 sm:w-72 sm:h-72'
      }`}
    >
      {/* 1. Outer Counter-Rotating Degree-Tick Compass Ring (36 ticks + sweeping highlight arc) */}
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
        {/* Sweeping degree-ring highlight arc */}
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

      {/* 3. Inner Rotating Dashed Telemetry Ring (strokeDasharray="4 8", 360° clockwise) */}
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
          r="102"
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

      {/* Centered 3D Steel-Chrome Prayana Medallion & Revolving Inner Globe */}
      <div
        className={`relative z-10 flex items-center justify-center ${
          isCompact ? 'w-32 h-32 sm:w-36 sm:h-36' : 'w-44 h-44 sm:w-52 sm:h-52'
        }`}
      >
        <MedallionErrorBoundary
          fallback={<PrayanaLogo className="w-28 h-28 sm:w-36 sm:h-36" showRing />}
        >
          <Canvas
            dpr={[1, 1.5]}
            camera={{ position: [0, 0, 3.25], fov: 40 }}
            gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
            className="w-full h-full"
          >
            <PrayanaMedallion3DScene />
          </Canvas>
        </MedallionErrorBoundary>
      </div>
    </div>
  );

  // Compact translucent 'overlay' and 'inline' variants for all in-app loading states
  if (variant !== 'fullscreen') {
    const isOverlay = variant === 'overlay';
    return (
      <div
        className={`${
          isOverlay
            ? 'absolute inset-0 z-30 backdrop-blur-md'
            : 'relative w-full min-h-[220px] border border-[var(--hairline)] backdrop-blur-md'
        } flex flex-col items-center justify-center p-6 overflow-hidden select-none transition-colors duration-200 ${
          isLight
            ? 'bg-[#F4F3EF]/84 text-[#111111]'
            : 'bg-[#0E0E0E]/78 text-[#F2F0EB]'
        } ${className}`}
      >
        <BendingGridCanvas isLight={isLight} compact />

        <div className="relative z-10 flex flex-col items-center space-y-4">
          {renderMedallionWithRings(true)}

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

      {/* Center 3D Steel-Chrome Medallion + Motion Borders + 0% -> 100% Readout */}
      <div className="relative z-20 flex flex-col items-center justify-center my-auto space-y-6">
        {renderMedallionWithRings(false)}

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
