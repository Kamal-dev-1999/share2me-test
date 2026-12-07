"use client";

import { useEffect, useState } from "react";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";
import JSZip from "jszip";
import { Lock, Unlock, Shield, Copy, Check, RefreshCw, KeyRound, EyeOff } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome, ToolDropZone } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";
import { loadToolOutput } from "@/lib/toolOutputStore";

const MAGIC = new Uint8Array([0x53, 0x32, 0x4d, 0x45, 0x31]); // "S2ME1"

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: 600000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function spkiToPem(der: ArrayBuffer, label: "PUBLIC KEY" | "PRIVATE KEY"): string {
  const b64 = btoa(String.fromCharCode(...new Uint8Array(der)));
  const wrapped = b64.match(/.{1,64}/g)?.join("\n") || b64;
  return `-----BEGIN ${label}-----\n${wrapped}\n-----END ${label}-----`;
}

export function CryptoPrivacyUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const initialTab = (tool.preset?.tab as string) || "file-encrypt";

  const [tab, setTab] = useState(initialTab);
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);

  // Text Encrypt/Decrypt
  const [plainText, setPlainText] = useState("");
  const [cipherText, setCipherText] = useState("");

  // Hash
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [expectedHash, setExpectedHash] = useState("");

  // PII Redactor
  const [rawLog, setRawLog] = useState("Contact rahul.sharma@example.com or +91 9876543210 from 192.168.1.14");
  const [redactedOut, setRedactedOut] = useState("");

  // Password Studio
  const [genLength, setGenLength] = useState(20);
  const [genMode, setGenMode] = useState<"password" | "passphrase" | "hex" | "pin">("password");
  const [generatedPw, setGeneratedPw] = useState("");
  const [copied, setCopied] = useState(false);

  // TOTP
  const [totpSecret, setTotpSecret] = useState("JBSWY3DPEHPK3PXP");
  const [totpCode, setTotpCode] = useState("");
  const [totpSecLeft, setTotpSecLeft] = useState(30);
  const [totpQr, setTotpQr] = useState("");

  // Keygen
  const [keyAlg, setKeyAlg] = useState<"Ed25519" | "ECDSA" | "RSA-2048" | "RSA-4096">("ECDSA");
  const [keyPair, setKeyPair] = useState<{ pubPem: string; privPem: string; jwkPub: string; sshPub?: string } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("source") === "tool") {
      loadToolOutput().then((f) => { if (f) setFile(f); }).catch(() => {});
    }
  }, []);

  const copyStr = (s: string) => {
    navigator.clipboard.writeText(s);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  // File Encrypt (AES-256-GCM with encrypted original filename inside ciphertext!)
  const runEncryptFile = async () => {
    if (!file) return;
    if (!password || password.length < 4) return setError("Enter a passphrase of at least 4 characters.");
    if (password !== confirmPw) return setError("Passphrases do not match.");
    setBusy(true);
    setError(null);
    try {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await deriveAesKey(password, salt);

      const metaBytes = new TextEncoder().encode(JSON.stringify({ n: file.name, t: file.type || "application/octet-stream" }));
      const rawBuf = new Uint8Array(await file.arrayBuffer());
      const payload = new Uint8Array(4 + metaBytes.length + rawBuf.length);
      new DataView(payload.buffer).setUint32(0, metaBytes.length, false);
      payload.set(metaBytes, 4);
      payload.set(rawBuf, 4 + metaBytes.length);

      const cipherBuf = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, payload));
      const outBytes = new Uint8Array(MAGIC.length + salt.length + iv.length + cipherBuf.length);
      outBytes.set(MAGIC, 0);
      outBytes.set(salt, MAGIC.length);
      outBytes.set(iv, MAGIC.length + salt.length);
      outBytes.set(cipherBuf, MAGIC.length + salt.length + iv.length);

      const blob = new Blob([outBytes], { type: "application/octet-stream" });
      setOutput({
        blob,
        filename: `${file.name}.s2me.enc`,
        mimeType: "application/octet-stream",
        inputBytes: file.size,
        outputBytes: blob.size,
      });
    } catch (e) {
      setError((e as Error).message || "Encryption failed.");
    } finally {
      setBusy(false);
    }
  };

  const runDecryptFile = async () => {
    if (!file || !password) return setError("Provide encrypted file and passphrase.");
    setBusy(true);
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length < MAGIC.length + 28 || !MAGIC.every((b, idx) => bytes[idx] === b)) {
        throw new Error("Invalid file format. Expected a Share2Me (.s2me.enc) encrypted container.");
      }
      const salt = bytes.slice(MAGIC.length, MAGIC.length + 16);
      const iv = bytes.slice(MAGIC.length + 16, MAGIC.length + 28);
      const cipher = bytes.slice(MAGIC.length + 28);
      const key = await deriveAesKey(password, salt);
      const plainBuf = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher));
      const metaLen = new DataView(plainBuf.buffer, plainBuf.byteOffset, 4).getUint32(0, false);
      const meta = JSON.parse(new TextDecoder().decode(plainBuf.slice(4, 4 + metaLen)));
      const fileBytes = plainBuf.slice(4 + metaLen);
      const blob = new Blob([fileBytes], { type: meta.t || "application/octet-stream" });
      setOutput({
        blob,
        filename: meta.n || "decrypted-file",
        mimeType: meta.t || "application/octet-stream",
        inputBytes: file.size,
        outputBytes: blob.size,
      });
    } catch (err) {
      setError((err as Error).message.includes("format") ? (err as Error).message : "Incorrect passphrase or corrupted file.");
    } finally {
      setBusy(false);
    }
  };

  const runEncryptText = async () => {
    if (!plainText || !password) return;
    setError(null);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plainText)));
    const packed = new Uint8Array(16 + 12 + ct.length);
    packed.set(salt, 0);
    packed.set(iv, 16);
    packed.set(ct, 28);
    setCipherText(`S2ME1:${toBase64Url(packed)}`);
  };

  const runDecryptText = async () => {
    if (!cipherText || !password) return;
    setError(null);
    try {
      const clean = cipherText.trim().replace(/^S2ME1:/, "");
      const packed = fromBase64Url(clean);
      const key = await deriveAesKey(password, packed.slice(0, 16));
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: packed.slice(16, 28) }, key, packed.slice(28));
      setPlainText(new TextDecoder().decode(plain));
    } catch {
      setError("Decryption failed: wrong passphrase or tampered ciphertext.");
    }
  };

  const computeFileHashes = async (f: File) => {
    setFile(f);
    setBusy(true);
    try {
      const buf = await f.arrayBuffer();
      const algs = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const;
      const entries = await Promise.all(
        algs.map(async (alg) => {
          const d = await crypto.subtle.digest(alg, buf);
          return [alg, Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("")] as const;
        })
      );
      setHashes(Object.fromEntries(entries));
    } finally {
      setBusy(false);
    }
  };

  // PII Redactor effect
  useEffect(() => {
    if (engine !== "text-redactor") return;
    const redacted = rawLog
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL_REDACTED]")
      .replace(/(?:\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{4}/g, "[PHONE_REDACTED]")
      .replace(/\b(?:\d[ -]*?){13,16}\b/g, "[CARD_REDACTED]")
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[IP_REDACTED]")
      .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[JWT_REDACTED]")
      .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[PAN_REDACTED]");
    setRedactedOut(redacted);
  }, [rawLog, engine]);

  // Password Generator
  const generatePassword = () => {
    const WORDS = ["amber","brisk","cedar","delta","ember","frost","grove","harbor","ivory","jasper","kilo","lumen","maple","nexus","orbit","prism","quartz","river","solar","timber","umbra","vivid","willow","zenith"];
    if (genMode === "passphrase") {
      const rnd = crypto.getRandomValues(new Uint32Array(Math.max(3, Math.min(12, Math.round(genLength / 3)))));
      setGeneratedPw(Array.from(rnd).map((v) => WORDS[v % WORDS.length]).join("-"));
    } else if (genMode === "hex") {
      const bytes = crypto.getRandomValues(new Uint8Array(genLength));
      setGeneratedPw(Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, genLength));
    } else {
      const charset = genMode === "pin" ? "0123456789" : "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*-_+=";
      const rnd = crypto.getRandomValues(new Uint32Array(genLength));
      setGeneratedPw(Array.from(rnd).map((v) => charset[v % charset.length]).join(""));
    }
  };

  useEffect(() => {
    if (engine === "password-studio") generatePassword();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, genLength, genMode]);

  // TOTP live ticker
  useEffect(() => {
    if (engine !== "totp-studio") return;
    const update = () => {
      try {
        const cleanSecret = totpSecret.trim().replace(/\s+/g, "").toUpperCase();
        const totp = cleanSecret.startsWith("OTPAUTH://")
          ? OTPAuth.URI.parse(totpSecret.trim())
          : new OTPAuth.TOTP({ issuer: "Share2Me", label: "Account", algorithm: "SHA1", digits: 6, period: 30, secret: cleanSecret });
        setTotpCode(totp.generate());
        const epoch = Math.floor(Date.now() / 1000);
        setTotpSecLeft(30 - (epoch % 30));
        QRCode.toDataURL(totp.toString(), { width: 160, margin: 1 }).then(setTotpQr).catch(() => {});
        setError(null);
      } catch {
        setError("Enter a valid Base32 secret (e.g. JBSWY3DPEHPK3PXP) or otpauth:// URI.");
      }
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [engine, totpSecret]);

  // Keygen
  const generateKeyPair = async () => {
    setBusy(true);
    setError(null);
    try {
      let kp: CryptoKeyPair;
      if (keyAlg === "Ed25519") {
        kp = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]) as CryptoKeyPair;
      } else if (keyAlg === "ECDSA") {
        kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      } else {
        kp = await crypto.subtle.generateKey(
          { name: "RSASSA-PKCS1-v1_5", modulusLength: keyAlg === "RSA-4096" ? 4096 : 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
          true,
          ["sign", "verify"]
        );
      }
      const [spki, pkcs8, jwkPub] = await Promise.all([
        crypto.subtle.exportKey("spki", kp.publicKey),
        crypto.subtle.exportKey("pkcs8", kp.privateKey),
        crypto.subtle.exportKey("jwk", kp.publicKey),
      ]);
      setKeyPair({
        pubPem: spkiToPem(spki, "PUBLIC KEY"),
        privPem: spkiToPem(pkcs8, "PRIVATE KEY"),
        jwkPub: JSON.stringify(jwkPub, null, 2),
      });
    } catch {
      setError(`${keyAlg} is not supported in this browser runtime — try ECDSA P-256 or RSA-2048.`);
    } finally {
      setBusy(false);
    }
  };

  const downloadKeysZip = async () => {
    if (!keyPair) return;
    const zip = new JSZip();
    zip.file("public.pem", keyPair.pubPem);
    zip.file("private.pem", keyPair.privPem);
    zip.file("public.jwk.json", keyPair.jwkPub);
    const blob = await zip.generateAsync({ type: "blob" });
    setOutput({ blob, filename: `share2me-${keyAlg.toLowerCase()}-keys.zip`, mimeType: "application/zip", inputBytes: blob.size, outputBytes: blob.size });
  };

  const matchedHashAlg = expectedHash.trim()
    ? Object.entries(hashes).find(([, val]) => val.toLowerCase() === expectedHash.trim().toLowerCase())?.[0]
    : null;

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-6">
        {engine === "crypto-vault" && (
          <div className="flex flex-wrap gap-2 border-b border-hairline pb-4">
            {[
              { id: "file-encrypt", label: "Encrypt File" },
              { id: "file-decrypt", label: "Decrypt File" },
              { id: "text", label: "Encrypt Text" },
              { id: "hash", label: "File Hash / Verify" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => { setTab(t.id); setFile(null); setOutput(null); setError(null); }}
                className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === t.id ? "bg-ink text-white" : "bg-surface border border-hairline"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {output ? (
          <ActionPanel output={output} onReset={() => { setOutput(null); setFile(null); }} />
        ) : engine === "crypto-vault" && (tab === "file-encrypt" || tab === "file-decrypt") ? (
          <div className="space-y-4">
            {!file ? (
              <ToolDropZone
                label={tab === "file-encrypt" ? "Drop ANY file to lock with AES-256-GCM" : "Drop a .s2me.enc file to decrypt"}
                sublabel="Passphrase never leaves your browser"
                onFile={setFile}
              />
            ) : (
              <div className="space-y-4 max-w-lg">
                <div className="p-3 bg-surface-container border border-hairline rounded-xl flex justify-between items-center text-sm">
                  <span className="font-bold truncate">{file.name}</span>
                  <button onClick={() => setFile(null)} className="text-xs underline">Change</button>
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter strong passphrase"
                  className="w-full h-11 px-3.5 bg-white border border-hairline rounded-xl text-sm outline-none focus:border-ink"
                />
                {tab === "file-encrypt" && (
                  <input
                    type="password"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder="Confirm passphrase"
                    className="w-full h-11 px-3.5 bg-white border border-hairline rounded-xl text-sm outline-none focus:border-ink"
                  />
                )}
                {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
                <button disabled={busy} onClick={tab === "file-encrypt" ? runEncryptFile : runDecryptFile} className="btn-brutalist">
                  {tab === "file-encrypt" ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                  {busy ? "Working…" : tab === "file-encrypt" ? "Encrypt Locally (.s2me.enc)" : "Decrypt & Restore File"}
                </button>
              </div>
            )}
          </div>
        ) : engine === "crypto-vault" && tab === "text" ? (
          <div className="space-y-4">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Shared secret passphrase"
              className="w-full max-w-md h-10 px-3 bg-white border border-hairline rounded-xl text-sm"
            />
            {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase">Plaintext Message</label>
                <textarea rows={7} value={plainText} onChange={(e) => setPlainText(e.target.value)} className="w-full p-3 border border-hairline rounded-xl text-sm bg-white" placeholder="Type confidential message…" />
                <button onClick={runEncryptText} className="btn-brutalist"><Lock className="w-4 h-4" /> Encrypt →</button>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase">Encrypted Payload (S2ME1:...)</label>
                <textarea rows={7} value={cipherText} onChange={(e) => setCipherText(e.target.value)} className="w-full p-3 border border-hairline rounded-xl font-mono text-xs bg-white" placeholder="Paste encrypted string…" />
                <div className="flex gap-2">
                  <button onClick={runDecryptText} className="btn-brutalist"><Unlock className="w-4 h-4" /> ← Decrypt</button>
                  {cipherText && <button onClick={() => copyStr(cipherText)} className="btn-brutalist-ghost">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy</button>}
                </div>
              </div>
            </div>
          </div>
        ) : engine === "crypto-vault" && tab === "hash" ? (
          <div className="space-y-4">
            {!file ? (
              <ToolDropZone label="Drop file to calculate SHA-1 / SHA-256 / SHA-384 / SHA-512" onFile={computeFileHashes} />
            ) : (
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <p className="font-bold text-sm">{file.name}</p>
                  <button onClick={() => { setFile(null); setHashes({}); }} className="btn-brutalist-ghost text-xs py-1.5 px-3">Another File</button>
                </div>
                <input
                  type="text"
                  value={expectedHash}
                  onChange={(e) => setExpectedHash(e.target.value)}
                  placeholder="Optional: paste expected SHA checksum to verify match…"
                  className="w-full h-10 px-3 bg-white border border-hairline rounded-xl font-mono text-xs"
                />
                {expectedHash.trim() && (
                  <p className={`text-xs font-bold ${matchedHashAlg ? "text-emerald-700" : "text-rose-600"}`}>
                    {matchedHashAlg ? `✓ Matches ${matchedHashAlg} checksum!` : "✗ Does not match any computed checksum."}
                  </p>
                )}
                {Object.entries(hashes).map(([alg, val]) => (
                  <div key={alg} className="p-3 bg-white border border-hairline rounded-xl flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-on-surface-variant">{alg}</span>
                      <p className="font-mono text-xs break-all text-on-surface">{val}</p>
                    </div>
                    <button onClick={() => copyStr(val)} className="p-2 rounded-lg border border-hairline hover:bg-surface-container shrink-0">
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : engine === "text-redactor" ? (
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase flex items-center gap-1.5"><EyeOff className="w-3.5 h-3.5" /> Paste Raw Text / Logs</label>
              <textarea rows={10} value={rawLog} onChange={(e) => setRawLog(e.target.value)} className="w-full p-3 border border-hairline rounded-xl font-mono text-xs bg-white" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-emerald-700">Sanitized Output (Safe to Paste)</label>
              <textarea readOnly rows={10} value={redactedOut} className="w-full p-3 border border-emerald-200 rounded-xl font-mono text-xs bg-emerald-50/40" />
              <button onClick={() => copyStr(redactedOut)} className="btn-brutalist">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy Redacted Text</button>
            </div>
          </div>
        ) : engine === "password-studio" ? (
          <div className="space-y-5 max-w-xl">
            <div className="p-4 rounded-2xl bg-[#0f1015] text-white flex items-center justify-between gap-3">
              <span className="font-mono text-base break-all">{generatedPw}</span>
              <div className="flex gap-2 shrink-0">
                <button onClick={generatePassword} className="p-2 rounded-lg bg-white/15 hover:bg-white/25"><RefreshCw className="w-4 h-4" /></button>
                <button onClick={() => copyStr(generatedPw)} className="p-2 rounded-lg bg-emerald-500 text-white">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}</button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["password", "passphrase", "hex", "pin"] as const).map((m) => (
                <button key={m} onClick={() => setGenMode(m)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize ${genMode === m ? "bg-ink text-white" : "bg-white border border-hairline"}`}>{m}</button>
              ))}
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Length / Complexity: {genLength}</label>
              <input type="range" min="4" max="64" value={genLength} onChange={(e) => setGenLength(Number(e.target.value))} className="w-full accent-[#111]" />
            </div>
          </div>
        ) : engine === "totp-studio" ? (
          <div className="grid md:grid-cols-[1fr_200px] gap-6 items-center">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold block mb-1">Base32 Secret or otpauth:// URI</label>
                <input value={totpSecret} onChange={(e) => setTotpSecret(e.target.value)} className="w-full h-10 px-3 bg-white border border-hairline rounded-xl font-mono text-xs" />
              </div>
              {error ? <p className="text-xs text-rose-600 font-semibold">{error}</p> : (
                <div className="p-5 rounded-2xl bg-[#0f1015] text-white flex items-center justify-between">
                  <div>
                    <p className="text-[11px] uppercase text-white/60 font-bold">Live 2FA Code (refreshes in {totpSecLeft}s)</p>
                    <p className="text-4xl font-mono font-extrabold tracking-[0.2em] mt-1">{totpCode.slice(0, 3)} {totpCode.slice(3)}</p>
                  </div>
                  <button onClick={() => copyStr(totpCode)} className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5">
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy
                  </button>
                </div>
              )}
            </div>
            {totpQr && !error && (
              <div className="p-3 bg-white border border-hairline rounded-2xl text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={totpQr} alt="TOTP QR" className="mx-auto" />
                <p className="text-[10px] text-on-surface-variant mt-1">Authenticator Setup QR</p>
              </div>
            )}
          </div>
        ) : (
          /* KEYGEN STUDIO */
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 items-center">
              {(["ECDSA", "Ed25519", "RSA-2048", "RSA-4096"] as const).map((alg) => (
                <button key={alg} onClick={() => setKeyAlg(alg)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${keyAlg === alg ? "bg-ink text-white" : "bg-white border border-hairline"}`}>{alg}</button>
              ))}
              <button disabled={busy} onClick={generateKeyPair} className="btn-brutalist">
                <KeyRound className="w-4 h-4" /> {busy ? "Generating…" : "Generate Key Pair"}
              </button>
            </div>
            {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
            {keyPair && (
              <div className="space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <div className="flex justify-between mb-1"><span className="text-xs font-bold">Public Key (SPKI PEM)</span><button onClick={() => copyStr(keyPair.pubPem)} className="text-xs underline">Copy</button></div>
                    <textarea readOnly rows={8} value={keyPair.pubPem} className="w-full p-3 font-mono text-[11px] bg-white border border-hairline rounded-xl" />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1"><span className="text-xs font-bold text-rose-700">Private Key (PKCS#8 PEM — Keep Secret)</span><button onClick={() => copyStr(keyPair.privPem)} className="text-xs underline">Copy</button></div>
                    <textarea readOnly rows={8} value={keyPair.privPem} className="w-full p-3 font-mono text-[11px] bg-white border border-hairline rounded-xl" />
                  </div>
                </div>
                <button onClick={downloadKeysZip} className="btn-brutalist"><Shield className="w-4 h-4" /> Package Keys as ZIP</button>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
