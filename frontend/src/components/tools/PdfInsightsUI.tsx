"use client";

import { useEffect, useState } from "react";
import { PDFDocument, PDFDict, PDFName, PDFRawStream } from "pdf-lib";
import { unzlibSync } from "fflate";
import JSZip from "jszip";
import { Loader2, Copy, Check, Eraser, Save, FileDown, RefreshCw } from "lucide-react";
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

function paperName(wPts: number, hPts: number): string {
  const minMm = Math.round((Math.min(wPts, hPts) * 25.4) / 72);
  const maxMm = Math.round((Math.max(wPts, hPts) * 25.4) / 72);
  const near = (a: number, b: number, c: number, d: number) => Math.abs(a - c) <= 4 && Math.abs(b - d) <= 4;
  if (near(minMm, maxMm, 210, 297)) return "A4";
  if (near(minMm, maxMm, 216, 279)) return "Letter";
  if (near(minMm, maxMm, 297, 420)) return "A3";
  if (near(minMm, maxMm, 148, 210)) return "A5";
  if (near(minMm, maxMm, 216, 356)) return "Legal";
  return `${minMm}×${maxMm} mm`;
}

export function PdfInsightsUI({ tool }: { tool: PdfTool }) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);

  // Metadata state
  const [meta, setMeta] = useState({
    title: "",
    author: "",
    subject: "",
    keywords: "",
    creator: "",
    producer: "",
    creationDate: "",
    modificationDate: "",
  });

  // Text extraction state
  const [extractedText, setExtractedText] = useState("");
  const [textStats, setTextStats] = useState({ words: 0, chars: 0, lines: 0, pages: 0, readingMin: 0 });
  const [copied, setCopied] = useState(false);

  // Structure / Size Analyzer state
  const [analysis, setAnalysis] = useState<{
    version: string;
    pageCount: number;
    pages: { num: number; sizeLabel: string; widthPts: number; heightPts: number }[];
    fonts: { name: string; subtype: string; embedded: boolean }[];
    imageCount: number;
    imageBytes: number;
    fontBytes: number;
    hasXmp: boolean;
  } | null>(null);

  // Extracted Images state
  const [extractedImages, setExtractedImages] = useState<{ name: string; url: string; blob: Blob; width: number; height: number }[]>([]);

  const resetAll = () => {
    extractedImages.forEach((im) => URL.revokeObjectURL(im.url));
    setExtractedImages([]);
    setFile(null);
    setOutput(null);
    setError(null);
    setAnalysis(null);
    setExtractedText("");
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("source") === "tool") {
      loadToolOutput().then((f) => {
        if (f && f.type === "application/pdf") handleFile(f);
      }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFile = async (selected: File) => {
    resetAll();
    setFile(selected);
    setLoading(true);
    setError(null);

    try {
      const buf = await selected.arrayBuffer();
      const target = tool.slug;

      if (target === "pdf-metadata" || target === "pdf-remove-metadata") {
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true, throwOnInvalidObject: false });
        setMeta({
          title: doc.getTitle() || "",
          author: doc.getAuthor() || "",
          subject: doc.getSubject() || "",
          keywords: doc.getKeywords() || "",
          creator: doc.getCreator() || "",
          producer: doc.getProducer() || "",
          creationDate: doc.getCreationDate()?.toISOString() || "",
          modificationDate: doc.getModificationDate()?.toISOString() || "",
        });
      } else if (target === "pdf-to-text") {
        const pdfjsLib = await import("pdfjs-dist");
        const v = pdfjsLib.version || "6.2.108";
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${v}/build/pdf.worker.min.mjs`;
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
        const pageTexts: string[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const str = (content.items as any[])
            .map((item) => (item.str || "") + (item.hasEOL ? "\n" : " "))
            .join("")
            .replace(/[ \t]+\n/g, "\n")
            .trim();
          pageTexts.push(`--- Page ${i} ---\n${str}`);
        }
        const full = pageTexts.join("\n\n");
        const plainOnly = full.replace(/--- Page \d+ ---\n/g, "").trim();
        const words = plainOnly ? plainOnly.split(/\s+/).filter(Boolean).length : 0;
        const chars = plainOnly.length;
        const lines = plainOnly ? plainOnly.split(/\r?\n/).length : 0;
        setExtractedText(full);
        setTextStats({ words, chars, lines, pages: pdf.numPages, readingMin: Math.max(1, Math.ceil(words / 220)) });
      } else if (target === "pdf-size-analyzer") {
        const header = new TextDecoder().decode(new Uint8Array(buf.slice(0, 16)));
        const verMatch = header.match(/%PDF-(\d+\.\d+)/);
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true, throwOnInvalidObject: false });
        const pages = doc.getPages().map((p, idx) => {
          const { width, height } = p.getSize();
          return { num: idx + 1, sizeLabel: paperName(width, height), widthPts: Math.round(width), heightPts: Math.round(height) };
        });

        const fontsMap = new Map<string, { name: string; subtype: string; embedded: boolean }>();
        let imageCount = 0;
        let imageBytes = 0;
        let fontBytes = 0;

        for (const [, obj] of doc.context.enumerateIndirectObjects()) {
          if (obj instanceof PDFDict) {
            const type = obj.get(PDFName.of("Type"));
            if (type === PDFName.of("Font")) {
              const baseFont = obj.get(PDFName.of("BaseFont"))?.toString().replace(/^\//, "") || "Unknown Font";
              const subtype = obj.get(PDFName.of("Subtype"))?.toString().replace(/^\//, "") || "Type1";
              const fd = obj.get(PDFName.of("FontDescriptor"));
              fontsMap.set(`${baseFont}:${subtype}`, { name: baseFont, subtype, embedded: Boolean(fd) });
            } else if (type === PDFName.of("FontDescriptor")) {
              // font stream size check handled below
            }
          } else if (obj instanceof PDFRawStream) {
            const dict = obj.dict;
            const subtype = dict.get(PDFName.of("Subtype"));
            if (subtype === PDFName.of("Image")) {
              imageCount++;
              imageBytes += obj.contents.length;
            } else if (dict.has(PDFName.of("Length1")) || dict.get(PDFName.of("Subtype")) === PDFName.of("Type1C") || dict.get(PDFName.of("Subtype")) === PDFName.of("CIDFontType0C")) {
              fontBytes += obj.contents.length;
            }
          }
        }

        const hasXmp = doc.catalog.has(PDFName.of("Metadata"));
        setAnalysis({
          version: verMatch ? verMatch[1] : "Unknown",
          pageCount: pages.length,
          pages,
          fonts: Array.from(fontsMap.values()),
          imageCount,
          imageBytes,
          fontBytes,
          hasXmp,
        });
      } else if (target === "pdf-images") {
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true, throwOnInvalidObject: false });
        const found: { name: string; url: string; blob: Blob; width: number; height: number }[] = [];
        let imgIdx = 0;

        for (const [, obj] of doc.context.enumerateIndirectObjects()) {
          if (!(obj instanceof PDFRawStream)) continue;
          if (obj.dict.get(PDFName.of("Subtype")) !== PDFName.of("Image")) continue;
          imgIdx++;
          const filter = obj.dict.get(PDFName.of("Filter"))?.toString() || "";
          const wObj = obj.dict.get(PDFName.of("Width"));
          const hObj = obj.dict.get(PDFName.of("Height"));
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const width = Number((wObj as any)?.asNumber?.() ?? 0);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const height = Number((hObj as any)?.asNumber?.() ?? 0);

          if (filter.includes("DCTDecode")) {
            const blob = new Blob([obj.contents as BlobPart], { type: "image/jpeg" });
            found.push({ name: `image-${imgIdx}.jpg`, url: URL.createObjectURL(blob), blob, width, height });
          } else if (filter.includes("FlateDecode") && width > 0 && height > 0) {
            try {
              const raw = unzlibSync(obj.contents);
              const cs = obj.dict.get(PDFName.of("ColorSpace"))?.toString() || "";
              const channels = cs.includes("CMYK") ? 4 : cs.includes("Gray") ? 1 : 3;
              if (raw.length >= width * height * channels) {
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                if (ctx) {
                  const imgData = ctx.createImageData(width, height);
                  for (let p = 0; p < width * height; p++) {
                    const outIdx = p * 4;
                    if (channels === 1) {
                      imgData.data[outIdx] = raw[p];
                      imgData.data[outIdx + 1] = raw[p];
                      imgData.data[outIdx + 2] = raw[p];
                    } else if (channels === 3) {
                      imgData.data[outIdx] = raw[p * 3];
                      imgData.data[outIdx + 1] = raw[p * 3 + 1];
                      imgData.data[outIdx + 2] = raw[p * 3 + 2];
                    } else {
                      const c = raw[p * 4] / 255, m = raw[p * 4 + 1] / 255, y = raw[p * 4 + 2] / 255, k = raw[p * 4 + 3] / 255;
                      imgData.data[outIdx] = Math.round(255 * (1 - c) * (1 - k));
                      imgData.data[outIdx + 1] = Math.round(255 * (1 - m) * (1 - k));
                      imgData.data[outIdx + 2] = Math.round(255 * (1 - y) * (1 - k));
                    }
                    imgData.data[outIdx + 3] = 255;
                  }
                  ctx.putImageData(imgData, 0, 0);
                  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
                  canvas.width = 0;
                  canvas.height = 0;
                  if (blob) {
                    found.push({ name: `image-${imgIdx}.png`, url: URL.createObjectURL(blob), blob, width, height });
                  }
                }
              }
            } catch {
              // Skip non-standard inline predictor streams gracefully
            }
          }
        }
        setExtractedImages(found);
      }
    } catch (e) {
      setError((e as Error).message || "Failed to inspect PDF.");
    } finally {
      setLoading(false);
    }
  };

  const applyMetadata = async (stripAll: boolean) => {
    if (!file) return;
    setLoading(true);
    try {
      const buf = await file.arrayBuffer();
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true, throwOnInvalidObject: false });
      if (stripAll) {
        doc.setTitle("");
        doc.setAuthor("");
        doc.setSubject("");
        doc.setKeywords([]);
        doc.setCreator("");
        doc.setProducer("");
        doc.catalog.delete(PDFName.of("Metadata"));
      } else {
        doc.setTitle(meta.title);
        doc.setAuthor(meta.author);
        doc.setSubject(meta.subject);
        doc.setKeywords(meta.keywords.split(",").map((s) => s.trim()).filter(Boolean));
        doc.setCreator(meta.creator);
        doc.setProducer(meta.producer);
      }
      const bytes = await doc.save();
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
      setOutput({
        blob,
        filename: stripAll ? `clean-${file.name}` : `edited-meta-${file.name}`,
        mimeType: "application/pdf",
        inputBytes: file.size,
        outputBytes: blob.size,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const exportTextAction = () => {
    if (!file) return;
    const blob = new Blob([extractedText], { type: "text/plain;charset=utf-8" });
    setOutput({
      blob,
      filename: `${file.name.replace(/\.pdf$/i, "")}.txt`,
      mimeType: "text/plain",
      inputBytes: file.size,
      outputBytes: blob.size,
    });
  };

  const bundleImagesZip = async () => {
    if (!file || extractedImages.length === 0) return;
    setLoading(true);
    try {
      const zip = new JSZip();
      for (const img of extractedImages) {
        zip.file(img.name, img.blob);
      }
      const blob = await zip.generateAsync({ type: "blob" });
      setOutput({
        blob,
        filename: `${file.name.replace(/\.pdf$/i, "")}-images.zip`,
        mimeType: "application/zip",
        inputBytes: file.size,
        outputBytes: blob.size,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolChrome tool={tool}>
      {!file ? (
        <ToolDropZone
          accept="application/pdf"
          label="Drop a PDF to inspect"
          sublabel="Runs 100% locally in your browser"
          onFile={handleFile}
        />
      ) : loading ? (
        <div className="card-brutalist p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-ink" />
          <p className="text-sm font-medium text-on-surface-variant">Analyzing PDF structure locally…</p>
        </div>
      ) : output ? (
        <div className="card-brutalist p-6">
          <ActionPanel output={output} onReset={resetAll} />
        </div>
      ) : (
        <div className="card-brutalist p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-hairline pb-4 flex-wrap gap-3">
            <div>
              <h2 className="text-base font-bold text-on-surface">{file.name}</h2>
              <p className="text-xs text-on-surface-variant">{formatBytes(file.size)}</p>
            </div>
            <button onClick={resetAll} className="btn-brutalist-ghost text-xs py-1.5 px-3">
              <RefreshCw className="w-3.5 h-3.5" /> Another PDF
            </button>
          </div>

          {error && <p className="text-sm text-rose-600 font-medium">{error}</p>}

          {(tool.slug === "pdf-metadata" || tool.slug === "pdf-remove-metadata") && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                {(["title", "author", "subject", "keywords", "creator", "producer"] as const).map((k) => (
                  <div key={k}>
                    <label className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant block mb-1">{k}</label>
                    <input
                      type="text"
                      value={meta[k]}
                      onChange={(e) => setMeta((prev) => ({ ...prev, [k]: e.target.value }))}
                      placeholder={`No ${k} set`}
                      className="w-full h-10 px-3 bg-surface border border-hairline rounded-lg text-sm outline-none focus:border-ink"
                    />
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <button onClick={() => applyMetadata(true)} className="btn-brutalist">
                  <Eraser className="w-4 h-4" /> Strip All Metadata &amp; XMP
                </button>
                <button onClick={() => applyMetadata(false)} className="btn-brutalist-ghost">
                  <Save className="w-4 h-4" /> Save Updated Metadata
                </button>
              </div>
            </div>
          )}

          {tool.slug === "pdf-to-text" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: "Pages", val: textStats.pages },
                  { label: "Words", val: textStats.words.toLocaleString() },
                  { label: "Characters", val: textStats.chars.toLocaleString() },
                  { label: "Lines", val: textStats.lines.toLocaleString() },
                  { label: "Read Time", val: `~${textStats.readingMin} min` },
                ].map((s) => (
                  <div key={s.label} className="bg-surface-container border border-hairline rounded-xl p-3">
                    <p className="text-[11px] font-semibold uppercase text-on-surface-variant">{s.label}</p>
                    <p className="text-lg font-bold text-on-surface mt-0.5">{s.val}</p>
                  </div>
                ))}
              </div>
              <textarea
                readOnly
                value={extractedText}
                rows={14}
                className="w-full p-4 font-mono text-xs bg-white border border-hairline rounded-xl outline-none"
              />
              <div className="flex flex-wrap gap-3">
                <button onClick={exportTextAction} className="btn-brutalist">
                  <FileDown className="w-4 h-4" /> Save .TXT &amp; Share
                </button>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(extractedText);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="btn-brutalist-ghost"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copied ? "Copied!" : "Copy Text"}
                </button>
              </div>
            </div>
          )}

          {tool.slug === "pdf-size-analyzer" && analysis && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-surface-container border border-hairline rounded-xl p-3">
                  <p className="text-[11px] font-semibold uppercase text-on-surface-variant">PDF Version</p>
                  <p className="text-lg font-bold">v{analysis.version}</p>
                </div>
                <div className="bg-surface-container border border-hairline rounded-xl p-3">
                  <p className="text-[11px] font-semibold uppercase text-on-surface-variant">Pages</p>
                  <p className="text-lg font-bold">{analysis.pageCount}</p>
                </div>
                <div className="bg-surface-container border border-hairline rounded-xl p-3">
                  <p className="text-[11px] font-semibold uppercase text-on-surface-variant">Images Weight</p>
                  <p className="text-lg font-bold">{formatBytes(analysis.imageBytes)} ({analysis.imageCount})</p>
                </div>
                <div className="bg-surface-container border border-hairline rounded-xl p-3">
                  <p className="text-[11px] font-semibold uppercase text-on-surface-variant">Fonts &amp; XMP</p>
                  <p className="text-lg font-bold">{analysis.fonts.length} fonts · {analysis.hasXmp ? "XMP Present" : "No XMP"}</p>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="border border-hairline rounded-xl p-4 bg-white">
                  <h3 className="text-sm font-bold mb-3">Fonts Used ({analysis.fonts.length})</h3>
                  {analysis.fonts.length === 0 ? (
                    <p className="text-xs text-on-surface-variant">No font dictionaries found (scanned/raster PDF).</p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {analysis.fonts.map((f, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs border-b border-hairline/60 pb-1.5">
                          <span className="font-mono truncate pr-2">{f.name}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${f.embedded ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                            {f.subtype} · {f.embedded ? "Embedded" : "Standard"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-hairline rounded-xl p-4 bg-white">
                  <h3 className="text-sm font-bold mb-3">Page Sizes ({analysis.pages.length})</h3>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {analysis.pages.slice(0, 60).map((p) => (
                      <div key={p.num} className="flex items-center justify-between text-xs border-b border-hairline/60 pb-1">
                        <span className="font-semibold">Page {p.num}</span>
                        <span className="text-on-surface-variant">{p.sizeLabel} ({p.widthPts}×{p.heightPts} pt)</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tool.slug === "pdf-images" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">{extractedImages.length} embedded raster image(s) extracted</p>
                {extractedImages.length > 0 && (
                  <button onClick={bundleImagesZip} className="btn-brutalist">
                    <FileDown className="w-4 h-4" /> Bundle All as ZIP &amp; Share
                  </button>
                )}
              </div>
              {extractedImages.length === 0 ? (
                <p className="text-sm text-on-surface-variant py-6 text-center">
                  No standalone JPEG/Flate embedded raster images detected. Try &quot;PDF to JPG&quot; to render full pages instead.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {extractedImages.map((img) => (
                    <div key={img.name} className="border border-hairline rounded-xl p-2.5 bg-white space-y-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.url} alt={img.name} className="w-full h-32 object-contain bg-surface-container rounded-lg" />
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold truncate">{img.width}×{img.height}</span>
                        <a href={img.url} download={img.name} className="font-bold text-indigo-600 hover:underline">Save</a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </ToolChrome>
  );
}
