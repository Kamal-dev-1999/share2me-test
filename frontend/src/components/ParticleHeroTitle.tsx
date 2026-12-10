"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "@/app/landing.module.css";

interface ParticleHeroTitleProps {
  offscreen: boolean;
}

const PAD_X = 48;
const PAD_TOP = 36;
const PAD_BOTTOM = 44;
const MAX_PARTICLES = 20000;
const SAMPLE_SCALE = 2;

// Normalized RGB triples for three dark-ink tones + three purple accent tones
const PALETTE_RGB: ReadonlyArray<readonly [number, number, number]> = [
  [36 / 255, 27 / 255, 56 / 255],
  [52 / 255, 39 / 255, 80 / 255],
  [28 / 255, 20 / 255, 45 / 255],
  [120 / 255, 80 / 255, 187 / 255],
  [140 / 255, 99 / 255, 207 / 255],
  [99 / 255, 61 / 255, 165 / 255],
];

const PALETTE_HEX = [
  "#241b38",
  "#342750",
  "#1c142d",
  "#7850bb",
  "#8c63cf",
  "#633da5",
] as const;

const VERT_SRC = `
  attribute vec2 a_pos;
  attribute float a_rad;
  attribute vec3 a_color;
  uniform vec2 u_res;
  uniform vec2 u_pad;
  uniform float u_dpr;
  varying vec3 v_color;
  varying float v_pxSize;
  void main() {
    vec2 cssPt = a_pos + u_pad;
    vec2 clip = (cssPt / u_res) * 2.0 - 1.0;
    gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
    float ptPx = (a_rad * 2.35) * u_dpr;
    gl_PointSize = max(2.0, ptPx);
    v_color = a_color;
    v_pxSize = gl_PointSize;
  }
`;

const FRAG_SRC = `
  precision mediump float;
  varying vec3 v_color;
  varying float v_pxSize;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p) * v_pxSize;
    float r = 0.425 * v_pxSize;
    float alpha = 1.0 - smoothstep(r - 0.75, r + 0.55, d);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(v_color * alpha, alpha);
  }
`;

interface GlState {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  posBuf: WebGLBuffer;
  radBuf: WebGLBuffer;
  colBuf: WebGLBuffer;
  aPosLoc: number;
  aRadLoc: number;
  aColLoc: number;
  uResLoc: WebGLUniformLocation | null;
  uPadLoc: WebGLUniformLocation | null;
  uDprLoc: WebGLUniformLocation | null;
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function initWebGl(canvas: HTMLCanvasElement): GlState | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const posBuf = gl.createBuffer();
  const radBuf = gl.createBuffer();
  const colBuf = gl.createBuffer();
  if (!posBuf || !radBuf || !colBuf) {
    gl.deleteProgram(program);
    return null;
  }

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    gl,
    program,
    posBuf,
    radBuf,
    colBuf,
    aPosLoc: gl.getAttribLocation(program, "a_pos"),
    aRadLoc: gl.getAttribLocation(program, "a_rad"),
    aColLoc: gl.getAttribLocation(program, "a_color"),
    uResLoc: gl.getUniformLocation(program, "u_res"),
    uPadLoc: gl.getUniformLocation(program, "u_pad"),
    uDprLoc: gl.getUniformLocation(program, "u_dpr"),
  };
}

function hash2D(x: number, y: number, salt: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967296;
}

function drawLineWithSpacing(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  baselineY: number,
  letterSpacingPx: number,
) {
  const ctxWithSpacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ("letterSpacing" in ctxWithSpacing) {
    ctxWithSpacing.letterSpacing = `${letterSpacingPx}px`;
    ctx.textAlign = "center";
    ctx.fillText(text, centerX, baselineY);
    ctxWithSpacing.letterSpacing = "0px";
    return;
  }

  const widths: number[] = [];
  let totalW = 0;
  for (let i = 0; i < text.length; i++) {
    const w = ctx.measureText(text[i]).width;
    widths.push(w);
    totalW += w + (i < text.length - 1 ? letterSpacingPx : 0);
  }
  ctx.textAlign = "left";
  let cursorX = centerX - totalW * 0.5;
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], cursorX, baselineY);
    cursorX += widths[i] + letterSpacingPx;
  }
}

export default function ParticleHeroTitle({ offscreen }: ParticleHeroTitleProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const line1Ref = useRef<HTMLSpanElement>(null);
  const line2Ref = useRef<HTMLSpanElement>(null);
  const line3Ref = useRef<HTMLSpanElement>(null);

  const [particlesReady, setParticlesReady] = useState(false);

  const simRef = useRef<{
    count: number;
    h1W: number;
    h1H: number;
    dpr: number;
    hx: Float32Array;
    hy: Float32Array;
    pos: Float32Array; // interleaved [x0, y0, x1, y1, ...] uploaded straight to WebGL
    vx: Float32Array;
    vy: Float32Array;
    rad: Float32Array;
    colRgb: Float32Array;
    seed: Float32Array;
    col: Uint8Array;
    settled: Uint8Array;
  }>({
    count: 0,
    h1W: 0,
    h1H: 0,
    dpr: 1,
    hx: new Float32Array(MAX_PARTICLES),
    hy: new Float32Array(MAX_PARTICLES),
    pos: new Float32Array(MAX_PARTICLES * 2),
    vx: new Float32Array(MAX_PARTICLES),
    vy: new Float32Array(MAX_PARTICLES),
    rad: new Float32Array(MAX_PARTICLES),
    colRgb: new Float32Array(MAX_PARTICLES * 3),
    seed: new Float32Array(MAX_PARTICLES),
    col: new Uint8Array(MAX_PARTICLES),
    settled: new Uint8Array(MAX_PARTICLES),
  });

  const ptrRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    vx: number;
    vy: number;
    lastTime: number;
  }>({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    lastTime: 0,
  });

  const glStateRef = useRef<GlState | null>(null);
  const useFallback2dRef = useRef<boolean>(false);
  const ctx2dRef = useRef<CanvasRenderingContext2D | null>(null);
  const bucketsRef = useRef<number[][]>([[], [], [], [], [], []]);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const offscreenRef = useRef<boolean>(offscreen);
  const reducedMotionRef = useRef<boolean>(false);
  const hasEnteredRef = useRef<boolean>(false);

  const ensureRenderer = useCallback((canvas: HTMLCanvasElement): "webgl" | "2d" | null => {
    if (glStateRef.current) return "webgl";
    if (!useFallback2dRef.current) {
      const glState = initWebGl(canvas);
      if (glState) {
        glStateRef.current = glState;
        return "webgl";
      }
      useFallback2dRef.current = true;
    }
    if (!ctx2dRef.current) {
      ctx2dRef.current = canvas.getContext("2d");
    }
    return ctx2dRef.current ? "2d" : null;
  }, []);

  const uploadStaticGlBuffers = useCallback(() => {
    const state = glStateRef.current;
    const sim = simRef.current;
    if (!state || sim.count === 0) return;
    const { gl } = state;

    gl.bindBuffer(gl.ARRAY_BUFFER, state.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, sim.pos.subarray(0, sim.count * 2), gl.DYNAMIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, state.radBuf);
    gl.bufferData(gl.ARRAY_BUFFER, sim.rad.subarray(0, sim.count), gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, state.colBuf);
    gl.bufferData(gl.ARRAY_BUFFER, sim.colRgb.subarray(0, sim.count * 3), gl.STATIC_DRAW);
  }, []);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const sim = simRef.current;
    if (!canvas || sim.count === 0) return;

    const mode = ensureRenderer(canvas);
    if (mode === "webgl" && glStateRef.current) {
      const st = glStateRef.current;
      const { gl } = st;
      const cssW = sim.h1W + PAD_X * 2;
      const cssH = sim.h1H + PAD_TOP + PAD_BOTTOM;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(st.program);

      gl.uniform2f(st.uResLoc, cssW, cssH);
      gl.uniform2f(st.uPadLoc, PAD_X, PAD_TOP);
      gl.uniform1f(st.uDprLoc, sim.dpr);

      gl.bindBuffer(gl.ARRAY_BUFFER, st.posBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, sim.pos.subarray(0, sim.count * 2));
      gl.enableVertexAttribArray(st.aPosLoc);
      gl.vertexAttribPointer(st.aPosLoc, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, st.radBuf);
      gl.enableVertexAttribArray(st.aRadLoc);
      gl.vertexAttribPointer(st.aRadLoc, 1, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, st.colBuf);
      gl.enableVertexAttribArray(st.aColLoc);
      gl.vertexAttribPointer(st.aColLoc, 3, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.POINTS, 0, sim.count);
      return;
    }

    // Ultra-lightweight 2D Canvas fallback only when WebGL is unavailable
    const ctx = ctx2dRef.current;
    if (!ctx) return;
    ctx.setTransform(sim.dpr, 0, 0, sim.dpr, 0, 0);
    ctx.clearRect(0, 0, sim.h1W + PAD_X * 2, sim.h1H + PAD_TOP + PAD_BOTTOM);

    const { count, pos, rad, col } = sim;
    const buckets = bucketsRef.current;
    for (let c = 0; c < PALETTE_HEX.length; c++) buckets[c].length = 0;
    for (let i = 0; i < count; i++) buckets[col[i]].push(i);

    for (let c = 0; c < PALETTE_HEX.length; c++) {
      const list = buckets[c];
      if (list.length === 0) continue;
      ctx.fillStyle = PALETTE_HEX[c];
      for (let k = 0; k < list.length; k++) {
        const i = list[k];
        const d = rad[i] * 2;
        ctx.fillRect(PAD_X + pos[i * 2] - rad[i], PAD_TOP + pos[i * 2 + 1] - rad[i], d, d);
      }
    }
  }, [ensureRenderer]);

  const stepParticles = useCallback(
    (now: number) => {
      if (offscreenRef.current || reducedMotionRef.current) {
        rafRef.current = null;
        return;
      }

      const sim = simRef.current;
      if (sim.count === 0) {
        rafRef.current = null;
        return;
      }

      if (lastFrameRef.current === 0) lastFrameRef.current = now;
      const dt = Math.min(0.032, Math.max(0.004, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const ptr = ptrRef.current;
      const ptrAge = now - ptr.lastTime;
      const ptrActive = ptr.active;
      if (ptrAge > 70) {
        ptr.vx *= 0.82;
        ptr.vy *= 0.82;
      }

      const { count, hx, hy, pos, vx, vy, seed, settled } = sim;
      const repelRadius = Math.max(58, Math.min(96, sim.h1W * 0.22));
      const repelRadSq = repelRadius * repelRadius;
      const pMinX = ptr.x - repelRadius;
      const pMaxX = ptr.x + repelRadius;
      const pMinY = ptr.y - repelRadius;
      const pMaxY = ptr.y + repelRadius;
      const dampFactor = Math.exp(-7.4 * dt);

      let anyMoving = false;

      for (let i = 0; i < count; i++) {
        const pIdx = i * 2;
        const homeX = hx[i];
        const homeY = hy[i];

        // Spatial skip: particles already settled at rest far from the pointer cost ~0 CPU
        if (settled[i]) {
          if (!ptrActive) continue;
          if (homeX < pMinX || homeX > pMaxX || homeY < pMinY || homeY > pMaxY) continue;
          const dx0 = homeX - ptr.x;
          const dy0 = homeY - ptr.y;
          if (dx0 * dx0 + dy0 * dy0 >= repelRadSq) continue;
          settled[i] = 0;
        }

        const x = pos[pIdx];
        const y = pos[pIdx + 1];
        const s = seed[i];

        const stiffness = 38 * (0.85 + s * 0.32);
        let fx = (homeX - x) * stiffness;
        let fy = (homeY - y) * stiffness;

        if (ptrActive && x >= pMinX && x <= pMaxX && y >= pMinY && y <= pMaxY) {
          const dx = x - ptr.x;
          const dy = y - ptr.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < repelRadSq) {
            const dist = Math.sqrt(distSq) || 0.8;
            const nx = dx / dist;
            const ny = dy / dist;
            const t = 1 - dist / repelRadius;
            const turb = 0.72 + s * 0.64;
            const push = 6200 * t * t * turb;
            const swirl = 1350 * t * (s > 0.5 ? 1 : -1);

            fx += nx * push - ny * swirl + ptr.vx * 0.38 * t;
            fy += ny * push + nx * swirl + ptr.vy * 0.38 * t;
          }
        }

        const nextVx = (vx[i] + fx * dt) * dampFactor;
        const nextVy = (vy[i] + fy * dt) * dampFactor;
        const nextX = x + nextVx * dt;
        const nextY = y + nextVy * dt;

        const nearHome =
          Math.abs(homeX - nextX) <= 0.14 &&
          Math.abs(homeY - nextY) <= 0.14 &&
          Math.abs(nextVx) <= 1.4 &&
          Math.abs(nextVy) <= 1.4;

        if (nearHome) {
          pos[pIdx] = homeX;
          pos[pIdx + 1] = homeY;
          vx[i] = 0;
          vy[i] = 0;
          settled[i] = 1;
        } else {
          vx[i] = nextVx;
          vy[i] = nextVy;
          pos[pIdx] = nextX;
          pos[pIdx + 1] = nextY;
          if (!ptrActive || Math.abs(nextX - x) > 0.04 || Math.abs(nextY - y) > 0.04 || Math.abs(nextVx) > 1.2 || Math.abs(nextVy) > 1.2) {
            anyMoving = true;
          }
        }
      }

      drawFrame();

      if (anyMoving) {
        rafRef.current = window.requestAnimationFrame(stepParticles);
      } else {
        rafRef.current = null;
        lastFrameRef.current = 0;
      }
    },
    [drawFrame],
  );

  const wake = useCallback(() => {
    if (offscreenRef.current || reducedMotionRef.current) return;
    if (rafRef.current === null) {
      lastFrameRef.current = 0;
      rafRef.current = window.requestAnimationFrame(stepParticles);
    }
  }, [stepParticles]);

  const sampleHeadingParticles = useCallback(
    (withEntranceBurst = false, forceResample = false) => {
      const h1 = headingRef.current;
      const canvas = canvasRef.current;
      const l1 = line1Ref.current;
      const l2 = line2Ref.current;
      const l3 = line3Ref.current;
      if (!h1 || !canvas || !l1 || !l2 || !l3 || typeof window === "undefined") return;
      if (reducedMotionRef.current) {
        setParticlesReady(false);
        return;
      }

      const h1Rect = h1.getBoundingClientRect();
      const h1W = Math.round(h1Rect.width);
      const h1H = Math.round(h1Rect.height);
      if (h1W < 40 || h1H < 30) return;

      const sim = simRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!forceResample && sim.count > 0 && sim.h1W === h1W && sim.h1H === h1H && sim.dpr === dpr) {
        return;
      }

      const cs = window.getComputedStyle(h1);
      const fontSize = parseFloat(cs.fontSize) || 64;
      const fontWeight = cs.fontWeight || "600";
      const fontFamily = cs.fontFamily || "sans-serif";
      const letterSpacingPx = parseFloat(cs.letterSpacing) || 0;

      canvas.width = Math.round((h1W + PAD_X * 2) * dpr);
      canvas.height = Math.round((h1H + PAD_TOP + PAD_BOTTOM) * dpr);
      canvas.style.width = `${h1W + PAD_X * 2}px`;
      canvas.style.height = `${h1H + PAD_TOP + PAD_BOTTOM}px`;

      const sampW = h1W * SAMPLE_SCALE;
      const sampH = h1H * SAMPLE_SCALE;
      const offCanvas = document.createElement("canvas");
      offCanvas.width = sampW;
      offCanvas.height = sampH;
      const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });
      if (!offCtx) return;

      offCtx.scale(SAMPLE_SCALE, SAMPLE_SCALE);
      offCtx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
      offCtx.textBaseline = "alphabetic";

      const lines = [
        { el: l1, text: "Big files.", colorOffset: 0 },
        { el: l2, text: "Small effort.", colorOffset: 0 },
        { el: l3, text: "Just share.", colorOffset: 3 },
      ];

      let accentSplitY = h1H;
      for (let li = 0; li < lines.length; li++) {
        const { el, text, colorOffset } = lines[li];
        const r = el.getBoundingClientRect();
        const csLine = window.getComputedStyle(el);
        const isCentered = csLine.textAlign === "center" || cs.textAlign === "center";
        const xCoord = isCentered ? r.left - h1Rect.left + r.width * 0.5 : r.left - h1Rect.left;
        const midY = r.top - h1Rect.top + r.height * 0.5;
        const metrics = offCtx.measureText(text);
        const ascent = metrics.actualBoundingBoxAscent || fontSize * 0.72;
        const descent = metrics.actualBoundingBoxDescent || fontSize * 0.16;
        const baselineY = midY + (ascent - descent) * 0.5;

        offCtx.fillStyle = colorOffset === 0 ? "rgb(20, 20, 40)" : "rgb(140, 80, 210)";
        const ctxWithSpacing = offCtx as CanvasRenderingContext2D & { letterSpacing?: string };
        if ("letterSpacing" in ctxWithSpacing) {
          ctxWithSpacing.letterSpacing = `${letterSpacingPx}px`;
          offCtx.textAlign = isCentered ? "center" : "left";
          offCtx.fillText(text, xCoord, baselineY);
          ctxWithSpacing.letterSpacing = "0px";
        } else if (isCentered) {
          drawLineWithSpacing(offCtx, text, xCoord, baselineY, letterSpacingPx);
        } else {
          offCtx.textAlign = "left";
          let cursorX = xCoord;
          for (let ci = 0; ci < text.length; ci++) {
            offCtx.fillText(text[ci], cursorX, baselineY);
            cursorX += offCtx.measureText(text[ci]).width + letterSpacingPx;
          }
        }
        if (li === 2) {
          accentSplitY = Math.max(0, r.top - h1Rect.top);
        }
      }

      const img = offCtx.getImageData(0, 0, sampW, sampH).data;
      sim.h1W = h1W;
      sim.h1H = h1H;
      sim.dpr = dpr;

      let gap = Math.max(1.06, Math.min(1.28, fontSize * 0.0185));
      let count = 0;

      for (let attempt = 0; attempt < 4; attempt++) {
        count = 0;
        const cols = Math.floor(h1W / gap);
        const rows = Math.floor(h1H / gap);

        for (let ry = 0; ry < rows && count < MAX_PARTICLES; ry++) {
          for (let rx = 0; rx < cols && count < MAX_PARTICLES; rx++) {
            const cssX = (rx + 0.5) * gap;
            const cssY = (ry + 0.5) * gap;
            const sx = Math.min(sampW - 1, Math.round(cssX * SAMPLE_SCALE));
            const sy = Math.min(sampH - 1, Math.round(cssY * SAMPLE_SCALE));
            const idx = (sy * sampW + sx) * 4;
            const alpha = img[idx + 3];
            if (alpha < 70) continue;

            const nLeft = sx > 2 ? img[(sy * sampW + (sx - 2)) * 4 + 3] : 0;
            const nRight = sx < sampW - 3 ? img[(sy * sampW + (sx + 2)) * 4 + 3] : 0;
            const nUp = sy > 2 ? img[((sy - 2) * sampW + sx) * 4 + 3] : 0;
            const nDown = sy < sampH - 3 ? img[((sy + 2) * sampW + sx) * 4 + 3] : 0;
            const isEdge = Math.min(nLeft, nRight, nUp, nDown) < 120;

            const hKeep = hash2D(rx, ry, 11);
            if (!isEdge && hKeep > 0.96) continue;

            const hJx = hash2D(rx, ry, 23) - 0.5;
            const hJy = hash2D(rx, ry, 37) - 0.5;
            const hRad = hash2D(rx, ry, 53);
            const hCol = hash2D(rx, ry, 71);

            const jitterScale = isEdge ? 0.22 : 0.42;
            const homeX = cssX + hJx * gap * jitterScale;
            const homeY = cssY + hJy * gap * jitterScale;

            sim.hx[count] = homeX;
            sim.hy[count] = homeY;

            const pIdx = count * 2;
            if (withEntranceBurst) {
              const ang = hCol * 6.283 + homeX * 0.015;
              const burst = 14 + hRad * 26;
              sim.pos[pIdx] = homeX + Math.cos(ang) * burst;
              sim.pos[pIdx + 1] = homeY + Math.sin(ang) * burst + 6;
              sim.vx[count] = Math.cos(ang) * 35;
              sim.vy[count] = Math.sin(ang) * 35 - 15;
              sim.settled[count] = 0;
            } else {
              sim.pos[pIdx] = homeX;
              sim.pos[pIdx + 1] = homeY;
              sim.vx[count] = 0;
              sim.vy[count] = 0;
              sim.settled[count] = 1;
            }

            const baseRadius = Math.max(0.54, gap * 0.52);
            sim.rad[count] = baseRadius + hRad * (gap * 0.22);
            sim.seed[count] = hCol;

            const isAccent = cssY >= accentSplitY || img[idx] > 70;
            const shade = hCol < 0.58 ? 0 : hCol < 0.82 ? 1 : 2;
            const cIdx = (isAccent ? 3 : 0) + shade;
            sim.col[count] = cIdx;

            const rgb = PALETTE_RGB[cIdx];
            const cBase = count * 3;
            sim.colRgb[cBase] = rgb[0];
            sim.colRgb[cBase + 1] = rgb[1];
            sim.colRgb[cBase + 2] = rgb[2];
            count++;
          }
        }

        if (count < MAX_PARTICLES - 50 || attempt === 3) break;
        gap *= 1.12;
      }

      sim.count = count;
      if (count > 0) {
        ensureRenderer(canvas);
        uploadStaticGlBuffers();
        setParticlesReady(true);
        drawFrame();
        if (withEntranceBurst) wake();
      }
    },
    [drawFrame, ensureRenderer, uploadStaticGlBuffers, wake],
  );

  const triggerClickBurst = useCallback(
    (clientX: number, clientY: number) => {
      if (reducedMotionRef.current) return;
      const h1 = headingRef.current;
      const sim = simRef.current;
      if (!h1 || sim.count === 0) return;

      const rect = h1.getBoundingClientRect();
      const cx = clientX - rect.left;
      const cy = clientY - rect.top;
      const burstRadius = Math.max(150, sim.h1W * 0.54);
      const burstRadSq = burstRadius * burstRadius;

      for (let i = 0; i < sim.count; i++) {
        const pIdx = i * 2;
        const dx = sim.pos[pIdx] - cx;
        const dy = sim.pos[pIdx + 1] - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq < burstRadSq) {
          const dist = Math.sqrt(dSq) || 1;
          const factor = Math.pow(1 - dist / burstRadius, 1.1);
          const s = sim.seed[i];
          const nx = dx / dist;
          const ny = dy / dist;
          const speed = (520 + s * 440) * factor;
          const swirl = (s - 0.5) * 260 * factor;
          sim.vx[i] += nx * speed - ny * swirl;
          sim.vy[i] += ny * speed + nx * swirl;
          sim.settled[i] = 0;
        }
      }

      wake();
    },
    [wake],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    const canvas = canvasRef.current;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    const onMqChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      if (e.matches) {
        setParticlesReady(false);
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      } else {
        sampleHeadingParticles(false, true);
      }
    };
    mq.addEventListener("change", onMqChange);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      glStateRef.current = null;
    };
    const onContextRestored = () => {
      if (!cancelled) sampleHeadingParticles(false, true);
    };
    canvas?.addEventListener("webglcontextlost", onContextLost);
    canvas?.addEventListener("webglcontextrestored", onContextRestored);

    const init = () => {
      if (cancelled || reducedMotionRef.current) return;
      const firstRun = !hasEnteredRef.current;
      hasEnteredRef.current = true;
      sampleHeadingParticles(firstRun, true);
    };

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(init);
    } else {
      init();
    }

    const h1 = headingRef.current;
    let resizeTimer: number | null = null;
    const onResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (!cancelled) sampleHeadingParticles(false, false);
      }, 110);
    };

    const ro = typeof ResizeObserver !== "undefined" && h1 ? new ResizeObserver(onResize) : null;
    if (ro && h1) ro.observe(h1);
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      cancelled = true;
      mq.removeEventListener("change", onMqChange);
      canvas?.removeEventListener("webglcontextlost", onContextLost);
      canvas?.removeEventListener("webglcontextrestored", onContextRestored);
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      ro?.disconnect();
      window.removeEventListener("resize", onResize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (glStateRef.current) {
        const { gl, program, posBuf, radBuf, colBuf } = glStateRef.current;
        gl.deleteBuffer(posBuf);
        gl.deleteBuffer(radBuf);
        gl.deleteBuffer(colBuf);
        gl.deleteProgram(program);
        glStateRef.current = null;
      }
    };
  }, [sampleHeadingParticles]);

  useEffect(() => {
    offscreenRef.current = offscreen;
    if (offscreen) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    } else if (simRef.current.count > 0) {
      const sim = simRef.current;
      for (let i = 0; i < sim.count; i++) {
        if (!sim.settled[i]) {
          wake();
          break;
        }
      }
    }
  }, [offscreen, wake]);

  useEffect(() => {
    const h1 = headingRef.current;
    if (!h1) return;
    const scope = h1.parentElement || h1;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || reducedMotionRef.current) return;
      if (simRef.current.count === 0) return;

      const rect = h1.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;

      const inBand = lx >= -44 && lx <= rect.width + 44 && ly >= -34 && ly <= rect.height + 30;
      const ptr = ptrRef.current;
      if (!inBand) {
        if (ptr.active) {
          ptr.active = false;
          ptr.vx = 0;
          ptr.vy = 0;
          wake();
        }
        return;
      }

      const now = performance.now();
      const dtSec = Math.max(0.008, (now - ptr.lastTime) / 1000);
      if (ptr.active) {
        ptr.vx = Math.max(-1600, Math.min(1600, (lx - ptr.x) / dtSec));
        ptr.vy = Math.max(-1600, Math.min(1600, (ly - ptr.y) / dtSec));
      } else {
        ptr.vx = 0;
        ptr.vy = 0;
      }
      ptr.x = lx;
      ptr.y = ly;
      ptr.lastTime = now;
      ptr.active = true;
      wake();
    };

    const onPointerLeave = () => {
      ptrRef.current.active = false;
      ptrRef.current.vx = 0;
      ptrRef.current.vy = 0;
      wake();
    };

    scope.addEventListener("pointermove", onPointerMove, { passive: true });
    scope.addEventListener("pointerleave", onPointerLeave);
    return () => {
      scope.removeEventListener("pointermove", onPointerMove);
      scope.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [wake]);

  return (
    <h1
      id="hero-title"
      ref={headingRef}
      onClick={(e) => triggerClickBurst(e.clientX, e.clientY)}
      className={`${styles.heroTitle} ${particlesReady ? styles.heroTitleParticles : ""}`}
    >
      <span ref={line1Ref} className={styles.heroLine}>
        Big files.
      </span>
      <br />
      <span ref={line2Ref} className={styles.heroLine}>
        Small effort.
      </span>
      <br />
      <span ref={line3Ref} className={styles.heroAccent}>
        Just share.
      </span>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={styles.heroParticleCanvas}
      />
    </h1>
  );
}
