"use client";

import { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { RefreshCw, Copy, Check, EyeOff, Download, Palette } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome, ToolDropZone } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";
import { loadToolOutput } from "@/lib/toolOutputStore";

// Pure-JS lossless metadata stripper for JPEG (removes APP1..APP14 EXIF/XMP/IPTC except APP0 JFIF & APP2 ICC if desired, or removes APP1/COM/APP13)
function stripJpegMetadata(bytes: Uint8Array): { clean: Uint8Array; removedSegments: string[] } {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return { clean: bytes, removedSegments: [] };
  const chunks: Uint8Array[] = [bytes.slice(0, 2)]; // SOI
  const removed: string[] = [];
  let i = 2;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) break;
    const marker = bytes[i + 1];
    if (marker === 0xda) {
      // SOS — remainder up to EOI is scan entropy data
      chunks.push(bytes.slice(i));
      break;
    }
    if (marker === 0xd9) {
      chunks.push(bytes.slice(i, i + 2));
      break;
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      chunks.push(bytes.slice(i, i + 2));
      i += 2;
      continue;
    }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2 || i + 2 + len > bytes.length) break;
    // Strip APP1 (EXIF/XMP), APP13 (IPTC/Photoshop), APP12, COM (comments)
    if (marker === 0xe1 || marker === 0xed || marker === 0xec || marker === 0xfe) {
      removed.push(marker === 0xe1 ? "EXIF/XMP (APP1)" : marker === 0xed ? "IPTC (APP13)" : "Comment");
    } else {
      chunks.push(bytes.slice(i, i + 2 + len));
    }
    i += 2 + len;
  }
  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalLen);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return { clean: out, removedSegments: removed };
}

function stripPngMetadata(bytes: Uint8Array): { clean: Uint8Array; removedSegments: string[] } {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!sig.every((b, idx) => bytes[idx] === b)) return { clean: bytes, removedSegments: [] };
  const chunks: Uint8Array[] = [bytes.slice(0, 8)];
  const removed: string[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 8;
  while (i + 12 <= bytes.length) {
    const len = view.getUint32(i, false);
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    const totalChunk = 12 + len;
    if (i + totalChunk > bytes.length) break;
    if (["eXIf", "tEXt", "iTXt", "zTXt", "tIME"].includes(type)) {
      removed.push(type);
    } else {
      chunks.push(bytes.slice(i, i + totalChunk));
    }
    i += totalChunk;
    if (type === "IEND") break;
  }
  const out = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return { clean: out, removedSegments: removed };
}

function parseAsciiTagsFromBuffer(bytes: Uint8Array): { hasExif: boolean; hasGps: boolean; strings: string[] } {
  const txt = new TextDecoder("latin1").decode(bytes.slice(0, Math.min(bytes.length, 65536)));
  const hasExif = txt.includes("Exif\0\0") || txt.includes("http://ns.adobe.com/xap");
  const hasGps = txt.includes("GPS") || txt.includes("exif:GPS");
  const matches = txt.match(/[A-Za-z0-9][A-Za-z0-9 .:_-]{5,48}/g) || [];
  const filtered = Array.from(new Set(matches.filter((m) => !/^[0-9.]+$/.test(m)))).slice(0, 20);
  return { hasExif, hasGps, strings: filtered };
}

function buildIcoFromPngBuffers(pngBuffers: { size: number; data: Uint8Array }[]): Blob {
  const count = pngBuffers.length;
  const headerSize = 6 + count * 16;
  const totalBytes = headerSize + pngBuffers.reduce((s, p) => s + p.data.length, 0);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // ICO type
  view.setUint16(4, count, true);

  let dataOffset = headerSize;
  pngBuffers.forEach((p, idx) => {
    const dirOff = 6 + idx * 16;
    out[dirOff] = p.size >= 256 ? 0 : p.size;
    out[dirOff + 1] = p.size >= 256 ? 0 : p.size;
    out[dirOff + 2] = 0;
    out[dirOff + 3] = 0;
    view.setUint16(dirOff + 4, 1, true);
    view.setUint16(dirOff + 6, 32, true);
    view.setUint32(dirOff + 8, p.data.length, true);
    view.setUint32(dirOff + 12, dataOffset, true);
    out.set(p.data, dataOffset);
    dataOffset += p.data.length;
  });

  return new Blob([out], { type: "image/x-icon" });
}

export function ImageMetaAndExtractUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [copied, setCopied] = useState(false);

  // EXIF info
  const [exifInfo, setExifInfo] = useState<{ w: number; h: number; hasExif: boolean; hasGps: boolean; tags: string[] } | null>(null);

  // Palette Extractor
  const [palette, setPalette] = useState<string[]>([]);

  // Favicon
  const [faviconMode, setFaviconMode] = useState<"image" | "text">("image");
  const [emojiText, setEmojiText] = useState("S2");
  const [faviconBg, setFaviconBg] = useState("#111111");
  const [faviconFg, setFaviconFg] = useState("#ffffff");

  // Signature / Chroma Remover
  const [sigMode, setSigMode] = useState<"signature" | "solid" | "chroma">("signature");
  const [threshold, setThreshold] = useState(190);
  const [inkDarken, setInkDarken] = useState(true);
  const [chromaColor, setChromaColor] = useState<"green" | "blue" | "white">("green");
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);

  // ASCII / Placeholder
  const [asciiTab, setAsciiTab] = useState((tool.preset?.tab as string) || "ascii");
  const [asciiArt, setAsciiArt] = useState("");
  const [phW, setPhW] = useState(1200);
  const [phH, setPhH] = useState(630);
  const [phBg, setPhBg] = useState("#e2e8f0");
  const [phFg, setPhFg] = useState("#334155");
  const [phText, setPhText] = useState("1200 × 630");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("source") === "tool") {
      loadToolOutput().then((f) => { if (f && f.type.startsWith("image/")) onSelectImage(f); }).catch(() => {});
    }
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setOutput(null);
    setExifInfo(null);
    setPalette([]);
    setAsciiArt("");
  };

  const onSelectImage = async (f: File) => {
    reset();
    setFile(f);
    const url = URL.createObjectURL(f);
    setPreviewUrl(url);
    const buf = await f.arrayBuffer();
    const bytes = new Uint8Array(buf);

    const img = new Image();
    img.onload = () => {
      if (engine === "exif-studio") {
        const parsed = parseAsciiTagsFromBuffer(bytes);
        setExifInfo({ w: img.width, h: img.height, hasExif: parsed.hasExif, hasGps: parsed.hasGps, tags: parsed.strings });
        if (tool.preset?.autoStrip) {
          void runExifStrip(f, bytes);
        }
      } else if (engine === "color-extractor") {
        extractDominantColors(img);
      } else if (engine === "image-ascii") {
        generateAscii(img);
      }
    };
    img.src = url;
  };

  const runExifStrip = async (targetFile = file, rawBytes?: Uint8Array) => {
    if (!targetFile) return;
    const bytes = rawBytes || new Uint8Array(await targetFile.arrayBuffer());
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
    let outBlob: Blob;

    if (isJpeg) {
      const { clean } = stripJpegMetadata(bytes);
      outBlob = new Blob([clean as BlobPart], { type: "image/jpeg" });
    } else if (isPng) {
      const { clean } = stripPngMetadata(bytes);
      outBlob = new Blob([clean as BlobPart], { type: "image/png" });
    } else {
      // Fallback: re-encode via canvas to strip WebP chunks cleanly
      const bmp = await createImageBitmap(targetFile);
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      bmp.close();
      outBlob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), targetFile.type || "image/png", 0.95));
      c.width = 0;
      c.height = 0;
    }

    setOutput({
      blob: outBlob,
      filename: `clean-${targetFile.name}`,
      mimeType: outBlob.type || targetFile.type,
      inputBytes: targetFile.size,
      outputBytes: outBlob.size,
    });
  };

  const extractDominantColors = (img: HTMLImageElement) => {
    const c = document.createElement("canvas");
    const scale = Math.min(1, 120 / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const qr = Math.round(data[i] / 24) * 24;
      const qg = Math.round(data[i + 1] / 24) * 24;
      const qb = Math.round(data[i + 2] / 24) * 24;
      const key = `${qr},${qg},${qb}`;
      const b = buckets.get(key) || { r: qr, g: qg, b: qb, count: 0 };
      b.count++;
      buckets.set(key, b);
    }
    const top = Array.from(buckets.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map((cObj) => `#${[cObj.r, cObj.g, cObj.b].map((v) => Math.min(255, v).toString(16).padStart(2, "0")).join("")}`);
    setPalette(top);
    c.width = 0;
    c.height = 0;
  };

  // Signature / Chroma Effect Live Preview
  useEffect(() => {
    if (engine !== "signature-extractor" || !previewUrl || !sigCanvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = sigCanvasRef.current;
      if (!c) return;
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (sigMode === "signature" || (sigMode === "chroma" && chromaColor === "white")) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum >= threshold) {
            d[i + 3] = 0;
          } else if (sigMode === "signature" && inkDarken) {
            d[i] = Math.round(r * 0.45);
            d[i + 1] = Math.round(g * 0.45);
            d[i + 2] = Math.round(b * 0.55);
          }
        } else if (sigMode === "solid") {
          const dist = Math.abs(r - d[0]) + Math.abs(g - d[1]) + Math.abs(b - d[2]);
          if (dist < (255 - threshold) * 1.4) d[i + 3] = 0;
        } else if (chromaColor === "green") {
          if (g > r + 25 && g > b + 25 && g > 70) d[i + 3] = 0;
        } else if (chromaColor === "blue") {
          if (b > r + 25 && b > g + 25 && b > 70) d[i + 3] = 0;
        }
      }
      ctx.putImageData(id, 0, 0);
    };
    img.src = previewUrl;
  }, [engine, previewUrl, sigMode, threshold, inkDarken, chromaColor]);

  const exportSignaturePng = () => {
    if (!sigCanvasRef.current || !file) return;
    sigCanvasRef.current.toBlob((blob) => {
      if (blob) {
        setOutput({ blob, filename: `transparent-${file.name.replace(/\.\w+$/, "")}.png`, mimeType: "image/png", inputBytes: file.size, outputBytes: blob.size });
      }
    }, "image/png");
  };

  const buildFaviconPack = async () => {
    let sourceImg: HTMLImageElement | null = null;
    if (faviconMode === "image" && previewUrl) {
      sourceImg = new Image();
      await new Promise<void>((res) => {
        sourceImg!.onload = () => res();
        sourceImg!.src = previewUrl;
      });
    }

    const renderSize = async (sz: number): Promise<Uint8Array> => {
      const c = document.createElement("canvas");
      c.width = sz;
      c.height = sz;
      const ctx = c.getContext("2d")!;
      if (sourceImg) {
        ctx.drawImage(sourceImg, 0, 0, sz, sz);
      } else {
        ctx.fillStyle = faviconBg;
        ctx.fillRect(0, 0, sz, sz);
        ctx.fillStyle = faviconFg;
        ctx.font = `bold ${Math.round(sz * 0.52)}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(emojiText || "S2", sz / 2, sz / 2 + sz * 0.03);
      }
      const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/png"));
      c.width = 0;
      c.height = 0;
      return new Uint8Array(await blob.arrayBuffer());
    };

    const [p16, p32, p48, p180, p192, p512] = await Promise.all([
      renderSize(16), renderSize(32), renderSize(48), renderSize(180), renderSize(192), renderSize(512),
    ]);
    const icoBlob = buildIcoFromPngBuffers([
      { size: 16, data: p16 },
      { size: 32, data: p32 },
      { size: 48, data: p48 },
    ]);

    const zip = new JSZip();
    zip.file("favicon.ico", icoBlob);
    zip.file("favicon-16x16.png", p16);
    zip.file("favicon-32x32.png", p32);
    zip.file("apple-touch-icon.png", p180);
    zip.file("android-chrome-192x192.png", p192);
    zip.file("android-chrome-512x512.png", p512);
    zip.file("site.webmanifest", JSON.stringify({
      name: "App",
      icons: [
        { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
        { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
      ],
    }, null, 2));
    const zipBlob = await zip.generateAsync({ type: "blob" });
    setOutput({ blob: zipBlob, filename: "favicon-pack.zip", mimeType: "application/zip", inputBytes: file?.size || zipBlob.size, outputBytes: zipBlob.size });
  };

  const generateAscii = (img: HTMLImageElement) => {
    const chars = "@%#*+=-:. ";
    const cols = 90;
    const rows = Math.max(10, Math.round((img.height / img.width) * cols * 0.48));
    const c = document.createElement("canvas");
    c.width = cols;
    c.height = rows;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, cols, rows);
    const d = ctx.getImageData(0, 0, cols, rows).data;
    let out = "";
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
        out += chars[Math.min(chars.length - 1, Math.floor(lum * (chars.length - 1)))];
      }
      out += "\n";
    }
    c.width = 0;
    c.height = 0;
    setAsciiArt(out);
  };

  const generatePlaceholder = () => {
    const c = document.createElement("canvas");
    c.width = Math.max(16, Math.min(4000, phW));
    c.height = Math.max(16, Math.min(4000, phH));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = phBg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = phFg;
    ctx.font = `bold ${Math.max(16, Math.round(Math.min(c.width, c.height) / 10))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(phText || `${c.width} × ${c.height}`, c.width / 2, c.height / 2);
    c.toBlob((blob) => {
      if (blob) {
        setOutput({ blob, filename: `placeholder-${c.width}x${c.height}.png`, mimeType: "image/png", inputBytes: blob.size, outputBytes: blob.size });
      }
      c.width = 0;
      c.height = 0;
    }, "image/png");
  };

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-6">
        {output ? (
          <ActionPanel output={output} onReset={reset} />
        ) : engine === "favicon-generator" ? (
          <div className="space-y-5">
            <div className="flex gap-2">
              <button onClick={() => setFaviconMode("image")} className={`px-4 py-2 rounded-xl text-xs font-bold ${faviconMode === "image" ? "bg-ink text-white" : "bg-white border border-hairline"}`}>From Logo Image</button>
              <button onClick={() => setFaviconMode("text")} className={`px-4 py-2 rounded-xl text-xs font-bold ${faviconMode === "text" ? "bg-ink text-white" : "bg-white border border-hairline"}`}>From Letter / Emoji</button>
            </div>
            {faviconMode === "image" ? (
              !file ? <ToolDropZone accept="image/*" label="Drop logo PNG / SVG / JPG" onFile={onSelectImage} /> : (
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {previewUrl && <img src={previewUrl} alt="Logo" className="w-16 h-16 rounded-xl border bg-white object-contain" />}
                  <button onClick={buildFaviconPack} className="btn-brutalist"><Download className="w-4 h-4" /> Build Favicon &amp; PWA Pack (.zip)</button>
                  <button onClick={reset} className="btn-brutalist-ghost">Change</button>
                </div>
              )
            ) : (
              <div className="space-y-4 max-w-md">
                <div className="flex gap-3">
                  <input value={emojiText} onChange={(e) => setEmojiText(e.target.value.slice(0, 3))} className="h-10 px-3 bg-white border border-hairline rounded-xl text-sm w-28" placeholder="Text/Emoji" />
                  <label className="text-xs font-semibold flex items-center gap-2">Bg <input type="color" value={faviconBg} onChange={(e) => setFaviconBg(e.target.value)} /></label>
                  <label className="text-xs font-semibold flex items-center gap-2">Text <input type="color" value={faviconFg} onChange={(e) => setFaviconFg(e.target.value)} /></label>
                </div>
                <button onClick={buildFaviconPack} className="btn-brutalist"><Download className="w-4 h-4" /> Build Favicon Pack (.zip)</button>
              </div>
            )}
          </div>
        ) : engine === "image-ascii" ? (
          <div className="space-y-5">
            <div className="flex gap-2 border-b border-hairline pb-4">
              <button onClick={() => setAsciiTab("ascii")} className={`px-4 py-2 rounded-xl text-xs font-bold ${asciiTab === "ascii" ? "bg-ink text-white" : "bg-white border border-hairline"}`}>Image to ASCII Art</button>
              <button onClick={() => setAsciiTab("placeholder")} className={`px-4 py-2 rounded-xl text-xs font-bold ${asciiTab === "placeholder" ? "bg-ink text-white" : "bg-white border border-hairline"}`}>Placeholder Image Maker</button>
            </div>
            {asciiTab === "ascii" ? (
              !file ? <ToolDropZone accept="image/*" label="Drop image for ASCII art" onFile={onSelectImage} /> : (
                <div className="space-y-3">
                  <pre className="p-4 bg-[#0f1015] text-emerald-300 text-[7px] leading-[7px] rounded-xl overflow-x-auto">{asciiArt}</pre>
                  <div className="flex gap-3">
                    <button onClick={() => { navigator.clipboard.writeText(asciiArt); setCopied(true); setTimeout(() => setCopied(false), 1600); }} className="btn-brutalist">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy ASCII</button>
                    <button onClick={reset} className="btn-brutalist-ghost">New Image</button>
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-4 max-w-lg">
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="text-xs font-bold block mb-1">Width (px)</label><input type="number" value={phW} onChange={(e) => setPhW(Number(e.target.value))} className="w-full h-10 px-3 bg-white border rounded-xl text-sm" /></div>
                  <div><label className="text-xs font-bold block mb-1">Height (px)</label><input type="number" value={phH} onChange={(e) => setPhH(Number(e.target.value))} className="w-full h-10 px-3 bg-white border rounded-xl text-sm" /></div>
                </div>
                <input value={phText} onChange={(e) => setPhText(e.target.value)} placeholder="Label text" className="w-full h-10 px-3 bg-white border rounded-xl text-sm" />
                <div className="flex gap-4">
                  <label className="text-xs font-semibold flex items-center gap-2">Fill <input type="color" value={phBg} onChange={(e) => setPhBg(e.target.value)} /></label>
                  <label className="text-xs font-semibold flex items-center gap-2">Text <input type="color" value={phFg} onChange={(e) => setPhFg(e.target.value)} /></label>
                </div>
                <button onClick={generatePlaceholder} className="btn-brutalist">Generate PNG &amp; Share</button>
              </div>
            )}
          </div>
        ) : !file ? (
          <ToolDropZone accept="image/*" label="Drop an image to process" sublabel="Runs locally in your browser" onFile={onSelectImage} />
        ) : engine === "exif-studio" && exifInfo ? (
          <div className="space-y-5">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-bold text-base">{file.name}</h3>
                <p className="text-xs text-on-surface-variant">{exifInfo.w}×{exifInfo.h} px</p>
              </div>
              <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3"><RefreshCw className="w-3.5 h-3.5" /> Another Photo</button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className={`p-4 rounded-xl border ${exifInfo.hasExif ? "bg-amber-50 border-amber-200" : "bg-emerald-50 border-emerald-200"}`}>
                <p className="text-xs font-bold uppercase">Metadata Status</p>
                <p className="text-sm font-bold mt-1">{exifInfo.hasExif ? "EXIF / XMP Camera Tags Present" : "Clean — No EXIF/XMP block detected"}</p>
              </div>
              <div className={`p-4 rounded-xl border ${exifInfo.hasGps ? "bg-rose-50 border-rose-200 text-rose-900" : "bg-surface-container border-hairline"}`}>
                <p className="text-xs font-bold uppercase">GPS / Location Tags</p>
                <p className="text-sm font-bold mt-1">{exifInfo.hasGps ? "⚠ GPS Coordinates Detected!" : "No GPS marker string found"}</p>
              </div>
            </div>
            {exifInfo.tags.length > 0 && (
              <div className="p-4 bg-white border border-hairline rounded-xl max-h-48 overflow-y-auto text-xs font-mono space-y-1">
                {exifInfo.tags.map((t, i) => <div key={i} className="truncate">{t}</div>)}
              </div>
            )}
            <button onClick={() => runExifStrip()} className="btn-brutalist"><EyeOff className="w-4 h-4" /> Losslessly Strip All EXIF &amp; Metadata</button>
          </div>
        ) : engine === "color-extractor" ? (
          <div className="space-y-5">
            <div className="flex justify-between items-center">
              <span className="text-sm font-bold flex items-center gap-2"><Palette className="w-4 h-4" /> Extracted Palette ({palette.length} colors)</span>
              <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3">New Image</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {palette.map((hex) => (
                <button
                  key={hex}
                  onClick={() => { navigator.clipboard.writeText(hex); setCopied(true); setTimeout(() => setCopied(false), 1200); }}
                  className="p-3 bg-white border border-hairline rounded-xl text-left hover:border-ink transition-all"
                >
                  <div className="w-full h-14 rounded-lg border border-black/10 mb-2" style={{ backgroundColor: hex }} />
                  <p className="font-mono text-xs font-bold">{hex.toUpperCase()}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* SIGNATURE / CHROMA REMOVER */
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2 justify-between items-center">
              <div className="flex gap-2">
                <button onClick={() => setSigMode("signature")} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${sigMode === "signature" ? "bg-ink text-white" : "bg-white border"}`}>Signature on Paper</button>
                <button onClick={() => setSigMode("solid")} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${sigMode === "solid" ? "bg-ink text-white" : "bg-white border"}`}>Solid Backdrop Match</button>
                <button onClick={() => setSigMode("chroma")} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${sigMode === "chroma" ? "bg-ink text-white" : "bg-white border"}`}>Chroma Key</button>
              </div>
              <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3">Change Image</button>
            </div>

            <div className="flex flex-wrap gap-5 items-center">
              <label className="text-xs font-bold">Threshold ({threshold}) <input type="range" min="80" max="250" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="ml-2 accent-[#111]" /></label>
              {sigMode === "signature" && (
                <label className="text-xs font-semibold flex items-center gap-2"><input type="checkbox" checked={inkDarken} onChange={(e) => setInkDarken(e.target.checked)} /> Boost dark ink</label>
              )}
              {sigMode === "chroma" && (
                <select value={chromaColor} onChange={(e) => setChromaColor(e.target.value as typeof chromaColor)} className="h-9 px-3 bg-white border rounded-lg text-xs">
                  <option value="green">Green Screen</option>
                  <option value="blue">Blue Screen</option>
                  <option value="white">White Screen</option>
                </select>
              )}
            </div>

            <div className="p-4 rounded-2xl border border-hairline overflow-auto max-h-96" style={{ backgroundImage: "repeating-conic-gradient(#e5e7eb 0% 25%, #ffffff 0% 50%)", backgroundSize: "20px 20px" }}>
              <canvas ref={sigCanvasRef} className="max-w-full max-h-80 mx-auto block" />
            </div>

            <button onClick={exportSignaturePng} className="btn-brutalist"><Download className="w-4 h-4" /> Export Transparent PNG &amp; Share</button>
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
