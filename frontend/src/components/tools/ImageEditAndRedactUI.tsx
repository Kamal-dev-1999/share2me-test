"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCw, FlipHorizontal, EyeOff, Monitor, Download, RefreshCw, Undo2 } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome, ToolDropZone } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";
import { loadToolOutput } from "@/lib/toolOutputStore";

interface RedactBox {
  x: number;
  y: number;
  w: number;
  h: number;
  mode: "pixelate" | "blur" | "black";
}

const GRADIENTS = [
  "linear-gradient(135deg, #6366f1 0%, #a855f7 50%, #ec4899 100%)",
  "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
  "linear-gradient(135deg, #10b981 0%, #059669 100%)",
  "linear-gradient(135deg, #f97316 0%, #db2777 100%)",
  "linear-gradient(135deg, #111827 0%, #374151 100%)",
];

export function ImageEditAndRedactUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const initialTab = (tool.preset?.tab as string) || "adjust";

  const [file, setFile] = useState<File | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);

  // Photo Editor state
  const [tab, setTab] = useState(initialTab);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [filterPreset, setFilterPreset] = useState<"none" | "grayscale" | "sepia" | "invert" | "duotone" | "vignette" | "sketch">("none");
  const [cropRatio, setCropRatio] = useState<"full" | "1:1" | "16:9" | "4:5" | "circle">("full");
  const [topMeme, setTopMeme] = useState("");
  const [bottomMeme, setBottomMeme] = useState("");

  // Redact state
  const [boxes, setBoxes] = useState<RedactBox[]>([]);
  const [redactMode, setRedactMode] = useState<"pixelate" | "blur" | "black">("pixelate");
  const [drawingBox, setDrawingBox] = useState<RedactBox | null>(null);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);

  // Screenshot Studio state
  const [frameType, setFrameType] = useState<"macos" | "windows" | "browser" | "phone" | "none">("macos");
  const [bgIndex, setBgIndex] = useState(0);
  const [paddingPx, setPaddingPx] = useState(64);
  const [cornerRadius, setCornerRadius] = useState(16);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("source") === "tool") {
      loadToolOutput().then((f) => { if (f && f.type.startsWith("image/")) onPickFile(f); }).catch(() => {});
    }
  }, []);

  const onPickFile = (f: File) => {
    setFile(f);
    setOutput(null);
    setBoxes([]);
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      setImgEl(img);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  // Render active studio preview onto canvas
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgEl) return;
    const ctx = c.getContext("2d")!;

    if (engine === "screenshot-studio") {
      const iw = Math.min(1280, imgEl.width);
      const ih = Math.round((imgEl.height * iw) / imgEl.width);
      const barH = frameType === "macos" || frameType === "windows" ? 38 : frameType === "browser" ? 44 : 0;
      const totalW = iw + paddingPx * 2;
      const totalH = ih + barH + paddingPx * 2;
      c.width = totalW;
      c.height = totalH;

      const grad = ctx.createLinearGradient(0, 0, totalW, totalH);
      const stops = [
        ["#6366f1", "#ec4899"],
        ["#0ea5e9", "#2563eb"],
        ["#10b981", "#047857"],
        ["#f97316", "#db2777"],
        ["#111827", "#374151"],
      ][bgIndex];
      grad.addColorStop(0, stops[0]);
      grad.addColorStop(1, stops[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, totalW, totalH);

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 18;
      ctx.beginPath();
      ctx.roundRect(paddingPx, paddingPx, iw, ih + barH, cornerRadius);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(paddingPx, paddingPx, iw, ih + barH, cornerRadius);
      ctx.clip();

      if (barH > 0) {
        ctx.fillStyle = frameType === "windows" ? "#f3f4f6" : "#1f2937";
        ctx.fillRect(paddingPx, paddingPx, iw, barH);
        if (frameType === "macos") {
          ["#ef4444", "#f59e0b", "#22c55e"].forEach((col, i) => {
            ctx.beginPath();
            ctx.arc(paddingPx + 20 + i * 18, paddingPx + barH / 2, 6, 0, Math.PI * 2);
            ctx.fillStyle = col;
            ctx.fill();
          });
        } else if (frameType === "browser") {
          ctx.fillStyle = "rgba(255,255,255,0.14)";
          ctx.beginPath();
          ctx.roundRect(paddingPx + 70, paddingPx + 10, iw - 140, 24, 12);
          ctx.fill();
        }
      }
      ctx.drawImage(imgEl, paddingPx, paddingPx + barH, iw, ih);
      ctx.restore();
      return;
    }

    if (engine === "image-redact") {
      c.width = imgEl.width;
      c.height = imgEl.height;
      ctx.drawImage(imgEl, 0, 0);
      const all = drawingBox ? [...boxes, drawingBox] : boxes;
      for (const box of all) {
        const bx = Math.max(0, Math.min(box.x, box.x + box.w));
        const by = Math.max(0, Math.min(box.y, box.y + box.h));
        const bw = Math.abs(box.w), bh = Math.abs(box.h);
        if (bw < 3 || bh < 3) continue;
        if (box.mode === "black") {
          ctx.fillStyle = "#000000";
          ctx.fillRect(bx, by, bw, bh);
        } else if (box.mode === "blur") {
          ctx.save();
          ctx.beginPath();
          ctx.rect(bx, by, bw, bh);
          ctx.clip();
          ctx.filter = "blur(14px)";
          ctx.drawImage(imgEl, 0, 0);
          ctx.restore();
        } else {
          const step = Math.max(8, Math.round(Math.min(bw, bh) / 6));
          const patch = ctx.getImageData(bx, by, Math.min(bw, c.width - bx), Math.min(bh, c.height - by));
          for (let py = 0; py < patch.height; py += step) {
            for (let px = 0; px < patch.width; px += step) {
              const i = (py * patch.width + px) * 4;
              ctx.fillStyle = `rgb(${patch.data[i]},${patch.data[i + 1]},${patch.data[i + 2]})`;
              ctx.fillRect(bx + px, by + py, step, step);
            }
          }
        }
      }
      return;
    }

    // PHOTO EDITOR
    const swapped = rotateDeg % 180 !== 0;
    const baseW = swapped ? imgEl.height : imgEl.width;
    const baseH = swapped ? imgEl.width : imgEl.height;

    let cw = baseW, ch = baseH;
    if (cropRatio === "1:1" || cropRatio === "circle") { cw = ch = Math.min(baseW, baseH); }
    else if (cropRatio === "16:9") { ch = Math.min(baseH, Math.round((baseW * 9) / 16)); cw = Math.round((ch * 16) / 9); }
    else if (cropRatio === "4:5") { cw = Math.min(baseW, Math.round((baseH * 4) / 5)); ch = Math.round((cw * 5) / 4); }

    c.width = cw;
    c.height = ch;
    ctx.clearRect(0, 0, cw, ch);
    ctx.save();
    if (cropRatio === "circle") {
      ctx.beginPath();
      ctx.arc(cw / 2, ch / 2, cw / 2, 0, Math.PI * 2);
      ctx.clip();
    }
    const fExtra =
      filterPreset === "grayscale" ? " grayscale(1)" :
      filterPreset === "sepia" ? " sepia(0.9)" :
      filterPreset === "invert" ? " invert(1)" :
      filterPreset === "duotone" ? " grayscale(1) contrast(1.3)" : "";
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)${fExtra}`;
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((rotateDeg * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, 1);
    ctx.drawImage(imgEl, -imgEl.width / 2, -imgEl.height / 2);
    ctx.restore();

    if (filterPreset === "duotone") {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(99, 102, 241, 0.35)";
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    } else if (filterPreset === "vignette") {
      const vg = ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.25, cw / 2, ch / 2, cw * 0.7);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.68)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, cw, ch);
    }

    if (topMeme.trim() || bottomMeme.trim()) {
      const fs = Math.max(24, Math.round(cw / 14));
      ctx.font = `900 ${fs}px Impact, Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.max(3, fs / 8);
      if (topMeme.trim()) {
        ctx.strokeText(topMeme.toUpperCase(), cw / 2, fs + 16);
        ctx.fillText(topMeme.toUpperCase(), cw / 2, fs + 16);
      }
      if (bottomMeme.trim()) {
        ctx.strokeText(bottomMeme.toUpperCase(), cw / 2, ch - 22);
        ctx.fillText(bottomMeme.toUpperCase(), cw / 2, ch - 22);
      }
    }
  }, [imgEl, engine, rotateDeg, flipH, brightness, contrast, saturation, filterPreset, cropRatio, topMeme, bottomMeme, boxes, drawingBox, frameType, bgIndex, paddingPx, cornerRadius]);

  const toCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const exportCanvas = () => {
    if (!canvasRef.current || !file) return;
    canvasRef.current.toBlob((blob) => {
      if (blob) {
        setOutput({
          blob,
          filename: `${engine}-${file.name.replace(/\.\w+$/, "")}.png`,
          mimeType: "image/png",
          inputBytes: file.size,
          outputBytes: blob.size,
        });
      }
    }, "image/png");
  };

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-5">
        {output ? (
          <ActionPanel output={output} onReset={() => { setOutput(null); setFile(null); setImgEl(null); }} />
        ) : !imgEl ? (
          <ToolDropZone accept="image/*" label="Drop photo or screenshot here" sublabel="All pixel editing happens locally on Canvas" onFile={onPickFile} />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
              {engine === "photo-editor" && (
                <div className="flex flex-wrap gap-2">
                  {(["adjust", "crop", "effects", "text"] as const).map((t) => (
                    <button key={t} onClick={() => setTab(t)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize ${tab === t ? "bg-ink text-white" : "bg-white border"}`}>{t}</button>
                  ))}
                </div>
              )}
              {engine === "image-redact" && (
                <div className="flex flex-wrap gap-2 items-center">
                  {(["pixelate", "blur", "black"] as const).map((m) => (
                    <button key={m} onClick={() => setRedactMode(m)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize ${redactMode === m ? "bg-ink text-white" : "bg-white border"}`}>
                      <EyeOff className="w-3.5 h-3.5 inline mr-1" /> {m}
                    </button>
                  ))}
                  <button disabled={boxes.length === 0} onClick={() => setBoxes((b) => b.slice(0, -1))} className="btn-brutalist-ghost text-xs py-1.5 px-3 disabled:opacity-40"><Undo2 className="w-3.5 h-3.5" /> Undo</button>
                </div>
              )}
              {engine === "screenshot-studio" && (
                <div className="flex flex-wrap gap-2 items-center">
                  {(["macos", "windows", "browser", "none"] as const).map((f) => (
                    <button key={f} onClick={() => setFrameType(f)} className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize ${frameType === f ? "bg-ink text-white" : "bg-white border"}`}><Monitor className="w-3 h-3 inline mr-1" />{f}</button>
                  ))}
                  <div className="flex gap-1.5 ml-2">
                    {GRADIENTS.map((g, i) => (
                      <button key={i} onClick={() => setBgIndex(i)} className={`w-6 h-6 rounded-full border-2 ${bgIndex === i ? "border-black scale-110" : "border-white"}`} style={{ background: g }} aria-label={`Gradient ${i + 1}`} />
                    ))}
                  </div>
                </div>
              )}
              <button onClick={() => { setFile(null); setImgEl(null); }} className="btn-brutalist-ghost text-xs py-1.5 px-3"><RefreshCw className="w-3.5 h-3.5" /> New Image</button>
            </div>

            {/* TOOL-SPECIFIC CONTROLS */}
            {engine === "photo-editor" && tab === "adjust" && (
              <div className="grid sm:grid-cols-3 gap-4">
                <label className="text-xs font-bold">Brightness ({brightness}%) <input type="range" min="40" max="180" value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-[#111]" /></label>
                <label className="text-xs font-bold">Contrast ({contrast}%) <input type="range" min="40" max="180" value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-[#111]" /></label>
                <label className="text-xs font-bold">Saturation ({saturation}%) <input type="range" min="0" max="200" value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} className="w-full accent-[#111]" /></label>
              </div>
            )}
            {engine === "photo-editor" && tab === "crop" && (
              <div className="flex flex-wrap gap-2 items-center">
                {(["full", "1:1", "16:9", "4:5", "circle"] as const).map((r) => (
                  <button key={r} onClick={() => setCropRatio(r)} className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase ${cropRatio === r ? "bg-ink text-white" : "bg-white border"}`}>{r}</button>
                ))}
                <button onClick={() => setRotateDeg((d) => (d + 90) % 360)} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border flex items-center gap-1"><RotateCw className="w-3.5 h-3.5" /> Rotate 90°</button>
                <button onClick={() => setFlipH((f) => !f)} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border flex items-center gap-1"><FlipHorizontal className="w-3.5 h-3.5" /> Flip</button>
              </div>
            )}
            {engine === "photo-editor" && tab === "effects" && (
              <div className="flex flex-wrap gap-2">
                {(["none", "grayscale", "sepia", "invert", "duotone", "vignette"] as const).map((fx) => (
                  <button key={fx} onClick={() => setFilterPreset(fx)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize ${filterPreset === fx ? "bg-ink text-white" : "bg-white border"}`}>{fx}</button>
                ))}
              </div>
            )}
            {engine === "photo-editor" && tab === "text" && (
              <div className="grid sm:grid-cols-2 gap-3">
                <input value={topMeme} onChange={(e) => setTopMeme(e.target.value)} placeholder="Top Meme / Header Text" className="h-10 px-3 bg-white border rounded-xl text-sm" />
                <input value={bottomMeme} onChange={(e) => setBottomMeme(e.target.value)} placeholder="Bottom Meme / Caption Text" className="h-10 px-3 bg-white border rounded-xl text-sm" />
              </div>
            )}
            {engine === "screenshot-studio" && (
              <div className="flex flex-wrap gap-5 items-center">
                <label className="text-xs font-bold">Padding ({paddingPx}px) <input type="range" min="16" max="140" value={paddingPx} onChange={(e) => setPaddingPx(Number(e.target.value))} className="ml-2 accent-[#111]" /></label>
                <label className="text-xs font-bold">Corners ({cornerRadius}px) <input type="range" min="0" max="32" value={cornerRadius} onChange={(e) => setCornerRadius(Number(e.target.value))} className="ml-2 accent-[#111]" /></label>
              </div>
            )}
            {engine === "image-redact" && (
              <p className="text-xs text-on-surface-variant font-medium">Drag rectangles directly across the image below to censor faces, numbers, or secrets.</p>
            )}

            <div className="p-3 bg-surface-container border border-hairline rounded-2xl overflow-auto max-h-[540px] flex justify-center">
              <canvas
                ref={canvasRef}
                onMouseDown={(e) => {
                  if (engine !== "image-redact") return;
                  const pt = toCanvasPoint(e);
                  startPtRef.current = pt;
                  setDrawingBox({ x: pt.x, y: pt.y, w: 0, h: 0, mode: redactMode });
                }}
                onMouseMove={(e) => {
                  if (engine !== "image-redact" || !startPtRef.current) return;
                  const pt = toCanvasPoint(e);
                  setDrawingBox({ x: startPtRef.current.x, y: startPtRef.current.y, w: pt.x - startPtRef.current.x, h: pt.y - startPtRef.current.y, mode: redactMode });
                }}
                onMouseUp={() => {
                  if (engine !== "image-redact" || !drawingBox) return;
                  if (Math.abs(drawingBox.w) > 4 && Math.abs(drawingBox.h) > 4) setBoxes((b) => [...b, drawingBox]);
                  startPtRef.current = null;
                  setDrawingBox(null);
                }}
                className={`max-w-full max-h-[500px] object-contain rounded-lg ${engine === "image-redact" ? "cursor-crosshair" : ""}`}
              />
            </div>

            <button onClick={exportCanvas} className="btn-brutalist"><Download className="w-4 h-4" /> Export PNG &amp; Share</button>
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
