"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Camera, Loader2, RefreshCw } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome, ToolDropZone } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import { renderPdfToCanvases, type RenderedPage } from "@/lib/pdfRender";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";

export function PdfPresenterUI({ tool }: { tool: PdfTool }) {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  const loadPdf = async (f: File) => {
    setFile(f);
    setOutput(null);
    setIdx(0);
    setLoading(true);
    try {
      const buf = await f.arrayBuffer();
      const res = await renderPdfToCanvases(buf, 2.0, undefined, 80);
      setPages(res.pages);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const mount = mountRef.current;
    const p = pages[idx];
    if (!mount || !p) return;
    mount.innerHTML = "";
    p.canvas.style.maxWidth = "100%";
    p.canvas.style.maxHeight = "72vh";
    p.canvas.style.height = "auto";
    p.canvas.style.margin = "0 auto";
    p.canvas.style.display = "block";
    p.canvas.style.borderRadius = "8px";
    mount.appendChild(p.canvas);
  }, [pages, idx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") setIdx((i) => Math.min(pages.length - 1, i + 1));
      if (e.key === "ArrowLeft") setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pages.length]);

  const snapCurrentPage = async () => {
    const p = pages[idx];
    if (!p || !file) return;
    const blob = await new Promise<Blob | null>((res) => p.canvas.toBlob(res, "image/png"));
    if (!blob) return;
    setOutput({
      blob,
      filename: `${file.name.replace(/\.pdf$/i, "")}-page-${idx + 1}.png`,
      mimeType: "image/png",
      inputBytes: file.size,
      outputBytes: blob.size,
    });
  };

  return (
    <ToolChrome tool={tool}>
      {!file ? (
        <ToolDropZone
          accept="application/pdf"
          label="Drop PDF to present or capture"
          sublabel="Arrow keys navigate slides; snap crisp 2× PNGs anytime"
          onFile={loadPdf}
        />
      ) : loading ? (
        <div className="card-brutalist p-12 flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin" />
          <p className="text-sm text-on-surface-variant">Rendering high-resolution slides…</p>
        </div>
      ) : output ? (
        <div className="card-brutalist p-6">
          <ActionPanel output={output} onReset={() => setOutput(null)} />
        </div>
      ) : (
        <div ref={stageRef} className="card-brutalist p-5 bg-[#0f1015] text-white space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-semibold text-white/75">
              Slide {idx + 1} of {pages.length} · {file.name}
            </span>
            <div className="flex items-center gap-2">
              <button onClick={snapCurrentPage} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" /> Snap Page PNG
              </button>
              <button
                onClick={() => stageRef.current?.requestFullscreen?.().catch(() => {})}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5"
              >
                <Maximize2 className="w-3.5 h-3.5" /> Fullscreen
              </button>
              <button
                onClick={() => { setFile(null); setPages([]); }}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Change
              </button>
            </div>
          </div>

          <div ref={mountRef} className="bg-black/40 rounded-xl p-4 flex items-center justify-center min-h-[380px]" />

          <div className="flex items-center justify-center gap-4">
            <button
              disabled={idx === 0}
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              className="px-4 py-2 rounded-xl bg-white/15 disabled:opacity-30 text-xs font-bold flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              disabled={idx >= pages.length - 1}
              onClick={() => setIdx((i) => Math.min(pages.length - 1, i + 1))}
              className="px-4 py-2 rounded-xl bg-white/15 disabled:opacity-30 text-xs font-bold flex items-center gap-1"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </ToolChrome>
  );
}
