"use client";

import { useEffect, useState } from "react";
import JSZip from "jszip";
import { FolderArchive, FileArchive, Download, RefreshCw, Loader2, Trash2, CheckCircle2, AlertTriangle } from "lucide-react";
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

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function detectMagicType(bytes: Uint8Array): { type: string; mime: string } {
  if (bytes.length < 4) return { type: "Tiny / Empty File", mime: "application/octet-stream" };
  const hex = Array.from(bytes.slice(0, 12)).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  if (hex.startsWith("25504446")) return { type: "PDF Document (%PDF)", mime: "application/pdf" };
  if (hex.startsWith("89504E470D0A1A0A")) return { type: "PNG Image", mime: "image/png" };
  if (hex.startsWith("FFD8FF")) return { type: "JPEG Image", mime: "image/jpeg" };
  if (hex.startsWith("47494638")) return { type: "GIF Image", mime: "image/gif" };
  if (hex.startsWith("52494646") && hex.slice(16, 24) === "57454250") return { type: "WebP Image", mime: "image/webp" };
  if (hex.startsWith("504B0304")) return { type: "ZIP / Office OpenXML (DOCX/XLSX/APK)", mime: "application/zip" };
  if (hex.startsWith("1F8B08")) return { type: "GZIP Archive", mime: "application/gzip" };
  if (hex.startsWith("526172211A07")) return { type: "RAR Archive", mime: "application/vnd.rar" };
  if (hex.startsWith("377ABCAF271C")) return { type: "7-Zip Archive", mime: "application/x-7z-compressed" };
  if (hex.startsWith("494433") || hex.startsWith("FFFB") || hex.startsWith("FFF3")) return { type: "MP3 Audio", mime: "audio/mpeg" };
  if (hex.startsWith("52494646") && hex.slice(16, 24) === "57415645") return { type: "WAV Audio", mime: "audio/wav" };
  if (hex.startsWith("1A45DFA3")) return { type: "WebM / MKV Media", mime: "video/webm" };
  if (hex.slice(8, 16) === "66747970") return { type: "MP4 / MOV / AVIF Container (ftyp)", mime: "video/mp4" };
  if (hex.startsWith("4D5A")) return { type: "Windows Executable / DLL (PE MZ)", mime: "application/x-msdownload" };
  if (hex.startsWith("7F454C46")) return { type: "Linux ELF Binary", mime: "application/x-elf" };
  if (hex.startsWith("53514C6974652066")) return { type: "SQLite 3 Database", mime: "application/x-sqlite3" };
  const sampleText = bytes.slice(0, 512);
  const printable = sampleText.filter((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126)).length;
  if (printable / sampleText.length > 0.9) return { type: "UTF-8 / ASCII Text", mime: "text/plain" };
  return { type: "Binary / Unknown Data", mime: "application/octet-stream" };
}

function shannonEntropy(bytes: Uint8Array): number {
  const sample = bytes.slice(0, 65536);
  if (sample.length === 0) return 0;
  const freq = new Array(256).fill(0);
  for (const b of sample) freq[b]++;
  let ent = 0;
  for (const count of freq) {
    if (!count) continue;
    const p = count / sample.length;
    ent -= p * Math.log2(p);
  }
  return ent;
}

export function ArchiveToolsUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const initialTab = (tool.preset?.tab as string) || (tool.slug === "zip-extract" || tool.slug === "zip-browser" ? "extract" : "create");

  const [tab, setTab] = useState(initialTab);
  const [files, setFiles] = useState<{ file: File; path: string }[]>([]);
  const [archiveName, setArchiveName] = useState("share2me-bundle.zip");
  const [compression, setCompression] = useState<"STORE" | "DEFLATE">("DEFLATE");
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Extract state
  const [zipEntries, setZipEntries] = useState<{ name: string; dir: boolean; size: number; obj: JSZip.JSZipObject }[]>([]);

  // Batch Rename state
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [seqStart, setSeqStart] = useState(1);
  const [useSeq, setUseSeq] = useState(false);
  const [caseMode, setCaseMode] = useState<"keep" | "lower" | "upper" | "slug">("keep");

  // Duplicates & Compare state
  const [dupeGroups, setDupeGroups] = useState<{ hash: string; size: number; items: { file: File; path: string }[] }[]>([]);
  const [compareResult, setCompareResult] = useState<{ identical: boolean; diffCount: number; hashA: string; hashB: string } | null>(null);

  // File & Hex Inspector state
  const [inspectData, setInspectData] = useState<{
    name: string;
    size: number;
    magic: { type: string; mime: string };
    sha256: string;
    entropy: number;
    bytes: Uint8Array;
  } | null>(null);
  const [hexOffset, setHexOffset] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("source") === "tool") {
      loadToolOutput().then((f) => {
        if (f) handleIncomingFiles([f]);
      }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    setFiles([]);
    setOutput(null);
    setError(null);
    setZipEntries([]);
    setDupeGroups([]);
    setCompareResult(null);
    setInspectData(null);
    setHexOffset(0);
  };

  const handleIncomingFiles = async (list: File[]) => {
    setError(null);
    setOutput(null);

    if (engine === "zip-studio" && tab === "extract") {
      const f = list[0];
      if (!f) return;
      setLoading(true);
      try {
        const zip = await JSZip.loadAsync(f);
        const entries: { name: string; dir: boolean; size: number; obj: JSZip.JSZipObject }[] = [];
        zip.forEach((rel, obj) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const sz = (obj as any)._data?.uncompressedSize ?? 0;
          entries.push({ name: rel, dir: obj.dir, size: sz, obj });
        });
        setFiles([{ file: f, path: f.name }]);
        setZipEntries(entries);
      } catch {
        setError("Failed to open ZIP file. It may be corrupted or encrypted.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (engine === "file-inspector") {
      const f = list[0];
      if (!f) return;
      setLoading(true);
      try {
        const buf = await f.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const sha256 = await sha256Hex(buf);
        setInspectData({
          name: f.name,
          size: f.size,
          magic: detectMagicType(bytes),
          sha256,
          entropy: shannonEntropy(bytes),
          bytes,
        });
        setHexOffset(0);
        setFiles([{ file: f, path: f.name }]);
      } finally {
        setLoading(false);
      }
      return;
    }

    const mapped = list.map((file) => ({
      file,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      path: (file as any).webkitRelativePath || file.name,
    }));

    setFiles((prev) => {
      const next = engine === "file-analyzer" && tab === "compare" ? [...prev, ...mapped].slice(0, 2) : [...prev, ...mapped];
      if (engine === "file-analyzer" && tab === "duplicates") {
        void computeDuplicates(next);
      } else if (engine === "file-analyzer" && tab === "compare" && next.length === 2) {
        void computeCompare(next[0].file, next[1].file);
      }
      return next;
    });
  };

  const computeDuplicates = async (items: { file: File; path: string }[]) => {
    setLoading(true);
    try {
      const byHash = new Map<string, { hash: string; size: number; items: { file: File; path: string }[] }>();
      for (const item of items) {
        const hash = await sha256Hex(await item.file.arrayBuffer());
        const group = byHash.get(hash) || { hash, size: item.file.size, items: [] };
        group.items.push(item);
        byHash.set(hash, group);
      }
      setDupeGroups(Array.from(byHash.values()).filter((g) => g.items.length > 1));
    } finally {
      setLoading(false);
    }
  };

  const computeCompare = async (a: File, b: File) => {
    setLoading(true);
    try {
      const [bufA, bufB] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
      const [hashA, hashB] = await Promise.all([sha256Hex(bufA), sha256Hex(bufB)]);
      const ua = new Uint8Array(bufA), ub = new Uint8Array(bufB);
      let diffCount = Math.abs(ua.length - ub.length);
      const minLen = Math.min(ua.length, ub.length);
      for (let i = 0; i < minLen; i++) {
        if (ua[i] !== ub[i]) diffCount++;
      }
      setCompareResult({ identical: hashA === hashB, diffCount, hashA, hashB });
    } finally {
      setLoading(false);
    }
  };

  const createZip = async () => {
    if (files.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const zip = new JSZip();
      let totalIn = 0;
      for (const item of files) {
        totalIn += item.file.size;
        zip.file(item.path, item.file);
      }
      const blob = await zip.generateAsync({
        type: "blob",
        compression,
        compressionOptions: compression === "DEFLATE" ? { level: 6 } : undefined,
      });
      const safeName = (archiveName.trim() || "archive").replace(/\.zip$/i, "") + ".zip";
      setOutput({ blob, filename: safeName, mimeType: "application/zip", inputBytes: totalIn, outputBytes: blob.size });
    } catch (e) {
      setError((e as Error).message || "Failed to build ZIP.");
    } finally {
      setLoading(false);
    }
  };

  const computeRenamedName = (original: string, index: number): string => {
    const dot = original.lastIndexOf(".");
    let stem = dot > 0 ? original.slice(0, dot) : original;
    const ext = dot > 0 ? original.slice(dot) : "";
    if (findText) stem = stem.split(findText).join(replaceText);
    if (caseMode === "lower") stem = stem.toLowerCase();
    else if (caseMode === "upper") stem = stem.toUpperCase();
    else if (caseMode === "slug") stem = stem.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const seq = useSeq ? `-${String(seqStart + index).padStart(3, "0")}` : "";
    return `${prefix}${stem}${seq}${suffix}${ext}`;
  };

  const exportBatchRename = async () => {
    if (files.length === 0) return;
    setLoading(true);
    try {
      const zip = new JSZip();
      let totalIn = 0;
      files.forEach((item, idx) => {
        totalIn += item.file.size;
        zip.file(computeRenamedName(item.file.name, idx), item.file);
      });
      const blob = await zip.generateAsync({ type: "blob" });
      setOutput({ blob, filename: "renamed-files.zip", mimeType: "application/zip", inputBytes: totalIn, outputBytes: blob.size });
    } finally {
      setLoading(false);
    }
  };

  const extractSingle = async (entry: { name: string; obj: JSZip.JSZipObject }) => {
    const blob = await entry.obj.async("blob");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = entry.name.split("/").pop() || "file";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const PAGE_BYTES = 256;
  const hexSlice = inspectData ? inspectData.bytes.slice(hexOffset, hexOffset + PAGE_BYTES) : new Uint8Array(0);

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-6">
        {engine === "zip-studio" && (
          <div className="flex gap-2 border-b border-hairline pb-4">
            <button
              onClick={() => { setTab("create"); reset(); }}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === "create" ? "bg-ink text-white" : "bg-surface border border-hairline"}`}
            >
              <FolderArchive className="w-3.5 h-3.5 inline mr-1.5" /> Create ZIP
            </button>
            <button
              onClick={() => { setTab("extract"); reset(); }}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === "extract" ? "bg-ink text-white" : "bg-surface border border-hairline"}`}
            >
              <FileArchive className="w-3.5 h-3.5 inline mr-1.5" /> Browse &amp; Extract ZIP
            </button>
          </div>
        )}

        {output ? (
          <ActionPanel output={output} onReset={reset} />
        ) : (
          <>
            {files.length === 0 ? (
              <div className="space-y-3">
                <ToolDropZone
                  multiple={!(engine === "zip-studio" && tab === "extract") && engine !== "file-inspector"}
                  accept={engine === "zip-studio" && tab === "extract" ? ".zip,application/zip" : undefined}
                  label={engine === "zip-studio" && tab === "extract" ? "Drop a .zip archive to browse" : "Drop files here"}
                  sublabel="100% browser-native — files never touch a server"
                  onFilesSelected={handleIncomingFiles}
                />
                {(engine === "zip-studio" && tab === "create") || (engine === "file-analyzer" && tab === "duplicates") ? (
                  <div className="text-center">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-4 py-2 rounded-xl cursor-pointer hover:bg-indigo-100">
                      <FolderArchive className="w-4 h-4" /> Or select an entire Folder
                      <input
                        type="file"
                        className="hidden"
                        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
                        onChange={(e) => e.target.files && handleIncomingFiles(Array.from(e.target.files))}
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            ) : loading ? (
              <div className="py-12 flex flex-col items-center gap-3">
                <Loader2 className="w-7 h-7 animate-spin" />
                <p className="text-sm text-on-surface-variant">Processing locally…</p>
              </div>
            ) : (
              <div className="space-y-5">
                {error && <p className="text-sm text-rose-600 font-semibold">{error}</p>}

                {/* ZIP CREATE */}
                {engine === "zip-studio" && tab === "create" && (
                  <>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold block mb-1">Archive Filename</label>
                        <input
                          type="text"
                          value={archiveName}
                          onChange={(e) => setArchiveName(e.target.value)}
                          className="w-full h-10 px-3 bg-surface border border-hairline rounded-lg text-sm outline-none focus:border-ink"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold block mb-1">Compression</label>
                        <select
                          value={compression}
                          onChange={(e) => setCompression(e.target.value as "STORE" | "DEFLATE")}
                          className="w-full h-10 px-3 bg-surface border border-hairline rounded-lg text-sm outline-none"
                        >
                          <option value="DEFLATE">Balanced DEFLATE (Smaller ZIP)</option>
                          <option value="STORE">Fast STORE (No recompression)</option>
                        </select>
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto border border-hairline rounded-xl divide-y divide-hairline bg-white">
                      {files.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between px-4 py-2 text-xs">
                          <span className="font-mono truncate pr-3">{item.path}</span>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-on-surface-variant">{formatBytes(item.file.size)}</span>
                            <button onClick={() => setFiles((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 hover:text-rose-700">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button onClick={createZip} className="btn-brutalist">
                        <FolderArchive className="w-4 h-4" /> Create ZIP ({files.length} files)
                      </button>
                      <button onClick={reset} className="btn-brutalist-ghost"><RefreshCw className="w-4 h-4" /> Reset</button>
                    </div>
                  </>
                )}

                {/* ZIP EXTRACT */}
                {engine === "zip-studio" && tab === "extract" && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold">{files[0]?.file.name} ({zipEntries.filter((e) => !e.dir).length} files)</p>
                      <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3"><RefreshCw className="w-3.5 h-3.5" /> Open Another ZIP</button>
                    </div>
                    <div className="max-h-96 overflow-y-auto border border-hairline rounded-xl divide-y divide-hairline bg-white">
                      {zipEntries.map((entry) => (
                        <div key={entry.name} className="flex items-center justify-between px-4 py-2.5 text-xs">
                          <span className="font-mono truncate pr-4">{entry.dir ? `📁 ${entry.name}` : entry.name}</span>
                          {!entry.dir && (
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-on-surface-variant">{formatBytes(entry.size)}</span>
                              <button onClick={() => extractSingle(entry)} className="px-2.5 py-1 rounded-lg bg-ink text-white font-bold flex items-center gap-1">
                                <Download className="w-3 h-3" /> Save
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* BATCH RENAME */}
                {engine === "batch-rename" && (
                  <>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <input value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Prefix (e.g. final-)" className="h-10 px-3 bg-surface border border-hairline rounded-lg text-sm" />
                      <input value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="Suffix (e.g. -v2)" className="h-10 px-3 bg-surface border border-hairline rounded-lg text-sm" />
                      <select value={caseMode} onChange={(e) => setCaseMode(e.target.value as typeof caseMode)} className="h-10 px-3 bg-surface border border-hairline rounded-lg text-sm">
                        <option value="keep">Keep Original Case</option>
                        <option value="lower">lowercase</option>
                        <option value="upper">UPPERCASE</option>
                        <option value="slug">kebab-slug</option>
                      </select>
                      <input value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Find text in name" className="h-10 px-3 bg-surface border border-hairline rounded-lg text-sm" />
                      <input value={replaceText} onChange={(e) => setReplaceText(e.target.value)} placeholder="Replace with" className="h-10 px-3 bg-surface border border-hairline rounded-lg text-sm" />
                      <label className="flex items-center gap-2 text-xs font-semibold px-3 border border-hairline rounded-lg bg-white">
                        <input type="checkbox" checked={useSeq} onChange={(e) => setUseSeq(e.target.checked)} />
                        Add -001 numbering (start {seqStart})
                        {useSeq && <input type="number" min="0" value={seqStart} onChange={(e) => setSeqStart(Number(e.target.value))} className="w-12 px-1 border rounded" />}
                      </label>
                    </div>
                    <div className="max-h-60 overflow-y-auto border border-hairline rounded-xl divide-y divide-hairline bg-white">
                      {files.map((f, i) => (
                        <div key={i} className="grid grid-cols-2 gap-3 px-4 py-2 text-xs">
                          <span className="truncate text-on-surface-variant">{f.file.name}</span>
                          <span className="truncate font-bold text-emerald-700">→ {computeRenamedName(f.file.name, i)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-3">
                      <button onClick={exportBatchRename} className="btn-brutalist">Package Renamed ZIP</button>
                      <button onClick={reset} className="btn-brutalist-ghost">Reset</button>
                    </div>
                  </>
                )}

                {/* DUPLICATE FINDER */}
                {engine === "file-analyzer" && tab === "duplicates" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold">Scanned {files.length} files · Found {dupeGroups.length} duplicate group(s)</p>
                      <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3">Scan Again</button>
                    </div>
                    {dupeGroups.length === 0 ? (
                      <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5" /> All {files.length} files are unique! No identical duplicates found.
                      </div>
                    ) : (
                      dupeGroups.map((g) => (
                        <div key={g.hash} className="p-4 rounded-xl border border-amber-300 bg-amber-50/70 space-y-2">
                          <div className="flex justify-between text-xs font-bold text-amber-900">
                            <span>{g.items.length} identical copies ({formatBytes(g.size)} each)</span>
                            <span className="font-mono">SHA-256: {g.hash.slice(0, 16)}…</span>
                          </div>
                          {g.items.map((it, idx) => (
                            <p key={idx} className="text-xs font-mono text-amber-800 truncate">{it.path}</p>
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* FILE COMPARE */}
                {engine === "file-analyzer" && tab === "compare" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold">{files.length === 1 ? "Drop 1 more file to compare" : `${files[0].file.name} vs ${files[1].file.name}`}</p>
                      <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3">Reset</button>
                    </div>
                    {files.length < 2 && (
                      <ToolDropZone label="Drop the second file to compare" onFilesSelected={(more) => handleIncomingFiles(more)} />
                    )}
                    {compareResult && (
                      <div className={`p-5 rounded-xl border ${compareResult.identical ? "bg-emerald-50 border-emerald-300 text-emerald-900" : "bg-rose-50 border-rose-300 text-rose-900"} space-y-2`}>
                        <div className="flex items-center gap-2 text-base font-bold">
                          {compareResult.identical ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                          {compareResult.identical ? "Byte-for-Byte Identical (100% Match)" : `Files Differ (${compareResult.diffCount.toLocaleString()} byte differences)`}
                        </div>
                        <p className="text-xs font-mono break-all">File A SHA-256: {compareResult.hashA}</p>
                        <p className="text-xs font-mono break-all">File B SHA-256: {compareResult.hashB}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* FILE & HEX INSPECTOR */}
                {engine === "file-inspector" && inspectData && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold">{inspectData.name} ({formatBytes(inspectData.size)})</h3>
                      <button onClick={reset} className="btn-brutalist-ghost text-xs py-1.5 px-3">Inspect Another</button>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl border border-hairline bg-white">
                        <p className="text-[11px] font-semibold uppercase text-on-surface-variant">Detected Format</p>
                        <p className="text-sm font-bold mt-0.5">{inspectData.magic.type}</p>
                        <p className="text-[11px] font-mono text-on-surface-variant">{inspectData.magic.mime}</p>
                      </div>
                      <div className="p-3 rounded-xl border border-hairline bg-white">
                        <p className="text-[11px] font-semibold uppercase text-on-surface-variant">Entropy (0–8 bits)</p>
                        <p className="text-sm font-bold mt-0.5">{inspectData.entropy.toFixed(3)} / 8.000</p>
                        <p className="text-[11px] text-on-surface-variant">{inspectData.entropy > 7.4 ? "Compressed or Encrypted" : "Structured / Uncompressed"}</p>
                      </div>
                      <div className="p-3 rounded-xl border border-hairline bg-white">
                        <p className="text-[11px] font-semibold uppercase text-on-surface-variant">SHA-256</p>
                        <p className="text-[11px] font-mono break-all mt-0.5">{inspectData.sha256}</p>
                      </div>
                    </div>

                    <div className="border border-hairline rounded-xl bg-[#0f1015] text-emerald-300 p-4 font-mono text-xs overflow-x-auto space-y-1">
                      <div className="flex items-center justify-between text-white/70 pb-2 border-b border-white/10 mb-2">
                        <span>Hex &amp; ASCII View (Offset {hexOffset} – {Math.min(inspectData.size, hexOffset + PAGE_BYTES)})</span>
                        <div className="flex gap-2">
                          <button disabled={hexOffset === 0} onClick={() => setHexOffset((o) => Math.max(0, o - PAGE_BYTES))} className="px-2 py-0.5 rounded bg-white/10 disabled:opacity-30">Prev</button>
                          <button disabled={hexOffset + PAGE_BYTES >= inspectData.size} onClick={() => setHexOffset((o) => o + PAGE_BYTES)} className="px-2 py-0.5 rounded bg-white/10 disabled:opacity-30">Next</button>
                        </div>
                      </div>
                      {Array.from({ length: Math.ceil(hexSlice.length / 16) }, (_, row) => {
                        const rowBytes = hexSlice.slice(row * 16, row * 16 + 16);
                        const addr = (hexOffset + row * 16).toString(16).padStart(8, "0");
                        const hexCols = Array.from(rowBytes).map((b) => b.toString(16).padStart(2, "0")).join(" ").padEnd(47, " ");
                        const ascii = Array.from(rowBytes).map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : ".")).join("");
                        return (
                          <div key={row} className="whitespace-pre">
                            <span className="text-slate-400">{addr}</span>  <span>{hexCols}</span>  <span className="text-amber-300">|{ascii}|</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </ToolChrome>
  );
}
