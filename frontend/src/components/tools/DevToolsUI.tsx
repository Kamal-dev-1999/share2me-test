"use client";

import { useEffect, useState } from "react";
import * as jose from "jose";
import * as yaml from "js-yaml";
import { Copy, Check, Download, Play, ShieldCheck, RefreshCw } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";

export function DevToolsUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [copied, setCopied] = useState(false);

  // Code to Image
  const [codeSnippet, setCodeSnippet] = useState(`async function encryptChunk(key, data) {\n  const iv = crypto.getRandomValues(new Uint8Array(12));\n  return crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);\n}`);
  const [codeTitle, setCodeTitle] = useState("crypto.ts");
  const [codeTheme, setCodeTheme] = useState(0);

  // Regex Tester
  const [regexPat, setRegexPat] = useState("\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}\\b");
  const [regexFlags, setRegexFlags] = useState("g");
  const [regexInput, setRegexInput] = useState("Emails: dev@share2me.in, support@acme.org");

  // JWT
  const [jwtToken, setJwtToken] = useState("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzAxIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzAwMDAwMDAwfQ.signature");
  const [jwtSecret, setJwtSecret] = useState("my-super-secret-key");
  const [jwtPayload, setJwtPayload] = useState('{\n  "sub": "user_01",\n  "role": "admin"\n}');
  const [jwtStatus, setJwtStatus] = useState<string | null>(null);

  // Encoding / URL Cleaner
  const [encTab, setEncTab] = useState((tool.preset?.tab as string) || "base64");
  const [encIn, setEncIn] = useState("https://share2me.in/?utm_source=twitter&utm_medium=social&ref=abc&fbclid=12345");
  const [encOut, setEncOut] = useState("");

  // Formatters
  const [fmtTab, setFmtTab] = useState<"yaml" | "sql" | "xml" | "cron" | "time" | "uuid" | "subnet">("yaml");
  const [fmtIn, setFmtIn] = useState("server:\n  host: 10.0.1.218\n  port: 8000");
  const [fmtOut, setFmtOut] = useState("");
  const [cronExpr, setCronExpr] = useState("0 */6 * * *");
  const [unixVal, setUnixVal] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [cidrVal, setCidrVal] = useState("10.0.1.0/24");

  // HTTP / cURL
  const [curlText, setCurlText] = useState(`curl -X POST https://api.example.com/v1/items -H "Content-Type: application/json" -d '{"name":"test"}'`);
  const [httpMethod, setHttpMethod] = useState("GET");
  const [httpUrl, setHttpUrl] = useState("https://httpbin.org/get");
  const [httpRes, setHttpRes] = useState("");

  // HTML Sandbox
  const [playHtml, setPlayHtml] = useState("<div class='card'><h2>Hello Share2Me!</h2><p>Live sandboxed HTML + CSS + JS</p></div>");
  const [playCss, setPlayCss] = useState("body{font-family:sans-serif;padding:24px;background:#f8fafc}.card{padding:20px;background:#fff;border-radius:16px;border:1px solid #e2e8f0}");
  const [playJs, setPlayJs] = useState("console.log('Sandbox ready');");

  const copyStr = (s: string) => {
    navigator.clipboard.writeText(s);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  // Code-to-Image canvas render
  const renderCodePng = () => {
    const lines = codeSnippet.split("\n");
    const width = 920;
    const lineH = 26;
    const winH = Math.max(220, lines.length * lineH + 90);
    const pad = 64;
    const c = document.createElement("canvas");
    c.width = width + pad * 2;
    c.height = winH + pad * 2;
    const ctx = c.getContext("2d")!;

    const grads = [
      ["#6366f1", "#ec4899"],
      ["#0ea5e9", "#10b981"],
      ["#f97316", "#eab308"],
      ["#1e293b", "#0f172a"],
    ][codeTheme];
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, grads[0]);
    g.addColorStop(1, grads[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(pad, pad, width, winH, 18);
    ctx.fill();
    ctx.restore();

    ["#ef4444", "#f59e0b", "#22c55e"].forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(pad + 26 + i * 20, pad + 24, 6, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 13px Inter, sans-serif";
    ctx.fillText(codeTitle || "snippet.ts", pad + 100, pad + 29);

    ctx.font = "15px Menlo, Monaco, Consolas, monospace";
    lines.forEach((ln, idx) => {
      ctx.fillStyle = "#475569";
      ctx.fillText(String(idx + 1).padStart(2, " "), pad + 22, pad + 68 + idx * lineH);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(ln.slice(0, 88), pad + 60, pad + 68 + idx * lineH);
    });

    c.toBlob((blob) => {
      if (blob) setOutput({ blob, filename: "code-snippet.png", mimeType: "image/png", inputBytes: blob.size, outputBytes: blob.size });
      c.width = 0;
      c.height = 0;
    }, "image/png");
  };

  // JWT Decode helpers
  let decodedHeader = "", decodedBody = "";
  try {
    decodedHeader = JSON.stringify(jose.decodeProtectedHeader(jwtToken), null, 2);
    decodedBody = JSON.stringify(jose.decodeJwt(jwtToken), null, 2);
  } catch {
    decodedHeader = "Invalid JWT header";
  }

  // URL Cleaner & Encoders
  useEffect(() => {
    if (engine !== "encoding-studio") return;
    try {
      if (encTab === "url") {
        const u = new URL(encIn.trim());
        const trackers = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "mc_eid", "ref"];
        trackers.forEach((k) => u.searchParams.delete(k));
        setEncOut(u.toString());
      } else if (encTab === "base64") {
        setEncOut(btoa(unescape(encodeURIComponent(encIn))));
      } else if (encTab === "hex") {
        setEncOut(Array.from(new TextEncoder().encode(encIn)).map((b) => b.toString(16).padStart(2, "0")).join(" "));
      } else {
        setEncOut(encIn.replace(/[a-zA-Z]/g, (ch) => {
          const base = ch <= "Z" ? 65 : 97;
          return String.fromCharCode(((ch.charCodeAt(0) - base + 13) % 26) + base);
        }));
      }
    } catch {
      setEncOut("Invalid input for current mode.");
    }
  }, [encIn, encTab, engine]);

  const regexMatches = (() => {
    try {
      const re = new RegExp(regexPat, regexFlags.includes("g") ? regexFlags : `${regexFlags}g`);
      return Array.from(regexInput.matchAll(re)).map((m) => m[0]);
    } catch {
      return null;
    }
  })();

  const computeSubnetInfo = (cidr: string) => {
    const m = cidr.trim().match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/);
    if (!m) return "Enter IPv4 CIDR like 192.168.1.0/24";
    const ip = ((+m[1] << 24) | (+m[2] << 16) | (+m[3] << 8) | +m[4]) >>> 0;
    const prefix = Math.min(32, Math.max(0, +m[5]));
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    const net = (ip & mask) >>> 0;
    const bcast = (net | ~mask) >>> 0;
    const toStr = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
    const hosts = prefix >= 31 ? (prefix === 32 ? 1 : 2) : Math.pow(2, 32 - prefix) - 2;
    return `Network: ${toStr(net)}\nBroadcast: ${toStr(bcast)}\nMask: ${toStr(mask)}\nUsable Hosts: ${hosts.toLocaleString()}`;
  };

  const sandboxSrcDoc = `<!doctype html><html><head><style>${playCss}</style></head><body>${playHtml}<script>try{${playJs.replace(/<\/script>/gi, "<\\/script>")}}catch(e){document.body.innerHTML+='<pre style="color:red">'+e+'</pre>'}</script></body></html>`;

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-5">
        {output ? (
          <ActionPanel output={output} onReset={() => setOutput(null)} />
        ) : engine === "code-to-image" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 items-center">
              <input value={codeTitle} onChange={(e) => setCodeTitle(e.target.value)} placeholder="Filename" className="h-9 px-3 bg-white border rounded-xl text-xs font-semibold" />
              {[0, 1, 2, 3].map((i) => (
                <button key={i} onClick={() => setCodeTheme(i)} className={`px-3 py-1 rounded-lg text-xs font-bold ${codeTheme === i ? "bg-ink text-white" : "bg-white border"}`}>Theme {i + 1}</button>
              ))}
            </div>
            <textarea rows={9} value={codeSnippet} onChange={(e) => setCodeSnippet(e.target.value)} className="w-full p-4 bg-[#0f172a] text-slate-100 font-mono text-xs rounded-2xl" />
            <button onClick={renderCodePng} className="btn-brutalist"><Download className="w-4 h-4" /> Export 2× Code PNG &amp; Share</button>
          </div>
        ) : engine === "regex-studio" ? (
          <div className="space-y-4">
            <div className="flex gap-2">
              <input value={regexPat} onChange={(e) => setRegexPat(e.target.value)} placeholder="Regex pattern" className="flex-1 h-10 px-3 bg-white border rounded-xl font-mono text-sm" />
              <input value={regexFlags} onChange={(e) => setRegexFlags(e.target.value)} placeholder="Flags" className="w-20 h-10 px-3 bg-white border rounded-xl font-mono text-sm" />
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {[
                { label: "Emails", pat: "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}" },
                { label: "URLs", pat: "https?:\\/\\/[^\\s]+" },
                { label: "IPv4", pat: "\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b" },
                { label: "PAN (IN)", pat: "\\b[A-Z]{5}\\d{4}[A-Z]\\b" },
              ].map((p) => (
                <button key={p.label} onClick={() => setRegexPat(p.pat)} className="px-2.5 py-1 rounded bg-white border font-bold">{p.label}</button>
              ))}
            </div>
            <textarea rows={5} value={regexInput} onChange={(e) => setRegexInput(e.target.value)} className="w-full p-3 bg-white border rounded-xl font-mono text-xs" />
            <div className="p-4 rounded-xl bg-surface-container border text-xs">
              {regexMatches === null ? <span className="text-rose-600 font-bold">Invalid regular expression</span> : (
                <>
                  <p className="font-bold mb-2">{regexMatches.length} match(es) found:</p>
                  <div className="flex flex-wrap gap-1.5">{regexMatches.map((m, i) => <span key={i} className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-mono">{m}</span>)}</div>
                </>
              )}
            </div>
          </div>
        ) : engine === "jwt-studio" ? (
          <div className="space-y-4">
            <textarea rows={4} value={jwtToken} onChange={(e) => setJwtToken(e.target.value)} className="w-full p-3 bg-white border rounded-xl font-mono text-xs" />
            <div className="grid md:grid-cols-2 gap-4">
              <pre className="p-3 bg-[#0f1015] text-sky-300 rounded-xl font-mono text-xs overflow-auto">{decodedHeader}</pre>
              <pre className="p-3 bg-[#0f1015] text-emerald-300 rounded-xl font-mono text-xs overflow-auto">{decodedBody}</pre>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <input value={jwtSecret} onChange={(e) => setJwtSecret(e.target.value)} placeholder="HS256 Secret" className="h-9 px-3 bg-white border rounded-xl text-xs font-mono" />
              <button onClick={async () => {
                try {
                  await jose.jwtVerify(jwtToken.trim(), new TextEncoder().encode(jwtSecret));
                  setJwtStatus("✓ Valid HS256 Signature");
                } catch {
                  setJwtStatus("✗ Invalid signature for this secret");
                }
              }} className="btn-brutalist-ghost text-xs py-1.5 px-3"><ShieldCheck className="w-3.5 h-3.5" /> Verify Signature</button>
              <button onClick={async () => {
                try {
                  const obj = JSON.parse(jwtPayload);
                  const signed = await new jose.SignJWT(obj).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("2h").sign(new TextEncoder().encode(jwtSecret));
                  setJwtToken(signed);
                  setJwtStatus("Signed new 2h HS256 JWT!");
                } catch {
                  setJwtStatus("Invalid JSON payload for signing");
                }
              }} className="btn-brutalist text-xs py-1.5 px-3">Sign New JWT</button>
              {jwtStatus && <span className="text-xs font-bold">{jwtStatus}</span>}
            </div>
            <textarea rows={4} value={jwtPayload} onChange={(e) => setJwtPayload(e.target.value)} className="w-full p-3 bg-white border rounded-xl font-mono text-xs" />
          </div>
        ) : engine === "encoding-studio" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[{ id: "url", label: "URL / UTM Cleaner" }, { id: "base64", label: "Base64 Encode" }, { id: "hex", label: "UTF-8 Hex" }, { id: "rot13", label: "ROT13" }].map((t) => (
                <button key={t.id} onClick={() => setEncTab(t.id)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${encTab === t.id ? "bg-ink text-white" : "bg-white border"}`}>{t.label}</button>
              ))}
            </div>
            <textarea rows={4} value={encIn} onChange={(e) => setEncIn(e.target.value)} className="w-full p-3 bg-white border rounded-xl font-mono text-xs" />
            <div className="p-4 bg-[#0f1015] text-emerald-300 rounded-xl font-mono text-xs break-all flex justify-between items-start gap-3">
              <span>{encOut}</span>
              <button onClick={() => copyStr(encOut)} className="px-2.5 py-1 bg-white/15 text-white rounded text-xs shrink-0">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}</button>
            </div>
            {encTab === "base64" && (
              <button onClick={() => {
                try { setEncIn(decodeURIComponent(escape(atob(encIn.trim())))); } catch {}
              }} className="btn-brutalist-ghost text-xs py-1.5 px-3">Decode Base64 Input</button>
            )}
          </div>
        ) : engine === "dev-formatters" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(["yaml", "sql", "cron", "time", "uuid", "subnet"] as const).map((t) => (
                <button key={t} onClick={() => setFmtTab(t)} className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase ${fmtTab === t ? "bg-ink text-white" : "bg-white border"}`}>{t}</button>
              ))}
            </div>
            {fmtTab === "yaml" && (
              <div className="space-y-3">
                <div className="grid md:grid-cols-2 gap-4">
                  <textarea rows={10} value={fmtIn} onChange={(e) => setFmtIn(e.target.value)} className="p-3 bg-white border rounded-xl font-mono text-xs" />
                  <textarea readOnly rows={10} value={fmtOut} className="p-3 bg-[#0f1015] text-emerald-300 rounded-xl font-mono text-xs" />
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { try { setFmtOut(JSON.stringify(yaml.load(fmtIn), null, 2)); } catch (e) { setFmtOut(String(e)); } }} className="btn-brutalist text-xs py-1.5 px-3">YAML → JSON</button>
                  <button onClick={() => { try { setFmtOut(yaml.dump(JSON.parse(fmtIn))); } catch (e) { setFmtOut(String(e)); } }} className="btn-brutalist-ghost text-xs py-1.5 px-3">JSON → YAML</button>
                </div>
              </div>
            )}
            {fmtTab === "sql" && (
              <div className="space-y-3">
                <textarea rows={6} value={fmtIn} onChange={(e) => setFmtIn(e.target.value)} placeholder="SELECT id, name FROM users WHERE active = true ORDER BY created_at DESC;" className="w-full p-3 bg-white border rounded-xl font-mono text-xs" />
                <div className="flex gap-2">
                  <button onClick={() => setFmtOut(fmtIn.replace(/\s+/g, " ").replace(/\b(SELECT|FROM|WHERE|JOIN|LEFT JOIN|GROUP BY|ORDER BY|HAVING|LIMIT)\b/gi, "\n$1").trim())} className="btn-brutalist text-xs py-1.5 px-3">Format SQL</button>
                  <button onClick={() => setFmtOut(fmtIn.replace(/\s+/g, " ").trim())} className="btn-brutalist-ghost text-xs py-1.5 px-3">Minify SQL</button>
                </div>
                <pre className="p-3 bg-[#0f1015] text-emerald-300 rounded-xl font-mono text-xs overflow-auto">{fmtOut}</pre>
              </div>
            )}
            {fmtTab === "cron" && (
              <div className="space-y-3 max-w-md">
                <input value={cronExpr} onChange={(e) => setCronExpr(e.target.value)} className="w-full h-10 px-3 bg-white border rounded-xl font-mono text-sm" />
                <p className="text-xs text-on-surface-variant font-mono">
                  {(() => {
                    const parts = cronExpr.trim().split(/\s+/);
                    return parts.length === 5 ? `Minute: ${parts[0]} · Hour: ${parts[1]} · Day(M): ${parts[2]} · Month: ${parts[3]} · Day(W): ${parts[4]}` : "Standard 5-field cron: min hour day month weekday";
                  })()}
                </p>
              </div>
            )}
            {fmtTab === "time" && (
              <div className="space-y-3 max-w-lg">
                <input value={unixVal} onChange={(e) => setUnixVal(e.target.value)} className="w-full h-10 px-3 bg-white border rounded-xl font-mono text-sm" />
                <div className="p-4 bg-white border rounded-xl font-mono text-xs space-y-1">
                  <p>UTC: {new Date((Number(unixVal) || 0) * 1000).toUTCString()}</p>
                  <p>ISO 8601: {new Date((Number(unixVal) || 0) * 1000).toISOString()}</p>
                  <p>Local: {new Date((Number(unixVal) || 0) * 1000).toLocaleString()}</p>
                </div>
              </div>
            )}
            {fmtTab === "uuid" && (
              <div className="space-y-3">
                <button onClick={() => setFmtOut(Array.from({ length: 10 }, () => crypto.randomUUID()).join("\n"))} className="btn-brutalist text-xs py-1.5 px-3"><RefreshCw className="w-3.5 h-3.5" /> Generate 10× UUID v4</button>
                <pre className="p-3 bg-white border rounded-xl font-mono text-xs">{fmtOut || crypto.randomUUID()}</pre>
              </div>
            )}
            {fmtTab === "subnet" && (
              <div className="space-y-3 max-w-md">
                <input value={cidrVal} onChange={(e) => setCidrVal(e.target.value)} className="w-full h-10 px-3 bg-white border rounded-xl font-mono text-sm" />
                <pre className="p-4 bg-[#0f1015] text-emerald-300 rounded-xl font-mono text-xs">{computeSubnetInfo(cidrVal)}</pre>
              </div>
            )}
          </div>
        ) : engine === "http-studio" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <select value={httpMethod} onChange={(e) => setHttpMethod(e.target.value)} className="h-10 px-3 bg-white border rounded-xl text-xs font-bold">
                {["GET", "POST", "PUT", "DELETE"].map((m) => <option key={m}>{m}</option>)}
              </select>
              <input value={httpUrl} onChange={(e) => setHttpUrl(e.target.value)} className="flex-1 min-w-[220px] h-10 px-3 bg-white border rounded-xl font-mono text-xs" />
              <button onClick={async () => {
                try {
                  const r = await fetch(httpUrl, { method: httpMethod });
                  setHttpRes(`HTTP ${r.status} ${r.statusText}\n\n${await r.text()}`);
                } catch (e) {
                  setHttpRes(`CORS or Network Error (runs strictly from your browser): ${(e as Error).message}`);
                }
              }} className="btn-brutalist text-xs py-2 px-4"><Play className="w-3.5 h-3.5" /> Send</button>
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">cURL → JavaScript fetch() Converter</label>
              <textarea rows={3} value={curlText} onChange={(e) => setCurlText(e.target.value)} className="w-full p-3 bg-white border rounded-xl font-mono text-xs" />
              <button onClick={() => {
                const urlM = curlText.match(/https?:\/\/[^\s'"]+/);
                const methM = curlText.match(/-X\s+([A-Z]+)/i);
                setHttpRes(`fetch("${urlM?.[0] || "https://api.example.com"}", {\n  method: "${methM?.[1] || "GET"}",\n  headers: { "Content-Type": "application/json" }\n}).then(r => r.json());`);
              }} className="btn-brutalist-ghost text-xs py-1.5 px-3 mt-2">Convert cURL → fetch()</button>
            </div>
            {httpRes && <pre className="p-4 bg-[#0f1015] text-emerald-300 rounded-xl font-mono text-xs max-h-72 overflow-auto">{httpRes}</pre>}
          </div>
        ) : (
          /* SANDBOXED HTML/CSS/JS PLAYGROUND */
          <div className="space-y-4">
            <div className="grid md:grid-cols-3 gap-3">
              <textarea rows={7} value={playHtml} onChange={(e) => setPlayHtml(e.target.value)} placeholder="HTML" className="p-3 bg-white border rounded-xl font-mono text-xs" />
              <textarea rows={7} value={playCss} onChange={(e) => setPlayCss(e.target.value)} placeholder="CSS" className="p-3 bg-white border rounded-xl font-mono text-xs" />
              <textarea rows={7} value={playJs} onChange={(e) => setPlayJs(e.target.value)} placeholder="JS" className="p-3 bg-white border rounded-xl font-mono text-xs" />
            </div>
            <iframe
              sandbox="allow-scripts"
              srcDoc={sandboxSrcDoc}
              title="Sandboxed Code Preview"
              className="w-full h-64 rounded-2xl border border-hairline bg-white"
            />
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
