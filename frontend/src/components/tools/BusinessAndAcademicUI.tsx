"use client";

import { useEffect, useState } from "react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { marked } from "marked";
import DOMPurify from "dompurify";
import TurndownService from "turndown";
import * as Diff from "diff";
import { Receipt, Plus, Trash2, Printer, Copy, Check, FileText } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";

const asciiSafe = (s: string) => s.replace(/[^\n\x20-\x7E\xA0-\xFF]/g, " ");

export function BusinessAndAcademicUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const initDocKind = (tool.preset?.kind as "invoice" | "receipt" | "quote") || "invoice";

  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [copied, setCopied] = useState(false);

  // Business PDF state
  const [docKind, setDocKind] = useState<"invoice" | "receipt" | "quote">(initDocKind);
  const [docNumber, setDocNumber] = useState("INV-2026-001");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState("Rs.");
  const [taxPct, setTaxPct] = useState(18);
  const [fromName, setFromName] = useState("Share2Me Studio Solutions");
  const [fromInfo, setFromInfo] = useState("Mumbai, India · GSTIN: 27ABCDE1234F1Z5");
  const [toName, setToName] = useState("Acme Enterprises Pvt Ltd");
  const [toInfo, setToInfo] = useState("Bengaluru, India");
  const [notes, setNotes] = useState("Payment via UPI / Bank Transfer within 14 days. Thank you for your business.");
  const [items, setItems] = useState([
    { desc: "Consulting & Design Services", qty: 1, price: 2500 },
    { desc: "Cloud Infrastructure Setup", qty: 2, price: 1200 },
  ]);

  // Markdown Studio
  const [mdText, setMdText] = useState("# Welcome to Share2Me Markdown Studio\n\nWrite **GFM Markdown** with live sanitized preview.\n\n- Supports tables, code, lists\n- Paste HTML to reverse-convert to Markdown\n\n| Feature | Status |\n| --- | --- |\n| Live Preview | Ready |");
  const [htmlPreview, setHtmlPreview] = useState("");
  const [htmlPaste, setHtmlPaste] = useState("");

  // Diff Checker
  const [diffA, setDiffA] = useState("server:\n  port: 8000\n  cache: false");
  const [diffB, setDiffB] = useState("server:\n  port: 8000\n  cache: true\n  tls: strict");
  const [diffMode, setDiffMode] = useState<"lines" | "words">("lines");

  // Text Cleaner & Cases
  const [textInput, setTextInput] = useState("  Hello   world  \n  hello   world  \nVisit https://share2me.in or mail team@share2me.in  ");

  // LaTeX / Academic Doc Studio
  const [paperTitle, setPaperTitle] = useState("Zero-Knowledge Browser File Operations Architecture");
  const [paperAuthor, setPaperAuthor] = useState("Share2Me Research Lab");
  const [paperBody, setPaperBody] = useState("\\section{Abstract}\nThis paper outlines browser-native AES-GCM-256 encryption combined with WebRTC DataChannels for high-throughput peer transfer.\n\n\\section{Key Formula}\nThroughput scales linearly with network bandwidth: T = B * 0.94.");

  useEffect(() => {
    if (engine !== "markdown-studio") return;
    const raw = marked.parse(mdText, { async: false }) as string;
    setHtmlPreview(DOMPurify.sanitize(raw));
  }, [mdText, engine]);

  const subtotal = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  const taxAmt = (subtotal * (Number(taxPct) || 0)) / 100;
  const grandTotal = subtotal + taxAmt;

  const generateBusinessPdf = async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595.28, 841.89]);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const reg = await doc.embedFont(StandardFonts.Helvetica);

    const heading = docKind === "invoice" ? "TAX INVOICE" : docKind === "receipt" ? "PAYMENT RECEIPT" : "QUOTATION";
    page.drawText(heading, { x: 48, y: 780, size: 22, font: bold, color: rgb(0.06, 0.06, 0.08) });
    page.drawText(`# ${asciiSafe(docNumber)}   Date: ${issueDate}`, { x: 48, y: 758, size: 10, font: reg, color: rgb(0.35, 0.37, 0.4) });

    page.drawText("FROM:", { x: 48, y: 716, size: 9, font: bold, color: rgb(0.4, 0.4, 0.45) });
    page.drawText(asciiSafe(fromName), { x: 48, y: 700, size: 11, font: bold });
    page.drawText(asciiSafe(fromInfo), { x: 48, y: 685, size: 9, font: reg, color: rgb(0.3, 0.3, 0.35) });

    page.drawText("BILL TO:", { x: 320, y: 716, size: 9, font: bold, color: rgb(0.4, 0.4, 0.45) });
    page.drawText(asciiSafe(toName), { x: 320, y: 700, size: 11, font: bold });
    page.drawText(asciiSafe(toInfo), { x: 320, y: 685, size: 9, font: reg, color: rgb(0.3, 0.3, 0.35) });

    // Table header
    page.drawRectangle({ x: 48, y: 635, width: 499, height: 24, color: rgb(0.07, 0.07, 0.09) });
    page.drawText("DESCRIPTION", { x: 56, y: 643, size: 9, font: bold, color: rgb(1, 1, 1) });
    page.drawText("QTY", { x: 340, y: 643, size: 9, font: bold, color: rgb(1, 1, 1) });
    page.drawText("PRICE", { x: 395, y: 643, size: 9, font: bold, color: rgb(1, 1, 1) });
    page.drawText("TOTAL", { x: 475, y: 643, size: 9, font: bold, color: rgb(1, 1, 1) });

    let y = 612;
    for (const it of items) {
      const lineTotal = (Number(it.qty) || 0) * (Number(it.price) || 0);
      page.drawText(asciiSafe(it.desc).slice(0, 48), { x: 56, y, size: 10, font: reg });
      page.drawText(String(it.qty), { x: 340, y, size: 10, font: reg });
      page.drawText(`${asciiSafe(currency)}${Number(it.price).toFixed(2)}`, { x: 395, y, size: 10, font: reg });
      page.drawText(`${asciiSafe(currency)}${lineTotal.toFixed(2)}`, { x: 475, y, size: 10, font: bold });
      page.drawLine({ start: { x: 48, y: y - 8 }, end: { x: 547, y: y - 8 }, thickness: 0.5, color: rgb(0.88, 0.88, 0.9) });
      y -= 28;
    }

    y -= 18;
    page.drawText(`Subtotal: ${asciiSafe(currency)}${subtotal.toFixed(2)}`, { x: 385, y, size: 10, font: reg });
    y -= 16;
    page.drawText(`Tax (${taxPct}%): ${asciiSafe(currency)}${taxAmt.toFixed(2)}`, { x: 385, y, size: 10, font: reg });
    y -= 20;
    page.drawText(`TOTAL: ${asciiSafe(currency)}${grandTotal.toFixed(2)}`, { x: 385, y, size: 13, font: bold });

    page.drawText("Notes:", { x: 48, y: 120, size: 9, font: bold });
    page.drawText(asciiSafe(notes).slice(0, 95), { x: 48, y: 105, size: 9, font: reg, color: rgb(0.35, 0.35, 0.4) });

    const bytes = await doc.save();
    const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
    setOutput({ blob, filename: `${docKind}-${docNumber}.pdf`, mimeType: "application/pdf", inputBytes: blob.size, outputBytes: blob.size });
  };

  const generateAcademicPdf = async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595.28, 841.89]);
    const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
    const serif = await doc.embedFont(StandardFonts.TimesRoman);
    const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);

    page.drawText(asciiSafe(paperTitle).slice(0, 62), { x: 54, y: 770, size: 17, font: bold });
    page.drawText(asciiSafe(paperAuthor), { x: 54, y: 748, size: 11, font: italic, color: rgb(0.3, 0.3, 0.35) });
    page.drawLine({ start: { x: 54, y: 736 }, end: { x: 541, y: 736 }, thickness: 0.75, color: rgb(0.75, 0.75, 0.8) });

    let y = 710;
    let secNum = 0;
    for (const rawLine of paperBody.split("\n")) {
      const secMatch = rawLine.match(/^\\section\*?\{([^}]+)\}/);
      if (secMatch) {
        secNum++;
        y -= 10;
        page.drawText(`${secNum}. ${asciiSafe(secMatch[1])}`, { x: 54, y, size: 13, font: bold });
        y -= 20;
      } else {
        const clean = asciiSafe(rawLine.replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1"));
        if (!clean.trim()) { y -= 10; continue; }
        const words = clean.split(/\s+/);
        let line = "";
        for (const w of words) {
          const cand = line ? `${line} ${w}` : w;
          if (serif.widthOfTextAtSize(cand, 11) > 485) {
            page.drawText(line, { x: 54, y, size: 11, font: serif });
            y -= 16;
            line = w;
          } else {
            line = cand;
          }
        }
        if (line) {
          page.drawText(line, { x: 54, y, size: 11, font: serif });
          y -= 16;
        }
      }
      if (y < 60) break;
    }

    const bytes = await doc.save();
    const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
    setOutput({ blob, filename: "academic-paper.pdf", mimeType: "application/pdf", inputBytes: blob.size, outputBytes: blob.size });
  };

  const copyVal = (v: string) => {
    navigator.clipboard.writeText(v);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const wordsCount = textInput.trim() ? textInput.trim().split(/\s+/).length : 0;

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-6">
        {output ? (
          <ActionPanel output={output} onReset={() => setOutput(null)} />
        ) : engine === "business-docs" ? (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2 border-b border-hairline pb-4">
              {(["invoice", "receipt", "quote"] as const).map((k) => (
                <button key={k} onClick={() => setDocKind(k)} className={`px-4 py-2 rounded-xl text-xs font-bold uppercase ${docKind === k ? "bg-ink text-white" : "bg-white border"}`}>{k}</button>
              ))}
            </div>
            <div className="grid sm:grid-cols-4 gap-3">
              <input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} placeholder="Doc #" className="h-10 px-3 bg-white border rounded-xl text-sm" />
              <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="h-10 px-3 bg-white border rounded-xl text-sm" />
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="h-10 px-3 bg-white border rounded-xl text-sm">
                <option value="Rs.">INR (Rs.)</option>
                <option value="$">USD ($)</option>
                <option value="EUR ">EUR</option>
                <option value="GBP ">GBP</option>
              </select>
              <input type="number" value={taxPct} onChange={(e) => setTaxPct(Number(e.target.value))} placeholder="Tax %" className="h-10 px-3 bg-white border rounded-xl text-sm" />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <input value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder="Your Business Name" className="w-full h-10 px-3 bg-white border rounded-xl text-sm font-semibold" />
                <input value={fromInfo} onChange={(e) => setFromInfo(e.target.value)} placeholder="Address / GSTIN" className="w-full h-10 px-3 bg-white border rounded-xl text-xs" />
              </div>
              <div className="space-y-2">
                <input value={toName} onChange={(e) => setToName(e.target.value)} placeholder="Client Name" className="w-full h-10 px-3 bg-white border rounded-xl text-sm font-semibold" />
                <input value={toInfo} onChange={(e) => setToInfo(e.target.value)} placeholder="Client City / Email" className="w-full h-10 px-3 bg-white border rounded-xl text-xs" />
              </div>
            </div>
            <div className="space-y-2">
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_70px_100px_36px] gap-2 items-center">
                  <input value={it.desc} onChange={(e) => setItems((p) => p.map((x, i) => i === idx ? { ...x, desc: e.target.value } : x))} className="h-9 px-3 bg-white border rounded-lg text-sm" />
                  <input type="number" min="1" value={it.qty} onChange={(e) => setItems((p) => p.map((x, i) => i === idx ? { ...x, qty: Number(e.target.value) } : x))} className="h-9 px-2 bg-white border rounded-lg text-sm" />
                  <input type="number" min="0" value={it.price} onChange={(e) => setItems((p) => p.map((x, i) => i === idx ? { ...x, price: Number(e.target.value) } : x))} className="h-9 px-2 bg-white border rounded-lg text-sm" />
                  <button onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 flex justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              <button onClick={() => setItems((p) => [...p, { desc: "New Item", qty: 1, price: 500 }])} className="text-xs font-bold text-indigo-600 flex items-center gap-1 pt-1"><Plus className="w-3.5 h-3.5" /> Add Line Item</button>
            </div>
            <div className="flex flex-wrap justify-between items-center bg-surface-container p-4 rounded-xl border border-hairline">
              <div className="text-sm font-bold">Grand Total ({taxPct}% Tax incl.): <span className="text-lg text-emerald-700">{currency}{grandTotal.toFixed(2)}</span></div>
              <button onClick={generateBusinessPdf} className="btn-brutalist"><Printer className="w-4 h-4" /> Compile A4 PDF &amp; Print/Share</button>
            </div>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Payment / UPI Notes" className="w-full h-10 px-3 bg-white border rounded-xl text-xs" />
          </div>
        ) : engine === "markdown-studio" ? (
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase">Markdown Source</label>
                <textarea rows={14} value={mdText} onChange={(e) => setMdText(e.target.value)} className="w-full p-4 bg-white border border-hairline rounded-xl font-mono text-xs" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase">Sanitized Live Preview</label>
                <div className="p-4 bg-white border border-hairline rounded-xl h-[338px] overflow-y-auto prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: htmlPreview }} />
              </div>
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <button onClick={() => {
                const blob = new Blob([htmlPreview], { type: "text/html;charset=utf-8" });
                setOutput({ blob, filename: "document.html", mimeType: "text/html", inputBytes: mdText.length, outputBytes: blob.size });
              }} className="btn-brutalist"><FileText className="w-4 h-4" /> Export HTML &amp; Share</button>
              <button onClick={() => copyVal(htmlPreview)} className="btn-brutalist-ghost">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy HTML</button>
            </div>
            <div className="pt-2 border-t border-hairline flex flex-wrap gap-2 items-center">
              <input value={htmlPaste} onChange={(e) => setHtmlPaste(e.target.value)} placeholder="Paste HTML here to convert back to Markdown…" className="flex-1 min-w-[220px] h-9 px-3 bg-white border rounded-lg text-xs" />
              <button onClick={() => {
                const td = new TurndownService();
                setMdText(td.turndown(DOMPurify.sanitize(htmlPaste)));
              }} className="btn-brutalist-ghost text-xs py-1.5 px-3">HTML → Markdown</button>
            </div>
          </div>
        ) : engine === "diff-studio" ? (
          <div className="space-y-4">
            <div className="flex gap-2">
              {(["lines", "words"] as const).map((m) => (
                <button key={m} onClick={() => setDiffMode(m)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase ${diffMode === m ? "bg-ink text-white" : "bg-white border"}`}>{m} diff</button>
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <textarea rows={8} value={diffA} onChange={(e) => setDiffA(e.target.value)} className="p-3 bg-white border rounded-xl font-mono text-xs" />
              <textarea rows={8} value={diffB} onChange={(e) => setDiffB(e.target.value)} className="p-3 bg-white border rounded-xl font-mono text-xs" />
            </div>
            <div className="p-4 bg-white border border-hairline rounded-xl font-mono text-xs whitespace-pre-wrap leading-relaxed">
              {(diffMode === "lines" ? Diff.diffLines(diffA, diffB) : Diff.diffWords(diffA, diffB)).map((part, idx) => (
                <span key={idx} className={part.added ? "bg-emerald-100 text-emerald-900" : part.removed ? "bg-rose-100 text-rose-900 line-through" : ""}>{part.value}</span>
              ))}
            </div>
          </div>
        ) : engine === "text-studio" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 text-xs font-bold bg-surface-container p-3 rounded-xl border border-hairline">
              <span>Words: {wordsCount}</span>
              <span>Characters: {textInput.length}</span>
              <span>Lines: {textInput.split(/\r?\n/).length}</span>
              <span>Est. Read: ~{Math.max(1, Math.ceil(wordsCount / 220))} min</span>
            </div>
            <textarea rows={9} value={textInput} onChange={(e) => setTextInput(e.target.value)} className="w-full p-4 bg-white border border-hairline rounded-xl font-mono text-xs" />
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setTextInput((t) => Array.from(new Set(t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))).join("\n"))} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Dedupe Lines</button>
              <button onClick={() => setTextInput((t) => t.split(/\r?\n/).sort().join("\n"))} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Sort A–Z</button>
              <button onClick={() => setTextInput((t) => t.replace(/[^\S\n]+/g, " ").trim())} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Collapse Spaces</button>
              <button onClick={() => setTextInput((t) => t.toUpperCase())} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">UPPER</button>
              <button onClick={() => setTextInput((t) => t.toLowerCase())} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">lower</button>
              <button onClick={() => setTextInput((t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">slug-case</button>
              <button onClick={() => setTextInput((t) => (t.match(/https?:\/\/[^\s]+/gi) || []).join("\n"))} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Extract URLs</button>
              <button onClick={() => setTextInput((t) => (t.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).join("\n"))} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Extract Emails</button>
              <button onClick={() => setTextInput((t) => t.replace(/<[^>]+>/g, ""))} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Strip HTML</button>
              <button onClick={() => copyVal(textInput)} className="btn-brutalist text-xs py-1.5 px-3">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy</button>
            </div>
          </div>
        ) : (
          /* LATEX ACADEMIC STUDIO */
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <input value={paperTitle} onChange={(e) => setPaperTitle(e.target.value)} placeholder="Document Title" className="h-10 px-3 bg-white border rounded-xl text-sm font-bold" />
              <input value={paperAuthor} onChange={(e) => setPaperAuthor(e.target.value)} placeholder="Author / Institution" className="h-10 px-3 bg-white border rounded-xl text-sm" />
            </div>
            <textarea rows={12} value={paperBody} onChange={(e) => setPaperBody(e.target.value)} className="w-full p-4 bg-white border border-hairline rounded-xl font-mono text-xs" />
            <div className="flex gap-3">
              <button onClick={generateAcademicPdf} className="btn-brutalist"><Receipt className="w-4 h-4" /> Compile Serif Academic PDF</button>
              <button onClick={() => {
                const tex = `\\documentclass{article}\n\\title{${paperTitle}}\n\\author{${paperAuthor}}\n\\begin{document}\n\\maketitle\n${paperBody}\n\\end{document}`;
                const blob = new Blob([tex], { type: "text/plain" });
                setOutput({ blob, filename: "document.tex", mimeType: "text/plain", inputBytes: tex.length, outputBytes: blob.size });
              }} className="btn-brutalist-ghost">Export .TEX</button>
            </div>
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
