"use client";

import { useEffect, useState } from "react";
import Papa from "papaparse";
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { FileSpreadsheet, Braces, Copy, Check, Download, Database, BarChart3 } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";

function inferTsInterface(obj: unknown, name = "RootObject"): string {
  if (Array.isArray(obj)) return obj.length ? inferTsInterface(obj[0], name) : `export type ${name} = unknown[];`;
  if (typeof obj !== "object" || obj === null) return `export type ${name} = ${typeof obj};`;
  const fields = Object.entries(obj).map(([k, v]) => {
    const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : `"${k}"`;
    const type = Array.isArray(v) ? (v.length ? `${typeof v[0]}[]` : "unknown[]") : v === null ? "null" : typeof v === "object" ? "Record<string, unknown>" : typeof v;
    return `  ${safeKey}: ${type};`;
  });
  return `export interface ${name} {\n${fields.join("\n")}\n}`;
}

export function DataStudioUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [copied, setCopied] = useState(false);

  // CSV Studio
  const [csvRaw, setCsvRaw] = useState("month,transfers,mb_volume\nAug,75,29.7\nSep,32,82.1\nOct,4,13.6\nNov,5,2.9");
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([]);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvView, setCsvView] = useState<"table" | "chart">("table");
  const [chartType, setChartType] = useState<"bar" | "line">("bar");

  // JSON Studio
  const [jsonText, setJsonText] = useState('{\n  "platform": "Share2Me",\n  "features": ["P2P", "PrintShop", "Tools"],\n  "encrypted": true\n}');
  const [jsonErr, setJsonErr] = useState<string | null>(null);
  const [jsonOut, setJsonOut] = useState("");

  // Mock Data
  const [mockCount, setMockCount] = useState(25);
  const [mockFmt, setMockFmt] = useState<"json" | "csv" | "sql">("json");
  const [mockOut, setMockOut] = useState("");

  // Statistics
  const [statsInput, setStatsInput] = useState("12, 18, 22, 22, 29, 34, 41, 45, 58, 92");

  useEffect(() => {
    if (engine !== "csv-studio") return;
    const parsed = Papa.parse<Record<string, string>>(csvRaw.trim(), { header: true, skipEmptyLines: true });
    setCsvHeaders(parsed.meta.fields || []);
    setCsvRows(parsed.data || []);
  }, [csvRaw, engine]);

  useEffect(() => {
    if (engine !== "json-studio") return;
    try {
      const parsed = JSON.parse(jsonText);
      setJsonErr(null);
      setJsonOut(JSON.stringify(parsed, null, 2));
    } catch (e) {
      setJsonErr((e as Error).message);
    }
  }, [jsonText, engine]);

  const runGenerateMock = () => {
    const names = ["Aarav", "Priya", "Rohan", "Ananya", "Vikram", "Neha", "Kabir", "Meera"];
    const cities = ["Mumbai", "Bengaluru", "Delhi", "Pune", "Hyderabad", "Chennai"];
    const rows = Array.from({ length: Math.min(1000, Math.max(1, mockCount)) }, (_, i) => ({
      id: i + 1,
      name: `${names[i % names.length]} User`,
      email: `${names[i % names.length].toLowerCase()}${i + 1}@example.com`,
      city: cities[i % cities.length],
      amount: Number((150 + ((i * 73) % 950)).toFixed(2)),
    }));
    if (mockFmt === "json") setMockOut(JSON.stringify(rows, null, 2));
    else if (mockFmt === "csv") setMockOut(Papa.unparse(rows));
    else setMockOut(rows.map((r) => `INSERT INTO users (id, name, email, city, amount) VALUES (${r.id}, '${r.name}', '${r.email}', '${r.city}', ${r.amount});`).join("\n"));
  };

  useEffect(() => {
    if (engine === "mock-data") runGenerateMock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, mockCount, mockFmt]);

  const nums = statsInput.split(/[\s,;]+/).map(Number).filter((n) => !isNaN(n)).sort((a, b) => a - b);
  const mean = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
  const median = nums.length ? (nums.length % 2 ? nums[Math.floor(nums.length / 2)] : (nums[nums.length / 2 - 1] + nums[nums.length / 2]) / 2) : 0;
  const variance = nums.length ? nums.reduce((s, n) => s + (n - mean) ** 2, 0) / nums.length : 0;
  const stdDev = Math.sqrt(variance);

  const numericCol = csvHeaders.find((h) => csvRows.length && !isNaN(Number(csvRows[0][h]))) || csvHeaders[1] || csvHeaders[0];
  const labelCol = csvHeaders[0] || "";
  const chartData = csvRows.slice(0, 40).map((r) => ({ ...r, [numericCol]: Number(r[numericCol]) || 0 }));

  const copyStr = (s: string) => {
    navigator.clipboard.writeText(s);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-5">
        {output ? (
          <ActionPanel output={output} onReset={() => setOutput(null)} />
        ) : engine === "csv-studio" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div className="flex gap-2">
                <button onClick={() => setCsvView("table")} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${csvView === "table" ? "bg-ink text-white" : "bg-white border"}`}><FileSpreadsheet className="w-3.5 h-3.5 inline mr-1" /> Table ({csvRows.length} rows)</button>
                <button onClick={() => setCsvView("chart")} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${csvView === "chart" ? "bg-ink text-white" : "bg-white border"}`}><BarChart3 className="w-3.5 h-3.5 inline mr-1" /> Recharts</button>
              </div>
              <label className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white border cursor-pointer">
                Load .CSV / .TSV File
                <input type="file" accept=".csv,.tsv,text/csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsvRaw(await f.text()); }} />
              </label>
            </div>
            <textarea rows={5} value={csvRaw} onChange={(e) => setCsvRaw(e.target.value)} className="w-full p-3 bg-white border rounded-xl font-mono text-xs" />

            {csvView === "table" ? (
              <div className="overflow-x-auto max-h-72 border border-hairline rounded-xl bg-white">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface-container border-b">
                    <tr>{csvHeaders.map((h) => <th key={h} className="px-3 py-2 font-bold">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y">
                    {csvRows.slice(0, 100).map((row, idx) => (
                      <tr key={idx}>{csvHeaders.map((h) => <td key={h} className="px-3 py-2 font-mono">{row[h]}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-3 bg-white p-4 rounded-xl border border-hairline">
                <div className="flex gap-2">
                  <button onClick={() => setChartType("bar")} className={`px-3 py-1 rounded text-xs font-bold ${chartType === "bar" ? "bg-ink text-white" : "bg-surface-container"}`}>Bar Chart</button>
                  <button onClick={() => setChartType("line")} className={`px-3 py-1 rounded text-xs font-bold ${chartType === "line" ? "bg-ink text-white" : "bg-surface-container"}`}>Line Chart</button>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartType === "bar" ? (
                      <BarChart data={chartData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={labelCol} /><YAxis /><Tooltip /><Bar dataKey={numericCol} fill="#6366f1" radius={[6, 6, 0, 0]} /></BarChart>
                    ) : (
                      <LineChart data={chartData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={labelCol} /><YAxis /><Tooltip /><Line type="monotone" dataKey={numericCol} stroke="#10b981" strokeWidth={2.5} /></LineChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button onClick={() => {
                const seen = new Set<string>();
                const deduped = csvRows.filter((r) => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
                setCsvRaw(Papa.unparse(deduped));
              }} className="btn-brutalist-ghost text-xs py-1.5 px-3">Remove Duplicate Rows</button>
              <button onClick={() => {
                const blob = new Blob([JSON.stringify(csvRows, null, 2)], { type: "application/json" });
                setOutput({ blob, filename: "converted.json", mimeType: "application/json", inputBytes: csvRaw.length, outputBytes: blob.size });
              }} className="btn-brutalist"><Download className="w-4 h-4" /> Export JSON &amp; Share</button>
            </div>
          </div>
        ) : engine === "json-studio" ? (
          <div className="space-y-4">
            {jsonErr && <p className="text-xs text-rose-600 font-bold">Syntax Error: {jsonErr}</p>}
            <div className="grid md:grid-cols-2 gap-4">
              <textarea rows={13} value={jsonText} onChange={(e) => setJsonText(e.target.value)} className="p-4 bg-white border border-hairline rounded-xl font-mono text-xs" />
              <textarea readOnly rows={13} value={jsonOut} className="p-4 bg-[#0f1015] text-emerald-300 border rounded-xl font-mono text-xs" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => { try { setJsonText(JSON.stringify(JSON.parse(jsonText), null, 2)); } catch {} }} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Beautify (2sp)</button>
              <button onClick={() => { try { setJsonText(JSON.stringify(JSON.parse(jsonText))); } catch {} }} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">Minify</button>
              <button onClick={() => { try { setJsonOut(inferTsInterface(JSON.parse(jsonText), "Payload")); } catch {} }} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold"><Braces className="w-3.5 h-3.5 inline mr-1" /> → TypeScript</button>
              <button onClick={() => {
                try {
                  const arr = JSON.parse(jsonText);
                  setJsonOut(Papa.unparse(Array.isArray(arr) ? arr : [arr]));
                } catch {}
              }} className="px-3 py-1.5 bg-white border rounded-lg text-xs font-bold">→ CSV</button>
              <button onClick={() => copyStr(jsonOut)} className="btn-brutalist text-xs py-1.5 px-3">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy Output</button>
            </div>
          </div>
        ) : engine === "mock-data" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 items-center">
              <label className="text-xs font-bold">Rows <input type="number" min="1" max="1000" value={mockCount} onChange={(e) => setMockCount(Number(e.target.value))} className="w-20 h-9 px-2 bg-white border rounded-lg ml-1" /></label>
              {(["json", "csv", "sql"] as const).map((f) => (
                <button key={f} onClick={() => setMockFmt(f)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase ${mockFmt === f ? "bg-ink text-white" : "bg-white border"}`}>{f}</button>
              ))}
              <button onClick={runGenerateMock} className="btn-brutalist text-xs py-1.5 px-3"><Database className="w-3.5 h-3.5" /> Regenerate</button>
            </div>
            <textarea readOnly rows={12} value={mockOut} className="w-full p-4 bg-[#0f1015] text-emerald-300 font-mono text-xs rounded-xl" />
            <button onClick={() => {
              const mime = mockFmt === "json" ? "application/json" : mockFmt === "csv" ? "text/csv" : "application/sql";
              const blob = new Blob([mockOut], { type: mime });
              setOutput({ blob, filename: `mock-data.${mockFmt}`, mimeType: mime, inputBytes: blob.size, outputBytes: blob.size });
            }} className="btn-brutalist"><Download className="w-4 h-4" /> Export &amp; Share</button>
          </div>
        ) : (
          /* STATS STUDIO */
          <div className="space-y-4">
            <textarea rows={4} value={statsInput} onChange={(e) => setStatsInput(e.target.value)} placeholder="Paste comma or space separated numbers…" className="w-full p-3 bg-white border rounded-xl font-mono text-sm" />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: "Count", val: nums.length },
                { label: "Mean", val: mean.toFixed(2) },
                { label: "Median", val: median.toFixed(2) },
                { label: "Std Dev (σ)", val: stdDev.toFixed(2) },
                { label: "Min", val: nums[0] ?? 0 },
                { label: "Max", val: nums[nums.length - 1] ?? 0 },
              ].map((s) => (
                <div key={s.label} className="p-3 bg-white border border-hairline rounded-xl">
                  <p className="text-[11px] font-semibold uppercase text-on-surface-variant">{s.label}</p>
                  <p className="text-lg font-bold mt-0.5">{s.val}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
