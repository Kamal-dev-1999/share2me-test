"use client";

import { useEffect, useState } from "react";
import { Copy, Check, Download, PenTool } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = parseInt(full, 16) || 0;
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function luminance(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function DesignSocialCalcUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [copied, setCopied] = useState(false);

  // SVG Studio
  const [svgCode, setSvgCode] = useState('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="24" fill="#6366f1"/><circle cx="60" cy="60" r="32" fill="#fff"/></svg>');
  const [svgPreviewUrl, setSvgPreviewUrl] = useState("");
  const [svgScale, setSvgScale] = useState(4);

  // Design Studio
  const [fgHex, setFgHex] = useState("#111827");
  const [bgHex, setBgHex] = useState("#f8fafc");
  const [gradA, setGradA] = useState("#6366f1");
  const [gradB, setGradB] = useState("#ec4899");
  const [gradAngle, setGradAngle] = useState(135);

  // Calculator Suite
  const [calcTab, setCalcTab] = useState((tool.preset?.tab as string) || "dpi");
  const [dpiW, setDpiW] = useState(2480);
  const [dpiH, setDpiH] = useState(3508);
  const [dpiVal, setDpiVal] = useState(300);
  const [bytesVal, setBytesVal] = useState(128339589);
  const [loanP, setLoanP] = useState(500000);
  const [loanRate, setLoanRate] = useState(9.5);
  const [loanMonths, setLoanMonths] = useState(36);

  // Social Studio
  const [socialTab, setSocialTab] = useState((tool.preset?.tab as string) || "image");
  const [ogTitle, setOgTitle] = useState("Zero-Knowledge File Transfer");
  const [ogSub, setOgSub] = useState("Fast, end-to-end encrypted P2P sharing at share2me.in");
  const [ogPreset, setOgPreset] = useState<"og" | "yt" | "ig">("og");
  const [socialPost, setSocialPost] = useState("");

  useEffect(() => {
    if (engine !== "svg-studio") return;
    const blob = new Blob([svgCode], { type: "image/svg+xml;charset=utf-8" });
    const u = URL.createObjectURL(blob);
    setSvgPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [svgCode, engine]);

  const l1 = luminance(fgHex), l2 = luminance(bgHex);
  const contrastRatio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

  const monthlyR = loanRate / 1200;
  const emi = monthlyR > 0 ? (loanP * monthlyR * Math.pow(1 + monthlyR, loanMonths)) / (Math.pow(1 + monthlyR, loanMonths) - 1) : loanP / Math.max(1, loanMonths);

  const renderSocialImage = () => {
    const dims = ogPreset === "og" ? [1200, 630] : ogPreset === "yt" ? [1280, 720] : [1080, 1080];
    const [w, h] = dims;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, gradA);
    g.addColorStop(1, gradB);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "rgba(15, 16, 21, 0.82)";
    ctx.beginPath();
    ctx.roundRect(72, 72, w - 144, h - 144, 32);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${Math.round(w / 18)}px Inter, sans-serif`;
    ctx.fillText(ogTitle.slice(0, 38), 120, h / 2 - 20);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = `500 ${Math.round(w / 34)}px Inter, sans-serif`;
    ctx.fillText(ogSub.slice(0, 62), 120, h / 2 + 48);

    c.toBlob((blob) => {
      if (blob) setOutput({ blob, filename: `social-${ogPreset}-${w}x${h}.png`, mimeType: "image/png", inputBytes: blob.size, outputBytes: blob.size });
      c.width = 0;
      c.height = 0;
    }, "image/png");
  };

  const rasterizeSvg = () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = Math.max(32, (img.width || 256) * svgScale);
      c.height = Math.max(32, (img.height || 256) * svgScale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((blob) => {
        if (blob) setOutput({ blob, filename: "vector-export.png", mimeType: "image/png", inputBytes: svgCode.length, outputBytes: blob.size });
        c.width = 0;
        c.height = 0;
      }, "image/png");
    };
    img.src = svgPreviewUrl;
  };

  const copyVal = (s: string) => {
    navigator.clipboard.writeText(s);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-5">
        {output ? (
          <ActionPanel output={output} onReset={() => setOutput(null)} />
        ) : engine === "svg-studio" ? (
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <textarea rows={10} value={svgCode} onChange={(e) => setSvgCode(e.target.value)} className="p-3 bg-white border rounded-xl font-mono text-xs" />
              <div className="p-6 bg-white border rounded-xl flex items-center justify-center min-h-[240px]" style={{ backgroundImage: "repeating-conic-gradient(#f1f5f9 0% 25%, #fff 0% 50%)", backgroundSize: "16px 16px" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {svgPreviewUrl && <img src={svgPreviewUrl} alt="Safe SVG Preview" className="max-w-full max-h-56" />}
              </div>
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <button onClick={() => setSvgCode((s) => s.replace(/<!--[\s\S]*?-->/g, "").replace(/\s{2,}/g, " ").replace(/>\s+</g, "><").trim())} className="btn-brutalist-ghost text-xs py-1.5 px-3"><PenTool className="w-3.5 h-3.5" /> Optimize SVG</button>
              <select value={svgScale} onChange={(e) => setSvgScale(Number(e.target.value))} className="h-9 px-3 bg-white border rounded-lg text-xs">
                {[1, 2, 4, 8].map((n) => <option key={n} value={n}>{n}× PNG Scale</option>)}
              </select>
              <button onClick={rasterizeSvg} className="btn-brutalist"><Download className="w-4 h-4" /> Rasterize to PNG</button>
            </div>
          </div>
        ) : engine === "design-studio" ? (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-2 gap-6">
              <div className="p-4 bg-white border rounded-2xl space-y-3">
                <p className="text-xs font-bold uppercase">WCAG 2.1 Contrast Checker</p>
                <div className="flex gap-4">
                  <label className="text-xs font-semibold flex items-center gap-2">Text <input type="color" value={fgHex} onChange={(e) => setFgHex(e.target.value)} /></label>
                  <label className="text-xs font-semibold flex items-center gap-2">Bg <input type="color" value={bgHex} onChange={(e) => setBgHex(e.target.value)} /></label>
                </div>
                <div className="p-5 rounded-xl border" style={{ backgroundColor: bgHex, color: fgHex }}>
                  <p className="text-lg font-bold">Contrast Ratio: {contrastRatio.toFixed(2)} : 1</p>
                  <p className="text-xs mt-1">{contrastRatio >= 7 ? "AAA Passes (Enhanced)" : contrastRatio >= 4.5 ? "AA Normal Text Passes" : "⚠ Fails WCAG AA (<4.5:1)"}</p>
                </div>
              </div>

              <div className="p-4 bg-white border rounded-2xl space-y-3">
                <p className="text-xs font-bold uppercase">CSS Gradient Builder</p>
                <div className="flex gap-3 items-center">
                  <input type="color" value={gradA} onChange={(e) => setGradA(e.target.value)} />
                  <input type="color" value={gradB} onChange={(e) => setGradB(e.target.value)} />
                  <input type="range" min="0" max="360" value={gradAngle} onChange={(e) => setGradAngle(Number(e.target.value))} className="flex-1 accent-[#111]" />
                </div>
                <div className="h-24 rounded-xl border" style={{ background: `linear-gradient(${gradAngle}deg, ${gradA}, ${gradB})` }} />
                <button onClick={() => copyVal(`background: linear-gradient(${gradAngle}deg, ${gradA}, ${gradB});`)} className="btn-brutalist-ghost text-xs py-1.5 px-3">
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy CSS
                </button>
              </div>
            </div>
          </div>
        ) : engine === "calculator-suite" ? (
          <div className="space-y-5">
            <div className="flex gap-2 border-b border-hairline pb-3">
              {[{ id: "dpi", label: "Print DPI Size" }, { id: "units", label: "Bytes & Storage" }, { id: "finance", label: "EMI / Loan" }].map((t) => (
                <button key={t.id} onClick={() => setCalcTab(t.id)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${calcTab === t.id ? "bg-ink text-white" : "bg-white border"}`}>{t.label}</button>
              ))}
            </div>
            {calcTab === "dpi" && (
              <div className="space-y-4 max-w-lg">
                <div className="grid grid-cols-3 gap-3">
                  <label className="text-xs font-bold">Width (px) <input type="number" value={dpiW} onChange={(e) => setDpiW(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                  <label className="text-xs font-bold">Height (px) <input type="number" value={dpiH} onChange={(e) => setDpiH(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                  <label className="text-xs font-bold">Print DPI <input type="number" value={dpiVal} onChange={(e) => setDpiVal(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                </div>
                <div className="p-4 bg-white border rounded-xl text-sm space-y-1">
                  <p><strong>Print Size (Inches):</strong> {(dpiW / Math.max(1, dpiVal)).toFixed(2)}&quot; × {(dpiH / Math.max(1, dpiVal)).toFixed(2)}&quot;</p>
                  <p><strong>Print Size (cm):</strong> {((dpiW / Math.max(1, dpiVal)) * 2.54).toFixed(1)} × {((dpiH / Math.max(1, dpiVal)) * 2.54).toFixed(1)} cm</p>
                  <p className="text-xs text-on-surface-variant">300 DPI = A4 crisp print quality (2480 × 3508 px)</p>
                </div>
              </div>
            )}
            {calcTab === "units" && (
              <div className="space-y-3 max-w-md">
                <label className="text-xs font-bold block">Bytes <input type="number" value={bytesVal} onChange={(e) => setBytesVal(Number(e.target.value))} className="w-full h-10 px-3 bg-white border rounded-xl mt-1 font-mono" /></label>
                <div className="p-4 bg-white border rounded-xl font-mono text-xs space-y-1">
                  <p>KB (1000): {(bytesVal / 1e3).toFixed(2)} KB · KiB (1024): {(bytesVal / 1024).toFixed(2)} KiB</p>
                  <p>MB (10⁶): {(bytesVal / 1e6).toFixed(3)} MB · MiB (1024²): {(bytesVal / 1048576).toFixed(3)} MiB</p>
                  <p>GB (10⁹): {(bytesVal / 1e9).toFixed(4)} GB · GiB (1024³): {(bytesVal / 1073741824).toFixed(4)} GiB</p>
                </div>
              </div>
            )}
            {calcTab === "finance" && (
              <div className="space-y-4 max-w-lg">
                <div className="grid grid-cols-3 gap-3">
                  <label className="text-xs font-bold">Principal <input type="number" value={loanP} onChange={(e) => setLoanP(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                  <label className="text-xs font-bold">Rate (% p.a.) <input type="number" step="0.1" value={loanRate} onChange={(e) => setLoanRate(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                  <label className="text-xs font-bold">Months <input type="number" value={loanMonths} onChange={(e) => setLoanMonths(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                </div>
                <div className="p-4 bg-white border rounded-xl text-sm space-y-1">
                  <p><strong>Monthly EMI:</strong> ₹{emi.toFixed(2)}</p>
                  <p><strong>Total Interest:</strong> ₹{(emi * loanMonths - loanP).toFixed(2)}</p>
                  <p><strong>Total Payable:</strong> ₹{(emi * loanMonths).toFixed(2)}</p>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* SOCIAL STUDIO */
          <div className="space-y-5">
            <div className="flex gap-2 border-b border-hairline pb-3">
              <button onClick={() => setSocialTab("image")} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${socialTab === "image" ? "bg-ink text-white" : "bg-white border"}`}>OG / Social Card Maker</button>
              <button onClick={() => setSocialTab("text")} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${socialTab === "text" ? "bg-ink text-white" : "bg-white border"}`}>Character Counter &amp; Thread</button>
            </div>
            {socialTab === "image" ? (
              <div className="space-y-4 max-w-lg">
                <div className="flex gap-2">
                  {[{ id: "og", l: "OG Card (1200×630)" }, { id: "yt", l: "YouTube (1280×720)" }, { id: "ig", l: "Instagram (1080×1080)" }].map((p) => (
                    <button key={p.id} onClick={() => setOgPreset(p.id as typeof ogPreset)} className={`px-3 py-1.5 rounded-xl text-xs font-bold ${ogPreset === p.id ? "bg-ink text-white" : "bg-white border"}`}>{p.l}</button>
                  ))}
                </div>
                <input value={ogTitle} onChange={(e) => setOgTitle(e.target.value)} placeholder="Headline" className="w-full h-10 px-3 bg-white border rounded-xl text-sm font-bold" />
                <input value={ogSub} onChange={(e) => setOgSub(e.target.value)} placeholder="Subtitle" className="w-full h-10 px-3 bg-white border rounded-xl text-sm" />
                <div className="flex gap-3">
                  <input type="color" value={gradA} onChange={(e) => setGradA(e.target.value)} />
                  <input type="color" value={gradB} onChange={(e) => setGradB(e.target.value)} />
                </div>
                <button onClick={renderSocialImage} className="btn-brutalist"><Download className="w-4 h-4" /> Export PNG &amp; Share</button>
              </div>
            ) : (
              <div className="space-y-3">
                <textarea rows={6} value={socialPost} onChange={(e) => setSocialPost(e.target.value)} placeholder="Draft your X, LinkedIn, or Instagram post…" className="w-full p-4 bg-white border rounded-xl text-sm" />
                <div className="flex flex-wrap gap-3 text-xs font-bold">
                  <span className={socialPost.length > 280 ? "text-rose-600" : "text-emerald-700"}>X / Twitter: {socialPost.length}/280</span>
                  <span>Threads: {socialPost.length}/500</span>
                  <span>LinkedIn: {socialPost.length}/3000</span>
                  <span>Instagram: {socialPost.length}/2200</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
