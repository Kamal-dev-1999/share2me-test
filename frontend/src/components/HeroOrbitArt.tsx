"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from "react";
import Image from "next/image";
import {
  AlignLeft,
  Check,
  FileSpreadsheet,
  FileText,
  FileType2,
  Film,
  ImageIcon,
  LockKeyhole,
  PenTool,
  RotateCcw,
} from "lucide-react";
import styles from "@/app/landing.module.css";

interface OrbitFileItem {
  label: string;
  icon: typeof FileText;
  color: string;
  xPct: number;
  yPct: number;
  tiltDeg: number;
}

const ORBIT_FILES: OrbitFileItem[] = [
  { label: "PDF", icon: FileText, color: "#ef555e", xPct: 16, yPct: 28, tiltDeg: -12 },
  { label: "DOCX", icon: FileType2, color: "#4385ef", xPct: 43, yPct: 9, tiltDeg: 8 },
  { label: "TXT", icon: AlignLeft, color: "#73808f", xPct: 76, yPct: 17, tiltDeg: 12 },
  { label: "XLSX", icon: FileSpreadsheet, color: "#24b880", xPct: 91, yPct: 46, tiltDeg: 10 },
  { label: "JPG", icon: ImageIcon, color: "#efa629", xPct: 78, yPct: 77, tiltDeg: -9 },
  { label: "PNG", icon: ImageIcon, color: "#9560e8", xPct: 48, yPct: 88, tiltDeg: 8 },
  { label: "GIF", icon: Film, color: "#e25caa", xPct: 17, yPct: 72, tiltDeg: -10 },
  { label: "SVG", icon: PenTool, color: "#7164de", xPct: 6, yPct: 49, tiltDeg: -8 },
];

type BodyMode = "orbit" | "falling" | "returning";

interface TileBody {
  mode: BodyMode;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseAngle: number;
  angle: number;
  omega: number;
  w: number;
  h: number;
  cornerRadius: number;
  invMass: number;
  invI: number;
  sleeping: boolean;
  sleepTimer: number;
  supported: boolean;
  zOrder: number;
}

interface BoxMetrics {
  cx: number;
  cy: number;
  angle: number;
  hw: number;
  hh: number;
  invMass: number;
  invI: number;
}

interface CollisionContact {
  nx: number;
  ny: number;
  overlap: number;
  cpx: number;
  cpy: number;
}

interface ArenaBounds {
  artW: number;
  artH: number;
  floorY: number;
  minX: number;
  maxX: number;
  logo: BoxMetrics;
}

const GRAVITY = 2400; // px/s^2
const AIR_LINEAR_DRAG = 0.35;
const AIR_ANGULAR_DRAG = 0.85;
const FLOOR_RESTITUTION = 0.44;
const FLOOR_FRICTION = 0.56;
const PAIR_RESTITUTION = 0.36;
const PAIR_FRICTION = 0.48;
const LOGO_RESTITUTION = 0.54;
const LOGO_FRICTION = 0.28;
const RESTITUTION_THRESHOLD = 85; // px/s below which micro-bounces clamp to 0
const MIN_TILT_DEG_FACTOR = Math.PI / 180;

function createInitialBodies(): TileBody[] {
  return ORBIT_FILES.map((file, idx) => {
    const baseAngle = file.tiltDeg * MIN_TILT_DEG_FACTOR;
    const w = 69;
    const h = 76;
    return {
      mode: "orbit",
      homeX: 0,
      homeY: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      baseAngle,
      angle: baseAngle,
      omega: 0,
      w,
      h,
      cornerRadius: 18,
      invMass: 1,
      invI: 12 / (w * w + h * h),
      sleeping: true,
      sleepTimer: 0,
      supported: false,
      zOrder: 3 + idx * 0.01,
    };
  });
}

function getBoxCorners(cx: number, cy: number, angle: number, hw: number, hh: number) {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const vx = -uy;
  const vy = ux;
  return [
    { x: cx - hw * ux - hh * vx, y: cy - hw * uy - hh * vy },
    { x: cx + hw * ux - hh * vx, y: cy + hw * uy - hh * vy },
    { x: cx + hw * ux + hh * vx, y: cy + hw * uy + hh * vy },
    { x: cx - hw * ux + hh * vx, y: cy - hw * uy + hh * vy },
  ];
}

function getInnerCornerCenters(body: TileBody) {
  const ax = Math.max(4, body.w * 0.5 - body.cornerRadius);
  const ay = Math.max(4, body.h * 0.5 - body.cornerRadius);
  return getBoxCorners(body.x, body.y, body.angle, ax, ay);
}

/**
 * Computes Separating Axis Theorem overlap and edge-clip contact point
 * between two oriented rectangles.
 */
function collideOrientedBoxes(a: BoxMetrics, b: BoxMetrics): CollisionContact | null {
  const uAx = Math.cos(a.angle);
  const uAy = Math.sin(a.angle);
  const vAx = -uAy;
  const vAy = uAx;

  const uBx = Math.cos(b.angle);
  const uBy = Math.sin(b.angle);
  const vBx = -uBy;
  const vBy = uBx;

  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;

  const axes = [
    [uAx, uAy],
    [vAx, vAy],
    [uBx, uBy],
    [vBx, vBy],
  ];

  let minOverlap = Infinity;
  let nx = 0;
  let ny = 1;

  for (let i = 0; i < axes.length; i++) {
    const ax = axes[i][0];
    const ay = axes[i][1];

    const rA = a.hw * Math.abs(ax * uAx + ay * uAy) + a.hh * Math.abs(ax * vAx + ay * vAy);
    const rB = b.hw * Math.abs(ax * uBx + ay * uBy) + b.hh * Math.abs(ax * vBx + ay * vBy);
    const dist = Math.abs(dx * ax + dy * ay);
    const overlap = rA + rB - dist;
    if (overlap <= 0) return null;

    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = dx * ax + dy * ay < 0 ? -1 : 1;
      nx = ax * sign;
      ny = ay * sign;
    }
  }

  const cornersA = getBoxCorners(a.cx, a.cy, a.angle, a.hw, a.hh);
  const cornersB = getBoxCorners(b.cx, b.cy, b.angle, b.hw, b.hh);

  let maxProjA = -Infinity;
  for (let i = 0; i < 4; i++) {
    const p = cornersA[i].x * nx + cornersA[i].y * ny;
    if (p > maxProjA) maxProjA = p;
  }
  const supA = cornersA.filter((c) => c.x * nx + c.y * ny >= maxProjA - 2.5);

  let maxProjB = -Infinity;
  for (let i = 0; i < 4; i++) {
    const p = -(cornersB[i].x * nx + cornersB[i].y * ny);
    if (p > maxProjB) maxProjB = p;
  }
  const supB = cornersB.filter((c) => -(c.x * nx + c.y * ny) >= maxProjB - 2.5);

  let cpx = (a.cx + b.cx) * 0.5;
  let cpy = (a.cy + b.cy) * 0.5;

  if (supA.length === 1 && supB.length >= 2) {
    cpx = supA[0].x;
    cpy = supA[0].y;
  } else if (supB.length === 1 && supA.length >= 2) {
    cpx = supB[0].x;
    cpy = supB[0].y;
  } else if (supA.length >= 2 && supB.length >= 2) {
    const tx = -ny;
    const ty = nx;
    const tA0 = supA[0].x * tx + supA[0].y * ty;
    const tA1 = supA[1].x * tx + supA[1].y * ty;
    const tB0 = supB[0].x * tx + supB[0].y * ty;
    const tB1 = supB[1].x * tx + supB[1].y * ty;
    const minT = Math.max(Math.min(tA0, tA1), Math.min(tB0, tB1));
    const maxT = Math.min(Math.max(tA0, tA1), Math.max(tB0, tB1));
    const avgAx = (supA[0].x + supA[1].x) * 0.5;
    const avgAy = (supA[0].y + supA[1].y) * 0.5;
    const avgBx = (supB[0].x + supB[1].x) * 0.5;
    const avgBy = (supB[0].y + supB[1].y) * 0.5;
    const midX = (avgAx + avgBx) * 0.5;
    const midY = (avgAy + avgBy) * 0.5;
    const midT = midX * tx + midY * ty;
    const targetT = maxT >= minT ? (minT + maxT) * 0.5 : midT;
    cpx = midX + (targetT - midT) * tx;
    cpy = midY + (targetT - midT) * ty;
  } else if (supA.length > 0 && supB.length > 0) {
    cpx = (supA[0].x + supB[0].x) * 0.5;
    cpy = (supA[0].y + supB[0].y) * 0.5;
  }

  return { nx, ny, overlap: minOverlap, cpx, cpy };
}

function resolveBodyPairImpulse(
  a: TileBody,
  b: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    omega: number;
    invMass: number;
    invI: number;
    sleeping: boolean;
  },
  c: CollisionContact,
  restitution: number,
  friction: number,
) {
  const totalInvMass = a.invMass + b.invMass;
  if (totalInvMass === 0) return;

  // Separate overlapping bodies cleanly without bouncing
  const slop = 0.4;
  const corrMag = Math.max(0, c.overlap - slop) * 0.45 / totalInvMass;
  a.x -= c.nx * corrMag * a.invMass;
  a.y -= c.ny * corrMag * a.invMass;
  b.x += c.nx * corrMag * b.invMass;
  b.y += c.ny * corrMag * b.invMass;

  const rAx = c.cpx - a.x;
  const rAy = c.cpy - a.y;
  const rBx = c.cpx - b.x;
  const rBy = c.cpy - b.y;

  const vAx = a.vx - a.omega * rAy;
  const vAy = a.vy + a.omega * rAx;
  const vBx = b.vx - b.omega * rBy;
  const vBy = b.vy + b.omega * rBx;

  const rvx = vBx - vAx;
  const rvy = vBy - vAy;
  const velAlongNormal = rvx * c.nx + rvy * c.ny;
  if (velAlongNormal > 0) return;

  const rACrossN = rAx * c.ny - rAy * c.nx;
  const rBCrossN = rBx * c.ny - rBy * c.nx;
  const denomN =
    totalInvMass + rACrossN * rACrossN * a.invI + rBCrossN * rBCrossN * b.invI;

  const e = Math.abs(velAlongNormal) < RESTITUTION_THRESHOLD ? 0 : restitution;
  const jn = (-(1 + e) * velAlongNormal) / denomN;

  const impNx = jn * c.nx;
  const impNy = jn * c.ny;

  a.vx -= impNx * a.invMass;
  a.vy -= impNy * a.invMass;
  a.omega -= (rAx * impNy - rAy * impNx) * a.invI;

  b.vx += impNx * b.invMass;
  b.vy += impNy * b.invMass;
  b.omega += (rBx * impNy - rBy * impNx) * b.invI;

  // Coulomb tangential friction impulse
  const vAx2 = a.vx - a.omega * rAy;
  const vAy2 = a.vy + a.omega * rAx;
  const vBx2 = b.vx - b.omega * rBy;
  const vBy2 = b.vy + b.omega * rBx;
  const rvx2 = vBx2 - vAx2;
  const rvy2 = vBy2 - vAy2;

  const tx = -c.ny;
  const ty = c.nx;
  const vt = rvx2 * tx + rvy2 * ty;
  const rACrossT = rAx * ty - rAy * tx;
  const rBCrossT = rBx * ty - rBy * tx;
  const denomT =
    totalInvMass + rACrossT * rACrossT * a.invI + rBCrossT * rBCrossT * b.invI;

  let jt = -vt / denomT;
  const maxFriction = friction * jn;
  if (jt > maxFriction) jt = maxFriction;
  else if (jt < -maxFriction) jt = -maxFriction;

  const impTx = jt * tx;
  const impTy = jt * ty;

  a.vx -= impTx * a.invMass;
  a.vy -= impTy * a.invMass;
  a.omega -= (rAx * impTy - rAy * impTx) * a.invI;

  b.vx += impTx * b.invMass;
  b.vy += impTy * b.invMass;
  b.omega += (rBx * impTy - rBy * impTx) * b.invI;

  if (Math.abs(velAlongNormal) > 30) {
    a.sleeping = false;
    b.sleeping = false;
  }
}

interface HeroOrbitArtProps {
  heroRef: RefObject<HTMLElement | null>;
  copyRef: RefObject<HTMLDivElement | null>;
  offscreen: boolean;
}

export default function HeroOrbitArt({ heroRef, copyRef, offscreen }: HeroOrbitArtProps) {
  const artRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const posRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const bodiesRef = useRef<TileBody[]>(createInitialBodies());
  const boundsRef = useRef<ArenaBounds | null>(null);
  const pointerRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    vx: number;
    vy: number;
    lastTime: number;
    pressedIdx: number | null;
  }>({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    lastTime: 0,
    pressedIdx: null,
  });

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const zCounterRef = useRef<number>(10);
  const offscreenRef = useRef<boolean>(offscreen);
  const reducedMotionRef = useRef<boolean>(false);

  const [modes, setModes] = useState<BodyMode[]>(() => ORBIT_FILES.map(() => "orbit"));
  const [fallenCount, setFallenCount] = useState(0);

  const measureArena = useCallback(() => {
    const artEl = artRef.current;
    if (!artEl) return null;
    const artRect = artEl.getBoundingClientRect();
    if (artRect.width < 10 || artRect.height < 10) return null;

    const heroRect = heroRef.current?.getBoundingClientRect();
    const copyRect = copyRef.current?.getBoundingClientRect();
    const logoEl = logoRef.current;
    const logoRect = logoEl?.getBoundingClientRect();

    // Update each tile's home center and dimensions in .heroArt local coordinates
    const bodies = bodiesRef.current;
    for (let i = 0; i < bodies.length; i++) {
      const f = ORBIT_FILES[i];
      const nextHomeX = (f.xPct / 100) * artRect.width;
      const nextHomeY = (f.yPct / 100) * artRect.height;
      const tileEl = tileRefs.current[i];
      const w = tileEl?.offsetWidth || 69;
      const h = tileEl?.offsetHeight || 76;

      const b = bodies[i];
      b.w = w;
      b.h = h;
      b.cornerRadius = Math.round(w * 0.25);
      b.invI = 12 / (w * w + h * h);

      if (b.mode === "orbit" && b.homeX === 0 && b.homeY === 0) {
        b.x = nextHomeX;
        b.y = nextHomeY;
      } else if (b.mode === "orbit") {
        // Preserve active dodge offset when resizing
        b.x += nextHomeX - b.homeX;
        b.y += nextHomeY - b.homeY;
      }
      b.homeX = nextHomeX;
      b.homeY = nextHomeY;
    }

    const isStackedLayout = !heroRect || !copyRect || copyRect.bottom < artRect.top + 40;
    const rawFloorY = heroRect ? heroRect.bottom - artRect.top - 2 : artRect.height + 24;
    const minX = heroRect
      ? isStackedLayout
        ? heroRect.left - artRect.left
        : Math.max(heroRect.left - artRect.left, copyRect.right - artRect.left + 12)
      : 0;
    const maxX = heroRect ? heroRect.right - artRect.left : artRect.width;

    const logoW = logoRect?.width || (artRect.width < 390 ? 95 : 120);
    const logoH = logoRect?.height || logoW;
    const logoCx = logoRect ? logoRect.left + logoRect.width * 0.5 - artRect.left : artRect.width * 0.5;
    const logoCy = logoRect ? logoRect.top + logoRect.height * 0.5 - artRect.top : artRect.height * 0.48;

    const nextBounds: ArenaBounds = {
      artW: artRect.width,
      artH: artRect.height,
      floorY: rawFloorY,
      minX,
      maxX: Math.max(minX + 120, maxX),
      logo: {
        cx: logoCx,
        cy: logoCy,
        angle: -7 * MIN_TILT_DEG_FACTOR,
        hw: logoW * 0.45,
        hh: logoH * 0.45,
        invMass: 0,
        invI: 0,
      },
    };
    boundsRef.current = nextBounds;
    return nextBounds;
  }, [copyRef, heroRef]);

  const applyBodyDomTransform = useCallback((index: number, body: TileBody) => {
    const posEl = posRefs.current[index];
    if (!posEl) return;
    const dx = body.x - body.homeX;
    const dy = body.y - body.homeY;
    const deg = (body.angle / MIN_TILT_DEG_FACTOR).toFixed(2);
    posEl.style.transform = `translate3d(calc(-50% + ${dx.toFixed(2)}px), calc(-50% + ${dy.toFixed(2)}px), 0) rotate(${deg}deg)`;
    posEl.style.zIndex = String(Math.round(body.zOrder));
  }, []);

  const stepPhysics = useCallback(
    (now: number) => {
      if (offscreenRef.current || reducedMotionRef.current) {
        rafRef.current = null;
        return;
      }

      const bounds = boundsRef.current || measureArena();
      if (!bounds) {
        rafRef.current = null;
        return;
      }

      if (lastFrameRef.current === 0) lastFrameRef.current = now;
      const frameDt = Math.min(0.032, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const bodies = bodiesRef.current;
      const ptr = pointerRef.current;
      const ptrAge = now - ptr.lastTime;
      const ptrActive = ptr.active && ptrAge < 3000;
      const repelRadius = Math.min(172, Math.max(122, bounds.artW * 0.34));
      const maxDodge = Math.min(48, Math.max(30, bounds.artW * 0.095));

      // Decay pointer velocity gently when stationary
      if (ptrAge > 70) {
        ptr.vx *= 0.8;
        ptr.vy *= 0.8;
      }

      const substeps = 2;
      const dt = frameDt / substeps;
      let anyNeedsAnimation = false;
      let returningFinished = false;
      let dirtyMask = 0;

      for (let i = 0; i < bodies.length; i++) {
        bodies[i].supported = false;
      }

      for (let step = 0; step < substeps; step++) {
        // 1) Forces & integration per body
        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];

          if (b.mode === "orbit") {
            let fx = 0;
            let fy = 0;

            if (ptrActive && ptr.pressedIdx !== i) {
              let diffX = b.x - ptr.x;
              let diffY = b.y - ptr.y;
              let d = Math.hypot(diffX, diffY);
              if (d < 1) {
                // Fall back to radial outward from center logo to avoid 0/0 singularity
                const outX = b.homeX - bounds.logo.cx;
                const outY = b.homeY - bounds.logo.cy;
                const outLen = Math.hypot(outX, outY) || 1;
                diffX = outX / outLen;
                diffY = outY / outLen;
                d = 1;
              }
              if (d < repelRadius) {
                const nx = diffX / d;
                const ny = diffY / d;
                const t = 1 - d / repelRadius;
                const pushMag = 5400 * Math.pow(t, 1.25);
                fx += nx * pushMag + ptr.vx * 0.45 * t;
                fy += ny * pushMag + ptr.vy * 0.45 * t;
              }
            }

            // Spring tether back to orbit home + nonlinear boundary leash
            const offX = b.x - b.homeX;
            const offY = b.y - b.homeY;
            const offDist = Math.hypot(offX, offY);
            const springK = 54;
            fx -= springK * offX;
            fy -= springK * offY;

            if (offDist > maxDodge * 0.65 && offDist > 0.001) {
              const excess = offDist / maxDodge - 0.65;
              const leashMag = 2600 * excess * excess;
              fx -= (offX / offDist) * leashMag;
              fy -= (offY / offDist) * leashMag;
            }

            b.vx = (b.vx + fx * dt) * Math.exp(-11.5 * dt);
            b.vy = (b.vy + fy * dt) * Math.exp(-11.5 * dt);
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            // Clamp softly outside hard tether ceiling so dodge stays catchable
            const newOffX = b.x - b.homeX;
            const newOffY = b.y - b.homeY;
            const newDist = Math.hypot(newOffX, newOffY);
            const hardCap = maxDodge * 1.15;
            if (newDist > hardCap) {
              const s = hardCap / newDist;
              b.x = b.homeX + newOffX * s;
              b.y = b.homeY + newOffY * s;
            }

            // Lean smoothly with velocity and displacement
            const targetAngle =
              b.baseAngle +
              Math.max(-0.34, Math.min(0.34, (b.vx * 0.0014) + ((b.x - b.homeX) / maxDodge) * 0.22));
            const angErr = targetAngle - b.angle;
            b.omega = (b.omega + angErr * 95 * dt) * Math.exp(-14 * dt);
            b.angle += b.omega * dt;

            const linVel = Math.hypot(b.vx, b.vy);
            const angVel = Math.abs(b.omega);
            const returningHome =
              !ptrActive &&
              (newDist > 0.25 || Math.abs(b.angle - b.baseAngle) > 0.005);
            const moving = returningHome || linVel > 1.5 || angVel > 0.025;

            if (!moving && !ptrActive) {
              if (!b.sleeping) {
                b.x = b.homeX;
                b.y = b.homeY;
                b.vx = 0;
                b.vy = 0;
                b.angle = b.baseAngle;
                b.omega = 0;
                b.sleeping = true;
                dirtyMask |= 1 << i;
              }
            } else {
              b.sleeping = !moving;
              if (moving) {
                anyNeedsAnimation = true;
                dirtyMask |= 1 << i;
              }
            }
            continue;
          }

          if (b.mode === "returning") {
            const dx = b.homeX - b.x;
            const dy = b.homeY - b.y;
            let dAngle = b.baseAngle - b.angle;
            while (dAngle > Math.PI) dAngle -= Math.PI * 2;
            while (dAngle < -Math.PI) dAngle += Math.PI * 2;

            b.vx = (b.vx + dx * 125 * dt) * Math.exp(-15 * dt);
            b.vy = (b.vy + dy * 125 * dt) * Math.exp(-15 * dt);
            b.omega = (b.omega + dAngle * 140 * dt) * Math.exp(-16 * dt);

            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.angle += b.omega * dt;

            if (
              Math.hypot(dx, dy) < 1.2 &&
              Math.hypot(b.vx, b.vy) < 8 &&
              Math.abs(dAngle) < 0.012
            ) {
              b.x = b.homeX;
              b.y = b.homeY;
              b.vx = 0;
              b.vy = 0;
              b.angle = b.baseAngle;
              b.omega = 0;
              b.mode = "orbit";
              b.sleeping = true;
              b.zOrder = 3 + i * 0.01;
              const tileEl = tileRefs.current[i];
              if (tileEl) tileEl.style.animationDelay = "0s";
              dirtyMask |= 1 << i;
              returningFinished = true;
            } else {
              dirtyMask |= 1 << i;
              anyNeedsAnimation = true;
            }
            continue;
          }

          // mode === "falling"
          if (!b.sleeping) {
            b.vy += GRAVITY * dt;
            b.vx *= Math.exp(-AIR_LINEAR_DRAG * dt);
            b.vy *= Math.exp(-AIR_LINEAR_DRAG * dt);
            b.omega *= Math.exp(-AIR_ANGULAR_DRAG * dt);

            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.angle += b.omega * dt;
            dirtyMask |= 1 << i;
          }

          // Gentle horizontal push & wake when mouse brushes close to fallen tiles on the floor
          if (ptrActive && ptr.pressedIdx !== i) {
            const floorDist = Math.hypot(b.x - ptr.x, b.y - ptr.y);
            if (floorDist < 82) {
              const d = floorDist || 1;
              const tFloor = 1 - floorDist / 82;
              const ptrSpeed = Math.hypot(ptr.vx, ptr.vy);
              const dirX = (b.x - ptr.x) / d;
              const pushX = dirX * tFloor * (180 + Math.min(260, ptrSpeed * 0.35)) * dt;
              b.vx += pushX + ptr.vx * 0.08 * tFloor * dt * 8;
              b.omega += pushX * 0.015;
              if (Math.abs(b.vx) > 6 || ptrSpeed > 40) {
                b.sleeping = false;
                b.sleepTimer = 0;
                for (let k = 0; k < bodies.length; k++) {
                  const other = bodies[k];
                  if (other.mode === "falling" && other.sleeping && other.y < b.y) {
                    other.sleeping = false;
                    other.sleepTimer = 0;
                  }
                }
              }
            }
          }
        }

        // 2) Rigid-body collision resolution (multiple iterations for crisp stacking)
        const solverIterations = 4;
        for (let iter = 0; iter < solverIterations; iter++) {
          for (let i = 0; i < bodies.length; i++) {
            const a = bodies[i];
            if (a.mode !== "falling") continue;

            // A) Floor & horizontal arena walls (4-corner rounded-rect OBB check)
            const centers = getInnerCornerCenters(a);
            let bottomCount = 0;
            for (let k = 0; k < 4; k++) {
              const p = centers[k];
              const bottomY = p.y + a.cornerRadius;
              if (bottomY > bounds.floorY) {
                bottomCount++;
                a.supported = true;
                const pen = bottomY - bounds.floorY;
                // Split positional correction slightly when multiple corners touch so edges settle level
                a.y -= pen * 0.55;
                const rx = p.x - a.x;
                const ry = bounds.floorY - a.y;
                const vpy = a.vy + a.omega * rx;
                if (vpy > 0) {
                  const e = vpy < RESTITUTION_THRESHOLD ? 0 : FLOOR_RESTITUTION;
                  const denomN = a.invMass + rx * rx * a.invI;
                  const jn = (-(1 + e) * vpy) / denomN;
                  a.vy += jn * a.invMass;
                  a.omega += rx * jn * a.invI;

                  const vpx2 = a.vx - a.omega * ry;
                  const denomT = a.invMass + ry * ry * a.invI;
                  let jt = -vpx2 / denomT;
                  const maxF = FLOOR_FRICTION * Math.abs(jn);
                  if (jt > maxF) jt = maxF;
                  else if (jt < -maxF) jt = -maxF;
                  a.vx += jt * a.invMass;
                  a.omega -= ry * jt * a.invI;
                }
              }

              const leftX = p.x - a.cornerRadius;
              if (leftX < bounds.minX) {
                a.x += (bounds.minX - leftX) * 0.7;
                const ry = p.y - a.y;
                const vpx = a.vx - a.omega * ry;
                if (vpx < 0) {
                  const e = Math.abs(vpx) < RESTITUTION_THRESHOLD ? 0 : 0.45;
                  const jn = (-(1 + e) * vpx) / (a.invMass + ry * ry * a.invI);
                  a.vx += jn * a.invMass;
                  a.omega -= ry * jn * a.invI;
                }
              }

              const rightX = p.x + a.cornerRadius;
              if (rightX > bounds.maxX) {
                a.x -= (rightX - bounds.maxX) * 0.7;
                const ry = p.y - a.y;
                const vpx = a.vx - a.omega * ry;
                if (vpx > 0) {
                  const e = vpx < RESTITUTION_THRESHOLD ? 0 : 0.45;
                  const jn = (-(1 + e) * vpx) / (a.invMass + ry * ry * a.invI);
                  a.vx += jn * a.invMass;
                  a.omega -= ry * jn * a.invI;
                }
              }
            }

            // Two-corner flat floor rolling/edge drag damping for natural rest
            if (bottomCount >= 2) {
              a.vx *= Math.exp(-6 * dt);
              a.omega *= Math.exp(-12 * dt);
            }

            // B) Collision with center Share2Me square logo (.logoCore)
            const aBox: BoxMetrics = {
              cx: a.x,
              cy: a.y,
              angle: a.angle,
              hw: a.w * 0.46,
              hh: a.h * 0.46,
              invMass: a.invMass,
              invI: a.invI,
            };
            const logoContact = collideOrientedBoxes(aBox, bounds.logo);
            if (logoContact) {
              resolveBodyPairImpulse(
                a,
                {
                  x: bounds.logo.cx,
                  y: bounds.logo.cy,
                  vx: 0,
                  vy: 0,
                  omega: 0,
                  invMass: 0,
                  invI: 0,
                  sleeping: true,
                },
                logoContact,
                LOGO_RESTITUTION,
                LOGO_FRICTION,
              );
            }

            // C) Pairwise tile collisions (falling-vs-falling stacks & falling-vs-orbit deflection)
            for (let j = i + 1; j < bodies.length; j++) {
              const b = bodies[j];
              if (b.mode === "returning") continue;
              if (b.mode === "orbit" && a.sleeping) continue;
              const bBox: BoxMetrics = {
                cx: b.x,
                cy: b.y,
                angle: b.angle,
                hw: b.w * 0.46,
                hh: b.h * 0.46,
                invMass: b.invMass,
                invI: b.invI,
              };
              const pairContact = collideOrientedBoxes(aBox, bBox);
              if (pairContact) {
                if (pairContact.ny > 0.35) a.supported = true;
                if (pairContact.ny < -0.35 && b.mode === "falling") b.supported = true;
                resolveBodyPairImpulse(
                  a,
                  b,
                  pairContact,
                  PAIR_RESTITUTION,
                  PAIR_FRICTION,
                );
              }
            }
          }
        }

        // 3) Check floor/stack sleep stability
        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];
          if (b.mode !== "falling") continue;
          if (b.sleeping) continue;

          const speed = Math.hypot(b.vx, b.vy);
          if (b.supported && speed < 18 && Math.abs(b.omega) < 0.28) {
            b.sleepTimer += dt;
            if (b.sleepTimer >= 0.22) {
              b.vx = 0;
              b.vy = 0;
              b.omega = 0;
              b.sleeping = true;
              b.sleepTimer = 0;
              dirtyMask |= 1 << i;
              continue;
            }
          } else {
            b.sleepTimer = 0;
          }
          dirtyMask |= 1 << i;
          anyNeedsAnimation = true;
        }
      }

      // Sync only changed transforms straight to DOM (compositor-only, zero idle writes)
      if (dirtyMask !== 0) {
        for (let i = 0; i < bodies.length; i++) {
          if ((dirtyMask & (1 << i)) !== 0) {
            applyBodyDomTransform(i, bodies[i]);
          }
        }
      }

      if (returningFinished) {
        setModes(bodies.map((b) => b.mode));
        setFallenCount(bodies.filter((b) => b.mode === "falling").length);
      }

      if (anyNeedsAnimation) {
        rafRef.current = window.requestAnimationFrame(stepPhysics);
      } else {
        rafRef.current = null;
        lastFrameRef.current = 0;
      }
    },
    [applyBodyDomTransform, measureArena],
  );

  const wakePhysics = useCallback(() => {
    if (offscreenRef.current || reducedMotionRef.current) return;
    if (rafRef.current === null) {
      lastFrameRef.current = 0;
      rafRef.current = window.requestAnimationFrame(stepPhysics);
    }
  }, [stepPhysics]);

  const dropTile = useCallback(
    (index: number, clickX?: number, clickY?: number) => {
      const bounds = measureArena();
      const bodies = bodiesRef.current;
      const b = bodies[index];
      if (!b || !bounds) return;

      // Read current CSS float Y offset from inner .fileTile so gravity starts seamlessly
      if (b.mode === "orbit") {
        const tileEl = tileRefs.current[index];
        if (tileEl && typeof window !== "undefined") {
          const tf = window.getComputedStyle(tileEl).transform;
          if (tf && tf !== "none") {
            const mat = new DOMMatrixReadOnly(tf);
            b.y += mat.m42;
          }
        }
      }

      zCounterRef.current += 1;
      b.zOrder = zCounterRef.current;
      b.sleeping = false;
      b.sleepTimer = 0;

      if (b.mode !== "falling") {
        b.mode = "falling";

        // Off-center click creates genuine lever-arm torque + directional nudge
        const posEl = posRefs.current[index];
        const rect = posEl?.getBoundingClientRect();
        const centerClientX = rect ? rect.left + rect.width * 0.5 : 0;
        const relX =
          typeof clickX === "number" && rect
            ? Math.max(-b.w * 0.5, Math.min(b.w * 0.5, clickX - centerClientX))
            : (index % 2 === 0 ? 1 : -1) * 14;

        b.vx = b.vx * 0.65 - relX * 3.1;
        b.vy = Math.max(80, b.vy * 0.5 + 110);
        b.omega = b.omega * 0.5 + (relX / (b.w * 0.5)) * 6.8;

        // Clear pressed guard
        pointerRef.current.pressedIdx = null;
      } else {
        // Clicking an already-fallen tile on the hero floor pops it playfully
        const posEl = posRefs.current[index];
        const rect = posEl?.getBoundingClientRect();
        const centerClientX = rect ? rect.left + rect.width * 0.5 : 0;
        const centerClientY = rect ? rect.top + rect.height * 0.5 : 0;
        const relX =
          typeof clickX === "number" && rect
            ? Math.max(-b.w * 0.5, Math.min(b.w * 0.5, clickX - centerClientX))
            : 0;
        const relY = typeof clickY === "number" && rect ? clickY - centerClientY : 0;

        b.vy = -660 - Math.min(120, Math.abs(relY) * 2);
        b.vx += -relX * 5.2;
        b.omega += (relX / (b.w * 0.5)) * 7.5;

        // Wake any tile resting atop or touching this bumped tile
        for (let k = 0; k < bodies.length; k++) {
          const other = bodies[k];
          if (other.mode === "falling" && other.sleeping && other.y < bounds.floorY - other.h * 0.48) {
            other.sleeping = false;
            other.sleepTimer = 0;
          }
        }
      }

      setModes(bodies.map((item) => item.mode));
      setFallenCount(bodies.filter((item) => item.mode === "falling").length);
      applyBodyDomTransform(index, b);
      wakePhysics();
    },
    [applyBodyDomTransform, measureArena, wakePhysics],
  );

  const resetOrbit = useCallback(() => {
    measureArena();
    const bodies = bodiesRef.current;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.mode === "falling") {
        b.mode = "returning";
        b.sleeping = false;
        b.vy -= 140;
      }
    }
    setModes(bodies.map((b) => b.mode));
    setFallenCount(0);
    wakePhysics();
  }, [measureArena, wakePhysics]);

  // Setup ResizeObserver, reduced-motion guard, and wake when returning on-screen
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    const onMqChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener("change", onMqChange);

    measureArena();

    const onResize = () => {
      const bounds = measureArena();
      if (!bounds) return;
      const bodies = bodiesRef.current;
      let clampedAny = false;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.mode === "falling") {
          const halfW = b.w * 0.5;
          b.x = Math.max(bounds.minX + halfW, Math.min(bounds.maxX - halfW, b.x));
          if (b.y + b.h * 0.45 > bounds.floorY) {
            b.y = bounds.floorY - b.h * 0.45;
          }
          b.sleeping = false;
          clampedAny = true;
        }
        applyBodyDomTransform(i, b);
      }
      if (clampedAny) wakePhysics();
    };

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (ro) {
      if (artRef.current) ro.observe(artRef.current);
      if (heroRef.current) ro.observe(heroRef.current);
    }
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      mq.removeEventListener("change", onMqChange);
      ro?.disconnect();
      window.removeEventListener("resize", onResize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [applyBodyDomTransform, heroRef, measureArena, wakePhysics]);

  useEffect(() => {
    offscreenRef.current = offscreen;
    if (!offscreen) {
      // Resume if any tile is falling/returning/displaced when scrolling back into view
      const anyActive = bodiesRef.current.some(
        (b) =>
          b.mode === "returning" ||
          (b.mode === "falling" && !b.sleeping) ||
          Math.hypot(b.x - b.homeX, b.y - b.homeY) > 0.5,
      );
      if (anyActive) wakePhysics();
    } else if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, [offscreen, wakePhysics]);

  // Attach hover proximity tracking across the full hero section so icons react
  // smoothly even as the cursor approaches from the left column or top edge.
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (reducedMotionRef.current) return;
      const artEl = artRef.current;
      if (!artEl) return;

      const artRect = artEl.getBoundingClientRect();
      const bounds = boundsRef.current || measureArena();
      const lx = e.clientX - artRect.left;
      const ly = e.clientY - artRect.top;
      const ptr = pointerRef.current;

      // Ignore cursor activity over left hero copy / share box so orbit rAF stays idle
      const artW = bounds ? bounds.artW : artRect.width;
      const floorY = bounds ? bounds.floorY : artRect.height + 40;
      const nearArt = lx >= -140 && lx <= artW + 140 && ly >= -60 && ly <= floorY + 60;
      if (!nearArt) {
        if (ptr.active) {
          ptr.active = false;
          ptr.vx = 0;
          ptr.vy = 0;
          if (bodiesRef.current.some((b) => !b.sleeping || Math.hypot(b.x - b.homeX, b.y - b.homeY) > 0.3)) {
            wakePhysics();
          }
        }
        return;
      }

      const now = performance.now();
      const dtSec = Math.max(0.008, (now - ptr.lastTime) / 1000);
      if (ptr.active) {
        ptr.vx = Math.max(-1800, Math.min(1800, (lx - ptr.x) / dtSec));
        ptr.vy = Math.max(-1800, Math.min(1800, (ly - ptr.y) / dtSec));
      } else {
        ptr.vx = 0;
        ptr.vy = 0;
      }

      ptr.x = lx;
      ptr.y = ly;
      ptr.lastTime = now;
      ptr.active = true;

      wakePhysics();
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
      pointerRef.current.pressedIdx = null;
      pointerRef.current.vx = 0;
      pointerRef.current.vy = 0;
      wakePhysics();
    };

    const onWindowPointerUp = () => {
      pointerRef.current.pressedIdx = null;
    };

    heroEl.addEventListener("pointermove", onPointerMove, { passive: true });
    heroEl.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("pointerup", onWindowPointerUp, { passive: true });

    return () => {
      heroEl.removeEventListener("pointermove", onPointerMove);
      heroEl.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("pointerup", onWindowPointerUp);
    };
  }, [heroRef, measureArena, wakePhysics]);

  return (
    <div
      ref={artRef}
      className={`${styles.heroArt} ${offscreen ? styles.pausedAnimation : ""}`}
      role="region"
      aria-label="Interactive file format showcase around Share2Me. Hover icons to push them away or click to drop them."
    >
      <div className={styles.artWash} />
      <div className={styles.orbitOuter} />
      <div className={styles.orbitInner} />

      {fallenCount > 0 && (
        <button
          type="button"
          onClick={resetOrbit}
          className={styles.resetOrbitButton}
          aria-label="Restore dropped file icons back to orbit"
        >
          <RotateCcw size={12} />
          <span>Reset orbit</span>
        </button>
      )}

      <div className={styles.artLabel}>
        <LockKeyhole size={14} /> Yours. All the way.
      </div>

      <div ref={logoRef} className={styles.logoCore}>
        <Image src="/logo.png" alt="Share2Me logo" width={116} height={116} priority />
      </div>

      {ORBIT_FILES.map(({ label, icon: Icon, color, xPct, yPct, tiltDeg }, index) => {
        const mode = modes[index];
        const isPhysicsDriven = mode !== "orbit";
        return (
          <button
            key={label}
            ref={(el) => {
              posRefs.current[index] = el;
            }}
            type="button"
            aria-label={
              mode === "falling"
                ? `Bounce fallen ${label} file icon`
                : `Drop ${label} file icon`
            }
            onPointerDown={(e) => {
              if (e.pointerType !== "touch") {
                pointerRef.current.pressedIdx = index;
              }
            }}
            onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
              const hasMouseCoords = e.detail > 0;
              dropTile(
                index,
                hasMouseCoords ? e.clientX : undefined,
                hasMouseCoords ? e.clientY : undefined,
              );
            }}
            className={`${styles.filePosition} ${isPhysicsDriven ? styles.filePositionFallen : ""}`}
            style={
              {
                left: `${xPct}%`,
                top: `${yPct}%`,
                "--tile-color": color,
                "--tilt": `${tiltDeg}deg`,
                "--delay": `${index * -0.65}s`,
              } as CSSProperties
            }
          >
            <div
              ref={(el) => {
                tileRefs.current[index] = el;
              }}
              className={`${styles.fileTile} ${isPhysicsDriven ? styles.fileTilePhysics : ""}`}
            >
              <Icon size={27} strokeWidth={1.7} />
              <span>{label}</span>
            </div>
          </button>
        );
      })}

      <span className={styles.sparkleOne} aria-hidden="true">✦</span>
      <span className={styles.sparkleTwo} aria-hidden="true">✧</span>

      <div className={styles.transferNote}>
        <span className={styles.transferCheck}>
          <Check size={18} />
        </span>
        <div>
          <strong>A little closer. A lot simpler.</strong>
          <span>Any file. Any device.</span>
        </div>
      </div>
    </div>
  );
}
