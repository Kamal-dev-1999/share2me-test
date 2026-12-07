"use client";

import { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { Minimize2, RefreshCw, Columns2, Film, Droplet, Grid2x2 } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome, ToolDropZone } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";
import { loadToolOutput } from "@/lib/toolOutputStore";

function formatBytes(b: number) {
  if (!b) return "0 B";
  const k = 1024;
  const i = Math.floor(Math.log(b) / Math.log(k));
  return `${(b / Math.pow(k, i)).toFixed(1)} ${["B", "KB", "MB", "GB"][i]}`;
}

export function ImageOptimizeUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const mode = (tool.preset?.mode as string) || "compress";

  const [files, setFiles] = useState<File[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);

  // Optimize / Convert / Resize / Watermark options
  const [quality, setQuality] = useState(0.8);
  const [format, setFormat] = useState((tool.preset?.format as string) || (mode === "compress" ? "image/jpeg" : "image/webp"));
  const [maxWidth, setMaxWidth] = useState<string>("");
  const [maxHeight, setMaxHeight] = useState<string>("");
  const [percentScale, setPercentScale] = useState(100);
  const [jpgBg, setJpgBg] = useState("#ffffff");
  const [wmText, setWmText] = useState("SHARE2ME.IN");
  const wmOpacity = 0.35;

  // Live preview estimate for single compress
  const [estSize, setEstSize] = useState<number | null>(null);
  const [origDims, setOrigDims] = useState<{ w: number; h: number } | null>(null);

  // Combine / Split options
  const [combineDir, setCombineDir] = useState<"vertical" | "horizontal" | "grid">("vertical");
  const [combineGap, setCombineGap] = useState(12);
  const [splitRows, setSplitRows] = useState(3);
  const [splitCols, setSplitCols] = useState(3);

  // Compare options
  const [sliderPos, setSliderPos] = useState(50);

  // GIF Maker options
  const [gifFps, setGifFps] = useState(4);
  const [gifWidth, setGifWidth] = useState(640);

  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanupUrls = (list: string[]) => list.forEach((u) => URL.revokeObjectURL(u));

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("source") === "tool") {
      loadToolOutput().then((f) => {
        if (f && f.type.startsWith("image/")) onSelectFiles([f]);
      }).catch(() => {});
    }
    return () => {
      cleanupUrls(urls);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    cleanupUrls(urls);
    setFiles([]);
    setUrls([]);
    setOutput(null);
    setEstSize(null);
    setOrigDims(null);
  };

  const onSelectFiles = (incoming: File[]) => {
    const valid = incoming.filter((f) => f.type.startsWith("image/"));
    if (valid.length === 0) return;
    cleanupUrls(urls);
    const nextUrls = valid.map((f) => URL.createObjectURL(f));
    setFiles(valid);
    setUrls(nextUrls);
    setOutput(null);

    const img = new Image();
    img.onload = () => {
      setOrigDims({ w: img.width, h: img.height });
      if (mode === "convert" || mode === "resize" || mode === "compress" || mode === "batch" || mode === "watermark") {
        // Default target format carefully
      }
    };
    img.src = nextUrls[0];
  };

  // Live size preview for single-image optimize
  useEffect(() => {
    if (engine !== "image-optimize" || files.length !== 1 || !urls[0]) return;
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(async () => {
      try {
        const blob = await processSingleImage(files[0]);
        setEstSize(blob.size);
      } catch {}
    }, 150);
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quality, format, maxWidth, maxHeight, percentScale, jpgBg, wmText, wmOpacity, files, mode]);

  const processSingleImage = async (file: File): Promise<Blob> => {
    const bmp = await createImageBitmap(file);
    let tw = bmp.width;
    let th = bmp.height;

    if (mode === "resize" || maxWidth || maxHeight || percentScale !== 100) {
      if (maxWidth || maxHeight) {
        const mw = parseInt(maxWidth, 10) || 0;
        const mh = parseInt(maxHeight, 10) || 0;
        if (mw && mh) { tw = mw; th = mh; }
        else if (mw) { th = Math.round((bmp.height * mw) / bmp.width); tw = mw; }
        else if (mh) { tw = Math.round((bmp.width * mh) / bmp.height); th = mh; }
      } else if (percentScale !== 100) {
        tw = Math.max(1, Math.round((bmp.width * percentScale) / 100));
        th = Math.max(1, Math.round((bmp.height * percentScale) / 100));
      }
    }

    const c = document.createElement("canvas");
    c.width = tw;
    c.height = th;
    const ctx = c.getContext("2d")!;
    if (format === "image/jpeg" || format === "image/bmp") {
      ctx.fillStyle = jpgBg;
      ctx.fillRect(0, 0, tw, th);
    }
    ctx.drawImage(bmp, 0, 0, tw, th);
    bmp.close();

    if (mode === "watermark" && wmText.trim()) {
      ctx.save();
      ctx.globalAlpha = wmOpacity;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      const fs = Math.max(18, Math.round(tw / 18));
      ctx.font = `bold ${fs}px Inter, sans-serif`;
      ctx.lineWidth = Math.max(2, fs / 12);
      ctx.translate(tw / 2, th / 2);
      ctx.rotate(-Math.PI / 6);
      ctx.textAlign = "center";
      ctx.strokeText(wmText, 0, 0);
      ctx.fillText(wmText, 0, 0);
      ctx.restore();
    }

    const blob = await new Promise<Blob>((res, rej) => {
      c.toBlob((b) => (b ? res(b) : rej(new Error("Browser failed to encode this image format."))), format, quality);
    });
    c.width = 0;
    c.height = 0;
    return blob;
  };

  const runOptimize = async () => {
    if (files.length === 0) return;
    setBusy(true);
    try {
      const extMap: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
      const ext = extMap[format] || "png";
      if (files.length === 1) {
        const blob = await processSingleImage(files[0]);
        const stem = files[0].name.replace(/\.[^.]+$/, "");
        setOutput({ blob, filename: `${stem}.${ext}`, mimeType: blob.type || format, inputBytes: files[0].size, outputBytes: blob.size });
      } else {
        const zip = new JSZip();
        let totalIn = 0;
        for (let i = 0; i < files.length; i++) {
          totalIn += files[i].size;
          const b = await processSingleImage(files[i]);
          const stem = files[i].name.replace(/\.[^.]+$/, "");
          zip.file(`${stem}.${ext}`, b);
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        setOutput({ blob: zipBlob, filename: `processed-images-${files.length}.zip`, mimeType: "application/zip", inputBytes: totalIn, outputBytes: zipBlob.size });
      }
    } finally {
      setBusy(false);
    }
  };

  const runCombineOrSplit = async () => {
    if (files.length === 0) return;
    setBusy(true);
    try {
      if (mode === "split") {
        const bmp = await createImageBitmap(files[0]);
        const tw = Math.floor(bmp.width / splitCols);
        const th = Math.floor(bmp.height / splitRows);
        const zip = new JSZip();
        for (let r = 0; r < splitRows; r++) {
          for (let col = 0; col < splitCols; col++) {
            const c = document.createElement("canvas");
            c.width = tw;
            c.height = th;
            c.getContext("2d")!.drawImage(bmp, col * tw, r * th, tw, th, 0, 0, tw, th);
            const b = await new Promise<Blob>((res) => c.toBlob((bl) => res(bl!), "image/png"));
            zip.file(`tile-r${r + 1}-c${col + 1}.png`, b);
            c.width = 0;
            c.height = 0;
          }
        }
        bmp.close();
        const zipBlob = await zip.generateAsync({ type: "blob" });
        setOutput({ blob: zipBlob, filename: `split-grid-${splitRows}x${splitCols}.zip`, mimeType: "application/zip", inputBytes: files[0].size, outputBytes: zipBlob.size });
        return;
      }

      const bmps = await Promise.all(files.map((f) => createImageBitmap(f)));
      const totalIn = files.reduce((s, f) => s + f.size, 0);
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d")!;

      if (combineDir === "vertical") {
        const w = Math.max(...bmps.map((b) => b.width));
        const heights = bmps.map((b) => Math.round((b.height * w) / b.width));
        c.width = w;
        c.height = heights.reduce((a, b) => a + b, 0) + combineGap * Math.max(0, bmps.length - 1);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        let y = 0;
        bmps.forEach((b, idx) => {
          ctx.drawImage(b, 0, y, w, heights[idx]);
          y += heights[idx] + combineGap;
          b.close();
        });
      } else if (combineDir === "horizontal") {
        const h = Math.max(...bmps.map((b) => b.height));
        const widths = bmps.map((b) => Math.round((b.width * h) / b.height));
        c.width = widths.reduce((a, b) => a + b, 0) + combineGap * Math.max(0, bmps.length - 1);
        c.height = h;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        let x = 0;
        bmps.forEach((b, idx) => {
          ctx.drawImage(b, x, 0, widths[idx], h);
          x += widths[idx] + combineGap;
          b.close();
        });
      } else {
        const cols = Math.ceil(Math.sqrt(bmps.length));
        const rows = Math.ceil(bmps.length / cols);
        const cell = 420;
        c.width = cols * cell + (cols + 1) * combineGap;
        c.height = rows * cell + (rows + 1) * combineGap;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        bmps.forEach((b, idx) => {
          const r = Math.floor(idx / cols), col = idx % cols;
          const s = Math.min(cell / b.width, cell / b.height);
          const dw = b.width * s, dh = b.height * s;
          ctx.drawImage(b, combineGap + col * (cell + combineGap) + (cell - dw) / 2, combineGap + r * (cell + combineGap) + (cell - dh) / 2, dw, dh);
          b.close();
        });
      }

      const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/png"));
      c.width = 0;
      c.height = 0;
      setOutput({ blob, filename: "combined-image.png", mimeType: "image/png", inputBytes: totalIn, outputBytes: blob.size });
    } finally {
      setBusy(false);
    }
  };

  const runGifMaker = async () => {
    if (files.length < 2) return;
    setBusy(true);
    try {
      const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
      const firstBmp = await createImageBitmap(files[0]);
      const w = Math.min(gifWidth, firstBmp.width);
      const h = Math.round((firstBmp.height * w) / firstBmp.width);
      firstBmp.close();

      const gif = GIFEncoder();
      const delayMs = Math.round(1000 / Math.max(1, gifFps));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;

      let totalIn = 0;
      for (const f of files) {
        totalIn += f.size;
        const bmp = await createImageBitmap(f);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        const s = Math.min(w / bmp.width, h / bmp.height);
        const dw = bmp.width * s, dh = bmp.height * s;
        ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh);
        bmp.close();

        const data = ctx.getImageData(0, 0, w, h).data;
        const palette = quantize(data, 256);
        const index = applyPalette(data, palette);
        gif.writeFrame(index, w, h, { palette, delay: delayMs });
      }
      c.width = 0;
      c.height = 0;
      gif.finish();
      const bytes = gif.bytes();
      const blob = new Blob([bytes as BlobPart], { type: "image/gif" });
      setOutput({ blob, filename: "animated.gif", mimeType: "image/gif", inputBytes: totalIn, outputBytes: blob.size });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-6">
        {output ? (
          <ActionPanel output={output} onReset={reset} />
        ) : files.length === 0 ? (
          <ToolDropZone
            multiple={engine !== "image-optimize" || files.length === 0}
            accept="image/*"
            label={
              engine === "image-compare" ? "Select 2 images to compare"
              : engine === "gif-maker" ? "Drop 2+ images in frame order"
              : "Drop one or many images here"
            }
            sublabel="Supports JPG, PNG, WebP, AVIF, BMP — processed locally"
            onFilesSelected={onSelectFiles}
          />
        ) : engine === "image-compare" ? (
          <div className="space-y-4">
            {files.length < 2 ? (
              <div className="space-y-3">
                <p className="text-sm font-semibold">First image loaded ({files[0].name}). Pick second image:</p>
                <ToolDropZone accept="image/*" label="Drop comparison image" onFile={(f) => {
                  const u = URL.createObjectURL(f);
                  setFiles((p) => [p[0], f]);
                  setUrls((p) => [p[0], u]);
                }} />
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold flex items-center gap-2"><Columns2 className="w-4 h-4" /> {files[0].name} vs {files[1].name}</span>
                  <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3"><RefreshCw className="w-3.5 h-3.5" /> Reset</button>
                </div>
                <div className="relative w-full max-w-3xl mx-auto h-[440px] rounded-2xl overflow-hidden border border-hairline bg-white select-none">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls[1] || ""} alt="After" className="absolute inset-0 w-full h-full object-contain" />
                  <div className="absolute inset-0 overflow-hidden" style={{ width: `${sliderPos}%` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={urls[0] || ""} alt="Before" className="w-full h-full object-contain max-w-none" style={{ width: "min(768px, 100vw)" }} />
                  </div>
                  <div className="absolute top-0 bottom-0 w-0.5 bg-ink" style={{ left: `${sliderPos}%` }} />
                </div>
                <input type="range" min="0" max="100" value={sliderPos} onChange={(e) => setSliderPos(Number(e.target.value))} className="w-full max-w-3xl mx-auto block accent-[#111]" />
              </>
            )}
          </div>
        ) : engine === "gif-maker" ? (
          <div className="space-y-5">
            <div className="flex justify-between items-center">
              <p className="text-sm font-bold">{files.length} frames loaded</p>
              <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3">Reset</button>
            </div>
            <div className="grid sm:grid-cols-2 gap-4 max-w-lg">
              <label className="text-xs font-bold block">Speed ({gifFps} FPS) <input type="range" min="1" max="15" value={gifFps} onChange={(e) => setGifFps(Number(e.target.value))} className="w-full mt-1 accent-[#111]" /></label>
              <label className="text-xs font-bold block">Max Width (px) <input type="number" min="120" max="1280" value={gifWidth} onChange={(e) => setGifWidth(Number(e.target.value))} className="w-full h-9 px-3 bg-white border rounded-lg mt-1" /></label>
            </div>
            <button disabled={busy || files.length < 2} onClick={runGifMaker} className="btn-brutalist">
              <Film className="w-4 h-4" /> {busy ? "Encoding GIF…" : "Generate Animated GIF"}
            </button>
          </div>
        ) : engine === "image-combine" ? (
          <div className="space-y-5">
            <div className="flex justify-between items-center">
              <p className="text-sm font-bold">{mode === "split" ? files[0].name : `${files.length} images selected`}</p>
              <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3">Reset</button>
            </div>
            {mode === "split" ? (
              <div className="grid grid-cols-2 gap-4 max-w-sm">
                <label className="text-xs font-bold">Rows <input type="number" min="1" max="10" value={splitRows} onChange={(e) => setSplitRows(Number(e.target.value))} className="w-full h-10 px-3 bg-white border rounded-xl mt-1" /></label>
                <label className="text-xs font-bold">Columns <input type="number" min="1" max="10" value={splitCols} onChange={(e) => setSplitCols(Number(e.target.value))} className="w-full h-10 px-3 bg-white border rounded-xl mt-1" /></label>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3 items-center">
                {(["vertical", "horizontal", "grid"] as const).map((d) => (
                  <button key={d} onClick={() => setCombineDir(d)} className={`px-3.5 py-2 rounded-xl text-xs font-bold capitalize ${combineDir === d ? "bg-ink text-white" : "bg-white border"}`}>{d}</button>
                ))}
                <label className="text-xs font-bold ml-2">Gap px <input type="number" min="0" max="60" value={combineGap} onChange={(e) => setCombineGap(Number(e.target.value))} className="w-16 h-9 px-2 bg-white border rounded-lg ml-1" /></label>
              </div>
            )}
            <button disabled={busy} onClick={runCombineOrSplit} className="btn-brutalist">
              <Grid2x2 className="w-4 h-4" /> {busy ? "Processing…" : mode === "split" ? "Slice & Export ZIP" : "Combine Images & Share"}
            </button>
          </div>
        ) : (
          /* IMAGE OPTIMIZE / CONVERT / RESIZE / BATCH / WATERMARK */
          <div className="space-y-5">
            <div className="flex justify-between items-center border-b border-hairline pb-4 flex-wrap gap-3">
              <div>
                <p className="text-sm font-bold">{files.length === 1 ? files[0].name : `${files.length} images selected (Batch Mode → ZIP)`}</p>
                {origDims && files.length === 1 && (
                  <p className="text-xs text-on-surface-variant">
                    {origDims.w}×{origDims.h} px · Original: {formatBytes(files[0].size)}
                    {estSize !== null && <strong className="text-emerald-700 ml-2">→ Estimated: {formatBytes(estSize)}</strong>}
                  </p>
                )}
              </div>
              <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3"><RefreshCw className="w-3.5 h-3.5" /> Reset</button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-bold block mb-1">Output Format</label>
                <select value={format} onChange={(e) => setFormat(e.target.value)} className="w-full h-10 px-3 bg-white border border-hairline rounded-xl text-sm">
                  <option value="image/webp">WebP (Smallest modern web)</option>
                  <option value="image/jpeg">JPEG (Photos)</option>
                  <option value="image/png">PNG (Lossless / Transparent)</option>
                  <option value="image/avif">AVIF (Experimental browser support)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Quality ({Math.round(quality * 100)}%)</label>
                <input type="range" min="0.1" max="1" step="0.05" value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full mt-2 accent-[#111]" />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Scale % ({percentScale}%)</label>
                <input type="range" min="10" max="200" step="5" value={percentScale} onChange={(e) => setPercentScale(Number(e.target.value))} className="w-full mt-2 accent-[#111]" />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Max Width (px, optional)</label>
                <input type="number" value={maxWidth} onChange={(e) => setMaxWidth(e.target.value)} placeholder="Auto" className="w-full h-10 px-3 bg-white border border-hairline rounded-xl text-sm" />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Max Height (px, optional)</label>
                <input type="number" value={maxHeight} onChange={(e) => setMaxHeight(e.target.value)} placeholder="Auto" className="w-full h-10 px-3 bg-white border border-hairline rounded-xl text-sm" />
              </div>

              {mode === "watermark" && (
                <div>
                  <label className="text-xs font-bold block mb-1"><Droplet className="w-3.5 h-3.5 inline mr-1" />Watermark Text</label>
                  <input value={wmText} onChange={(e) => setWmText(e.target.value)} className="w-full h-10 px-3 bg-white border border-hairline rounded-xl text-sm" />
                </div>
              )}

              {format === "image/jpeg" && (
                <label className="text-xs font-bold flex items-center gap-2 pt-4">
                  Transparent Fill <input type="color" value={jpgBg} onChange={(e) => setJpgBg(e.target.value)} />
                </label>
              )}
            </div>

            <button disabled={busy} onClick={runOptimize} className="btn-brutalist">
              <Minimize2 className="w-4 h-4" />
              {busy ? "Processing…" : files.length > 1 ? `Process ${files.length} Images → ZIP` : "Export Optimized Image & Share"}
            </button>
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
