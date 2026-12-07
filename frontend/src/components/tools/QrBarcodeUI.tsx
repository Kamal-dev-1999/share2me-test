"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import JsBarcode from "jsbarcode";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { QrCode, ScanLine, Camera, Copy, Check, Printer, Download } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome, ToolDropZone } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";

export function QrBarcodeUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const initialTab = (tool.preset?.tab as string) || (tool.slug === "qr-scanner" ? "scan" : "generate");

  const [tab, setTab] = useState(initialTab);
  const [qrKind, setQrKind] = useState<"url" | "wifi" | "vcard">("url");
  const [urlText, setUrlText] = useState("https://share2me.in");
  const [wifiSsid, setWifiSsid] = useState("MyWiFi");
  const [wifiPass, setWifiPass] = useState("");
  const [wifiEnc, setWifiEnc] = useState<"WPA" | "WEP" | "nopass">("WPA");
  const [vcardName, setVcardName] = useState("Aarav Sharma");
  const [vcardPhone, setVcardPhone] = useState("+91 9876543210");
  const [vcardEmail, setVcardEmail] = useState("hello@example.com");

  const [fgColor, setFgColor] = useState("#111111");
  const [bgColor, setBgColor] = useState("#ffffff");
  const [qrPngUrl, setQrPngUrl] = useState("");
  const [qrSvg, setQrSvg] = useState("");

  // Scanner state
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [camActive, setCamActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Barcode state
  const [barcodeVal, setBarcodeVal] = useState("8901234567892");
  const [barcodeFmt, setBarcodeFmt] = useState<"CODE128" | "EAN13" | "UPC" | "CODE39">("CODE128");
  const barcodeSvgRef = useRef<SVGSVGElement>(null);
  const [barcodeErr, setBarcodeErr] = useState<string | null>(null);

  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [copied, setCopied] = useState(false);

  const qrPayload =
    qrKind === "url"
      ? urlText || "https://share2me.in"
      : qrKind === "wifi"
      ? `WIFI:T:${wifiEnc};S:${wifiSsid};P:${wifiPass};;`
      : `BEGIN:VCARD\nVERSION:3.0\nFN:${vcardName}\nTEL:${vcardPhone}\nEMAIL:${vcardEmail}\nEND:VCARD`;

  useEffect(() => {
    if (engine !== "qr-studio") return;
    QRCode.toDataURL(qrPayload, { width: 512, margin: 2, color: { dark: fgColor, light: bgColor } })
      .then(setQrPngUrl)
      .catch(() => {});
    QRCode.toString(qrPayload, { type: "svg", margin: 2, color: { dark: fgColor, light: bgColor } })
      .then(setQrSvg)
      .catch(() => {});
  }, [engine, qrPayload, fgColor, bgColor]);

  useEffect(() => {
    if (engine !== "barcode-studio" || !barcodeSvgRef.current) return;
    try {
      JsBarcode(barcodeSvgRef.current, barcodeVal || "12345678", {
        format: barcodeFmt,
        lineColor: "#111111",
        width: 2,
        height: 90,
        displayValue: true,
        margin: 12,
      });
      setBarcodeErr(null);
    } catch (e) {
      setBarcodeErr((e as Error).message || "Invalid characters/length for selected barcode format.");
    }
  }, [engine, barcodeVal, barcodeFmt]);

  // Cleanup camera stream
  useEffect(() => {
    const videoEl = videoRef.current;
    return () => {
      if (videoEl?.srcObject) {
        (videoEl.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const decodeImageFile = (file: File) => {
    setScanError(null);
    setScanResult(null);
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        const code = jsQR(data.data, data.width, data.height);
        if (code) setScanResult(code.data);
        else setScanError("No readable QR code found in this image.");
      }
      c.width = 0;
      c.height = 0;
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const startCameraScan = async () => {
    setScanError(null);
    setScanResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      setCamActive(true);
      setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        const tick = () => {
          if (!videoRef.current || !videoRef.current.srcObject) return;
          if (videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA) {
            const c = document.createElement("canvas");
            c.width = videoRef.current.videoWidth;
            c.height = videoRef.current.videoHeight;
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.drawImage(videoRef.current, 0, 0);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code) {
                setScanResult(code.data);
                stream.getTracks().forEach((t) => t.stop());
                setCamActive(false);
                c.width = 0;
                c.height = 0;
                return;
              }
            }
            c.width = 0;
            c.height = 0;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, 100);
    } catch {
      setScanError("Camera access denied or unavailable. You can still upload/drop any QR image.");
    }
  };

  const exportQrOutput = async (asPdf: boolean) => {
    if (!qrPngUrl) return;
    const pngRes = await fetch(qrPngUrl);
    const pngBlob = await pngRes.blob();
    if (!asPdf) {
      setOutput({ blob: pngBlob, filename: "share2me-qr.png", mimeType: "image/png", inputBytes: pngBlob.size, outputBytes: pngBlob.size });
      return;
    }
    const doc = await PDFDocument.create();
    const page = doc.addPage([595.28, 841.89]); // A4
    const img = await doc.embedPng(await pngBlob.arrayBuffer());
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const title = qrKind === "wifi" ? `Wi-Fi: ${wifiSsid}` : qrKind === "vcard" ? vcardName : "Scan QR Code";
    const tw = font.widthOfTextAtSize(title, 26);
    page.drawText(title, { x: (595.28 - tw) / 2, y: 690, size: 26, font, color: rgb(0.06, 0.06, 0.08) });
    page.drawImage(img, { x: (595.28 - 320) / 2, y: 310, width: 320, height: 320 });
    const bytes = await doc.save();
    const pdfBlob = new Blob([bytes as BlobPart], { type: "application/pdf" });
    setOutput({ blob: pdfBlob, filename: "qr-poster-a4.pdf", mimeType: "application/pdf", inputBytes: pdfBlob.size, outputBytes: pdfBlob.size });
  };

  const exportBarcodePng = async () => {
    if (!barcodeSvgRef.current) return;
    const svgStr = new XMLSerializer().serializeToString(barcodeSvgRef.current);
    const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width * 2;
      c.height = img.height * 2;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((blob) => {
        if (blob) {
          setOutput({ blob, filename: `barcode-${barcodeVal}.png`, mimeType: "image/png", inputBytes: blob.size, outputBytes: blob.size });
        }
        URL.revokeObjectURL(url);
      }, "image/png");
    };
    img.src = url;
  };

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-6">
        {engine === "qr-studio" && (
          <div className="flex gap-2 border-b border-hairline pb-4">
            <button onClick={() => { setTab("generate"); setOutput(null); }} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === "generate" ? "bg-ink text-white" : "bg-white border border-hairline"}`}>
              <QrCode className="w-3.5 h-3.5 inline mr-1.5" /> Generate QR
            </button>
            <button onClick={() => { setTab("scan"); setOutput(null); }} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === "scan" ? "bg-ink text-white" : "bg-white border border-hairline"}`}>
              <ScanLine className="w-3.5 h-3.5 inline mr-1.5" /> Scan QR
            </button>
          </div>
        )}

        {output ? (
          <ActionPanel output={output} onReset={() => setOutput(null)} />
        ) : engine === "barcode-studio" ? (
          <div className="space-y-5 max-w-xl">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold block mb-1">Format</label>
                <select value={barcodeFmt} onChange={(e) => setBarcodeFmt(e.target.value as typeof barcodeFmt)} className="w-full h-10 px-3 bg-white border border-hairline rounded-xl text-sm">
                  <option value="CODE128">Code 128 (Any text / digits)</option>
                  <option value="EAN13">EAN-13 (12 or 13 digits)</option>
                  <option value="UPC">UPC-A (11 or 12 digits)</option>
                  <option value="CODE39">Code 39 (Alphanumeric)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">Value</label>
                <input value={barcodeVal} onChange={(e) => setBarcodeVal(e.target.value)} className="w-full h-10 px-3 bg-white border border-hairline rounded-xl font-mono text-sm" />
              </div>
            </div>
            {barcodeErr && <p className="text-xs text-rose-600 font-semibold">{barcodeErr}</p>}
            <div className="p-6 bg-white border border-hairline rounded-2xl flex justify-center">
              <svg ref={barcodeSvgRef} />
            </div>
            <button onClick={exportBarcodePng} disabled={!!barcodeErr} className="btn-brutalist"><Download className="w-4 h-4" /> Export PNG &amp; Share</button>
          </div>
        ) : tab === "scan" ? (
          <div className="space-y-4">
            <div className="flex gap-3">
              <button onClick={startCameraScan} className="btn-brutalist"><Camera className="w-4 h-4" /> Scan via Camera</button>
            </div>
            {camActive && (
              <video ref={videoRef} playsInline muted className="w-full max-w-md rounded-2xl border border-hairline bg-black" />
            )}
            <ToolDropZone accept="image/*" label="Or drop a QR screenshot / photo" onFile={decodeImageFile} />
            {scanError && <p className="text-sm text-rose-600 font-semibold">{scanError}</p>}
            {scanResult && (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-300 space-y-2">
                <p className="text-xs font-bold uppercase text-emerald-800">Decoded QR Content</p>
                <p className="font-mono text-sm break-all text-emerald-950">{scanResult}</p>
                <button onClick={() => { navigator.clipboard.writeText(scanResult); setCopied(true); setTimeout(() => setCopied(false), 1600); }} className="btn-brutalist text-xs py-1.5 px-3">
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy Result
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid md:grid-cols-[1fr_280px] gap-8 items-start">
            <div className="space-y-4">
              <div className="flex gap-2">
                {(["url", "wifi", "vcard"] as const).map((k) => (
                  <button key={k} onClick={() => setQrKind(k)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase ${qrKind === k ? "bg-ink text-white" : "bg-white border border-hairline"}`}>
                    {k === "url" ? "Link / Text" : k === "wifi" ? "Wi-Fi Login" : "vCard Contact"}
                  </button>
                ))}
              </div>

              {qrKind === "url" && (
                <textarea rows={4} value={urlText} onChange={(e) => setUrlText(e.target.value)} className="w-full p-3 bg-white border border-hairline rounded-xl text-sm" placeholder="https://..." />
              )}
              {qrKind === "wifi" && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <input value={wifiSsid} onChange={(e) => setWifiSsid(e.target.value)} placeholder="Network Name (SSID)" className="h-10 px-3 bg-white border border-hairline rounded-xl text-sm" />
                  <input value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} placeholder="Wi-Fi Password" className="h-10 px-3 bg-white border border-hairline rounded-xl text-sm" />
                  <select value={wifiEnc} onChange={(e) => setWifiEnc(e.target.value as typeof wifiEnc)} className="h-10 px-3 bg-white border border-hairline rounded-xl text-sm">
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">No Password</option>
                  </select>
                </div>
              )}
              {qrKind === "vcard" && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <input value={vcardName} onChange={(e) => setVcardName(e.target.value)} placeholder="Full Name" className="h-10 px-3 bg-white border border-hairline rounded-xl text-sm" />
                  <input value={vcardPhone} onChange={(e) => setVcardPhone(e.target.value)} placeholder="Phone" className="h-10 px-3 bg-white border border-hairline rounded-xl text-sm" />
                  <input value={vcardEmail} onChange={(e) => setVcardEmail(e.target.value)} placeholder="Email" className="h-10 px-3 bg-white border border-hairline rounded-xl text-sm sm:col-span-2" />
                </div>
              )}

              <div className="flex gap-4 items-center">
                <label className="text-xs font-semibold flex items-center gap-2">QR Ink <input type="color" value={fgColor} onChange={(e) => setFgColor(e.target.value)} /></label>
                <label className="text-xs font-semibold flex items-center gap-2">Background <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} /></label>
              </div>
            </div>

            <div className="p-5 bg-white border border-hairline rounded-2xl flex flex-col items-center gap-3 shadow-sm">
              {qrPngUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrPngUrl} alt="QR Code" className="w-52 h-52 rounded-xl border border-hairline" />
              )}
              <button onClick={() => exportQrOutput(false)} className="btn-brutalist w-full"><Download className="w-4 h-4" /> Save PNG &amp; Share</button>
              <button onClick={() => exportQrOutput(true)} className="btn-brutalist-ghost w-full"><Printer className="w-4 h-4" /> Export A4 Print Poster PDF</button>
              {qrSvg && (
                <a
                  href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`}
                  download="share2me-qr.svg"
                  className="text-xs font-bold text-indigo-600 hover:underline"
                >
                  Download Vector SVG
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
