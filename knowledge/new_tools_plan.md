# Share2Me — End-to-End New Tools Expansion Plan
**Target Benchmark:** Closing the feature gap against `jellykit.site` (548 tool pages / ~130+ core browser utilities) while compounding Share2Me's core USP (**Tool Output → Instant P2P / G2P / Print Shop**).

> **Date:** December 7, 2026  
> **Scope:** Frontend Architecture, Modular Registry, Client-Side Web Workers, Backend Minimal Offload, UI/UX Hub, SEO & Performance Guardrails  
> **Target Branch:** `oracle-cloud` (`main` branch remains strictly untouched)  
> **Primary Principle:** Zero-knowledge, browser-native execution ($0 server compute/egress cost for ~95% of new tools), seamless chaining into `ActionPanel` (`Download`, `Preview`, `Share via P2P`, `Send to Print Shop / G2P`).

---

## Table of Contents

1. [Gap Audit: Share2Me vs. Jellykit](#1-gap-audit-share2me-vs-jellykit)
2. [Share2Me's Unfair Advantage (Core Integration Loop)](#2-share2mes-unfair-advantage-core-integration-loop)
3. [Foundational Architecture Refactor (Before Adding 100+ Tools)](#3-foundational-architecture-refactor-before-adding-100-tools)
4. [Security, CSP & Cross-Origin Isolation Guardrails](#4-security-csp--cross-origin-isolation-guardrails)
5. [Phased Implementation Roadmap (Phases 1–5)](#5-phased-implementation-roadmap-phases-15)
6. [SEO & Preset URL Multiplication Strategy](#6-seo--preset-url-multiplication-strategy)
7. [Performance, Memory & OOM Guardrails](#7-performance-memory--oom-guardrails)
8. [Verification & QA Checklist](#8-verification--qa-checklist)

---

## 1. Gap Audit: Share2Me vs. Jellykit

### Current State of Share2Me
* Registered tools in `frontend/src/lib/pdfTools.ts` (`PDF_TOOLS`): **33 tools** across 7 categories:
  * `organize` (6): Merge, Split, Rotate, Organize, Crop, Page Numbers
  * `convert-to-pdf` (6): JPG, Word, Excel, PowerPoint, HTML, Markdown
  * `convert-from-pdf` (6): JPG, Word, Excel, PowerPoint, Markdown, PDF/A
  * `edit` (5): Edit PDF, Watermark, PDF Forms, Redact, Compare
  * `security` (3): Protect, Unlock, Sign
  * `optimize` (2): Compress, Repair
  * `ai` (5): BG Remover (Images), AI Summarizer, Translate, OCR, Scan to PDF
* Execution pipeline: `PdfToolShell.tsx` + `useToolProcessor.ts` → either `public/workers/pdf-processor.js` (`client`) or Cloudflare R2 + BullMQ (`server`), ending in `ActionPanel.tsx` → `saveToolOutput()` (`toolOutputStore.ts` via IndexedDB).

### What Jellykit Has That Share2Me Lacks
Jellykit serves **548 pages** built on **~130+ distinct tool engines** across **12 categories**:
1. **PDF Gaps** (~15+ distinct utilities missing on Share2Me: Booklet/N-up imposition, Bates numbering, Page Resize/Margins, Interleave front/back scans, Form Flattening, PDF-to-Text/HTML, Embedded Image/Attachment Extractor, Font/Size/Color-Space/Metadata Inspector & Stripper, Presentation Mode, LaTeX→PDF).
2. **Images** (0 core editors on Share2Me besides AI BG Remover: Compress, Convert JPG/PNG/WebP/AVIF, Resize, Batch Processing, Photo Editor, Blur/Pixelate Redaction, Screenshot Studio & Device Mockups, Image Combine/Split/Compare, GIF Maker, Favicon/App Icon Pack, Signature/Solid BG Remover, EXIF Viewer/Stripper, Effects, Palette/Color Blindness).
3. **Files & Archives** (0 tools on Share2Me: ZIP Create/Extract/Browse, Batch Rename, Duplicate Finder, File Compare, Magic-Byte Inspector, Folder Size Analyzer, Hex Viewer).
4. **Security & Cryptography** (0 general file tools: AES-256-GCM File/Text Encryption, SHA File Checksum, EXIF Stripper, PII Text Redactor, Password/Passphrase Generator, 2FA TOTP, SSH/RSA Keygen, JWT Sign/Verify).
5. **Audio & Video Media** (0 tools: Screen/Webcam/Voice Recorders, Video Compress/Trim/Crop/Rotate/Speed/Convert/GIF, Audio Trim/Join/Convert/Volume/Pitch/Remove Silence/Waveform/Spectrogram/Noise Generators).
6. **QR & Barcodes** (0 standalone tools: QR Generator for URL/Wi-Fi/vCard/P2P, Camera/Image QR Scanner, Barcode Generator).
7. **Business & Printables** (0 tools: Invoice, Receipt, Quote, Cash Memo/Bill, Expense Report, Packing Slip, Purchase Order, Proforma, Credit Note → all generating print-ready PDFs!).
8. **Data & Spreadsheets** (0 tools: CSV Studio w/ profiling, cleaning & Recharts graphs; JSON Studio w/ tree view, JSONPath, Schema, JSON→TS; CSV↔JSON↔SQL; Mock Data; Statistics).
9. **Text & Academic** (0 tools besides Markdown→PDF: Live LaTeX→PDF Editor, Markdown Studio, Diff Checker, Text Cleaner/Repeat Finder, Word/Reading-Time Counter, Case/Slug Converter, Whitespace Inspector).
10. **Design, Developer, Social & Calculators** (SVG Optimizer/SVG→PNG, Color/WCAG Contrast/CSS Glassmorphism & Mesh Generators, Code-to-Image, HTTP Client/cURL Converter, Regex Tester, Cron Helper, SQL/YAML/XML Formatters, Social/OG Image Maker, DPI Print Size Calculator, EMI/SIP/Freelance Rate/Margin/Unit Converters).

---

## 2. Share2Me's Unfair Advantage (Core Integration Loop)

Unlike Jellykit—where a user processes a file, downloads it, and leaves—every Share2Me tool plugs directly into Share2Me's transfer and print network:

```
┌──────────────────┐     ┌─────────────────────────┐     ┌───────────────────────────────┐
│  Any Browser Tool │ ──▶ │  ProcessedOutput Blob   │ ──▶ │        ActionPanel.tsx        │
│ (Image/ZIP/PDF/  │     │ + Metadata (size, MIME) │     ├───────────────────────────────┤
│  Video/Invoice)  │     └─────────────────────────┘     │ 1. Download locally           │
└──────────────────┘                                     │ 2. Live Preview (all formats) │
                                                         │ 3. Share via P2P (WebRTC)     │
                                                         │ 4. Send to G2P / Print Shop   │
                                                         │ 5. Chain Another Tool         │
                                                         └───────────────────────────────┘
```

High-converting **Workflow Loops** unlocked by new tools:
* **Folder / Multi-file prep:** `Batch Resize/Compress` → `ZIP Creator` → `Encrypt File (AES-256)` → **Share via P2P**.
* **Screen Capture Sharing:** `Screen Recorder` → `Video Compress / Trim` → **Share via P2P** (instant shareable room without Loom/Drive).
* **Print Shop Savings:** `N-up PDF (4 pages/sheet)` or `PDF Booklet` or `Invoice Generator` or `LaTeX Editor` → **Send to Nearby Print Shop (`/g2p/nearby?source=tool`)**.
* **Privacy Before Sharing:** `EXIF Remover` or `Image Blur/Redact` or `PDF Metadata Stripper` → **Share via P2P / G2P**.

---

## 3. Foundational Architecture Refactor (Before Adding 100+ Tools)

Before building new tools, upgrade the foundation cleanly so scaling from 33 → 130+ tools never degrades bundle size, type safety, or existing functionality.

### 3.1 Modular Domain Registry (`frontend/src/lib/tools/`)
Currently `frontend/src/lib/pdfTools.ts` holds everything in one flat array. Refactor into modular category registries while keeping 100% backward compatibility:

* **Directory Layout:**
  ```
  frontend/src/lib/
  ├── pdfTools.ts                  # Re-exports PDF_TOOLS + ALL_TOOLS + helpers (no breaking imports!)
  └── tools/
      ├── types.ts                 # Extended ToolDefinition interface
      ├── index.ts                 # Merges all domain registries + fast Map/slug lookup + preset resolution
      ├── pdf.ts                   # Existing 32 PDF tools + ~18 new PDF tools
      ├── images.ts                # ~26 core image tools + presets
      ├── files.ts                 # ZIP, Inspector, Batch Rename, Hash, Dedup
      ├── security.ts              # Encrypt/Decrypt, EXIF Strip, Redact Text, Keys, TOTP
      ├── media.ts                 # Recorders, Video & Audio suite
      ├── data.ts                  # CSV Studio, JSON Studio, SQL/Mock, Stats
      ├── text.ts                  # LaTeX, Markdown Studio, Diff, Cleaner, Case
      ├── business.ts              # Invoices, Bills, Quotes, Packing Slips + Print Calculators
      ├── design.ts                # SVG, Color, CSS Generators, Fonts
      ├── developer.ts             # Code2Image, Regex, JWT, HTTP Client, Formatters
      ├── utilities.ts             # QR, Barcode, DPI Calculator, Unit/Time/Finance/Math
      └── social.ts                # OG/Social Image Maker, Thread Splitter, Counters
  ```
* **Extended `ToolDefinition` Metadata (`types.ts`):**
  ```ts
  export type ToolDomainCategory =
    | "organize" | "convert-to-pdf" | "convert-from-pdf" | "edit" | "security" | "optimize" | "ai"
    | "images" | "files" | "media" | "data" | "text" | "design" | "developer" | "business" | "utilities" | "social";

  export type WorkerEngine = "pdf" | "image" | "archive-crypto" | "audio" | "video" | "main-thread" | "custom-ui" | "server";

  export interface ToolDefinition extends PdfTool {
    engine: WorkerEngine;
    engineSlug?: string;        // Shared base tool when this slug is an SEO preset (e.g. "jpg-to-png" -> "image-convert")
    preset?: Record<string, unknown>;
    aliases: string[];          // Search keywords for instant filtering
    badge?: "NEW" | "POPULAR" | "PRINT-READY" | "P2P-SYNC" | "ZERO-UPLOAD" | "AI";
    supportsChaining?: boolean; // Whether output can feed ActionPanel P2P/G2P
    relatedSlugs?: string[];
  }
  ```

### 3.2 Dynamic Lazy Loading in `/tools/[slug]/page.tsx`
Currently `frontend/src/app/tools/[slug]/page.tsx` statically imports all 7 custom UIs and all 13 `Configs`. Importing 20+ new studios statically would inflate the shared chunk.
* **Change:** Replace static imports with `next/dynamic(..., { ssr: false, loading: () => <ToolSkeleton /> })` mapped via `engineSlug` / `slug`:
  * PDF custom editors (`PdfEditorUI`, `SignPdfUI`, `ScanToPdfUI`, etc.)
  * `ImageStudioUI` (handles Crop/Filter/Effects/Annotate/Redact/Transform/Convert/Compress/Watermark)
  * `ScreenshotStudioUI` (handles Device/Browser/macOS/Windows frames & stitch)
  * `ArchiveToolsUI` (handles ZIP Create/Extract/Browse, Batch Rename, File Inspector, Hex Viewer, Dupes, Compare)
  * `CryptoPrivacyUI` (handles AES-256 File/Text Encrypt/Decrypt, File Hash, Passwords, TOTP, SSH/RSA Keys)
  * `MediaRecorderUI` (handles Screen, Webcam, Voice, Photo Capture)
  * `VideoStudioUI` & `AudioStudioUI`
  * `QrBarcodeUI` (handles QR Generator + Wi-Fi/vCard/P2P + Live Camera/File Scanner + Barcode)
  * `DataStudioUI` (handles CSV Studio, Recharts Visualization, JSON Studio, JSONPath, SQL Export)
  * `BusinessDocUI` (handles Invoice, Receipt, Quote, Bill, Packing Slip PDF builders)
  * `LatexMarkdownUI` (handles LaTeX→PDF + Markdown live preview)
  * `DevPlaygroundUI` (handles HTTP Client, Regex, JWT, Formatters, Code-to-Image, CSS Generators, Calculators)
* **Result:** Visiting `/tools/zip-create` loads **zero** image, video, LaTeX, or PDF.js bytes.

### 3.3 Dedicated Web Workers (`frontend/public/workers/` & Bundled Module Workers)
Extend `useToolProcessor.ts` so `getWorker(engine)` spawns only the worker needed for that engine:
1. `pdf-processor.js` *(existing, keep `pdf-lib.min.js` local)*: Expand with `pdf-booklet`, `pdf-n-up`, `pdf-resize`, `pdf-margins`, `pdf-interleave`, `pdf-bates`, `pdf-header-footer`, `pdf-add-date`, `pdf-flatten`, `pdf-strip-metadata`, `pdf-inspect`.
2. `image-processor.worker.ts` *(bundled Vite/Webpack module worker or `/workers/image-processor.js`)*: Uses native browser `createImageBitmap()` + `OffscreenCanvas` (`convertToBlob({ type, quality })`) + pure-JS binary EXIF segment stripper + pure-JS multi-size `.ico` encoder + GIF encoder (`gifenc`). Zero server cost!
3. `archive-crypto.worker.ts`: Uses already-installed `fflate` / `jszip` + native `crypto.subtle` (`PBKDF2` 600,000 iterations + `AES-GCM` 256-bit + `SHA-256`/`SHA-512` streaming chunks) with progress events posted to `useToolProcessor`.

### 3.4 Universal `ActionPanel` & `PreviewModal` Upgrade (`ActionPanel.tsx`)
Currently `PreviewModal` only previews `image/*`, `application/pdf`, plain text/markdown, and shows an Office card. Upgrade `PreviewModal` cleanly for all new output types:
* **Audio (`audio/*`)**: Built-in `<audio controls />` player + duration/sample-rate metadata badge.
* **Video (`video/*`)**: Built-in `<video controls playsInline />` player + resolution/bitrate info.
* **ZIP Archives (`application/zip`)**: Inspect archive contents directly via `jszip` in modal (file tree + individual file sizes) before sending via P2P.
* **Structured Data (`.json`, `.csv`, `.tsv`, `.sql`, `.svg`, `.html`)**:
  * JSON → Formatted scrollable code block.
  * CSV → Clean HTML table preview (first 100 rows).
  * SVG → Safe `<img src={objectUrl} />` rendering on checkerboard grid (never inline un-sanitized `<svg>` DOM injection!).
* **Encrypted Files (`.s2me.enc` / `.enc`)**: Lock-shield summary card showing encryption spec (`AES-256-GCM · PBKDF2-SHA256`), original vs encrypted size, and highlighted CTA to **Share via P2P**.
* **Multi-File / Batch Actions**: When a batch tool outputs a ZIP or single file, ensure `saveToolOutput()` passes seamlessly to `/p2p?source=tool` and `/g2p/nearby?source=tool`.

### 3.5 Tools Hub UI & Navigation Upgrade (`/tools/page.tsx` & `SideRail.tsx`)
* **`SideRail.tsx`:** Update label `"PDF Tools"` (line 15) → `"Tools Hub"` (keeps `/tools` route and wrench icon intact).
* **`frontend/src/app/tools/page.tsx`:**
  * Support URL sync (`useSearchParams`) for `?category=images`, etc., because `ToolChrome.tsx` already links to `/tools?category=${tool.category}`!
  * Add horizontal scrollable **Domain Category Bar** with icons & counts + **"Print Shop Companions"** / **"P2P Security & Bundles"** / **"Most Popular"** quick-filter chips.
  * Add `Cmd/Ctrl + K` global fuzzy search shortcut inside `/tools` matching `title`, `description`, `slug`, `category`, and rich `aliases[]`.
  * Keep clean performance on 130+ cards: paginate or show category sections cleanly, avoid animating 500 cards simultaneously (`index * 0.02` stagger capped cleanly).

---

## 4. Security, CSP & Cross-Origin Isolation Guardrails

1. **DO NOT Enable Global `COOP: same-origin` / `COEP: require-corp` in `frontend/next.config.mjs`:**
   * Enabling COEP globally breaks Google AdSense, GTM/GA4, Razorpay Checkout, Google Fonts, and CDN-hosted scripts (`pdfjs-dist` cMaps on `unpkg.com`).
   * **Solution for Video/Audio WASM:** Use **WebCodecs / `MediaRecorder` / `OfflineAudioContext`** natively, OR load **single-threaded `@ffmpeg/core`** (no `SharedArrayBuffer` required!). Never compromise AdSense or Razorpay payments.
2. **Self-Hosted WASM / Vendor Assets Over External CDNs:**
   * Place static worker/WASM files under `frontend/public/wasm/` or bundle via Webpack npm imports so CSP `script-src` / `worker-src` `'self'` works offline and behind strict firewalls without adding untrusted CDN domains.
3. **Strict XSS Sandboxing for HTML/Markdown/SVG/Text Tools:**
   * `markdown-editor`, `html-to-pdf`, `svg-inspector`, and `html-css-js-playground` MUST sanitize HTML using `dompurify` (strip `<script>`, `<iframe>`, `on*` event attributes, `javascript:` URIs) and render live user HTML/CSS/JS playgrounds strictly inside `<iframe sandbox="allow-scripts" />` (WITHOUT `allow-same-origin`!).
   * SVG preview uses `<img src={blobUrl} />` instead of `dangerouslySetInnerHTML` so embedded SVG `<script>` tags cannot execute.
4. **Pure Client-Side Cryptography Standard:**
   * `encrypt-file` / `decrypt-file` / `encrypt-text` / `decrypt-text` use Web Crypto `PBKDF2` (SHA-256, 600,000 iterations, random 16-byte salt) + `AES-GCM` (256-bit key, random 12-byte IV), outputting a self-describing versioned binary envelope (`S2ME1` magic header + salt + IV + ciphertext) so any recipient on Share2Me can decrypt cleanly without needing the backend.

---

## 5. Phased Implementation Roadmap (Phases 1–5)

### Package Dependencies Checklist (`frontend/package.json`)
* **Already Installed (Use Immediately):**
  `pdf-lib`, `pdfjs-dist`, `jszip`, `fflate`, `qrcode`, `jsqr`, `react-qr-code`, `recharts`, `@monaco-editor/react`, `jose`, `lucide-react`, `framer-motion`, `canvas-confetti`.
* **Minimal High-Leverage New Dependencies (Add Incrementally per Phase):**
  * **Phase 1:** `jsbarcode` (~25KB), `otpauth` (~10KB, for TOTP 2FA).
  * **Phase 2:** `gifenc` (~8KB, ultra-fast pure-JS GIF encoder), `lucide` icons, custom binary EXIF/ICO helpers (zero bloat!).
  * **Phase 3:** `@ffmpeg/ffmpeg` + `@ffmpeg/util` + single-thread `@ffmpeg/core` (lazy-loaded dynamically ONLY on `/tools/video-*` pages!).
  * **Phase 4:** `marked` + `dompurify` + `turndown` (HTML↔Markdown), `papaparse` (streaming CSV parser), `diff` (fast text/JSON diff), `shiki` or `prismjs` (lightweight syntax highlighting for Code-to-Image), `@resvg/resvg-wasm` (optional crisp SVG→PNG fallback).

---

### Phase 1: Architecture Refactor + Files, Privacy/Crypto, QR & Missing Print-Ready PDF Tools (High Synergy)
**Goal:** Refactor the registry/shell, upgrade `ActionPanel` previews, and launch **~28 tools** using **almost 100% existing packages**.

| Sub-Suite | Tools & Slugs | Implementation Engine & Library | Share2Me Integration |
| :--- | :--- | :--- | :--- |
| **Files & Archives** | `zip-create`, `zip-extract`, `zip-browser`, `batch-rename`, `duplicate-files`, `file-compare`, `file-inspector`, `hex-viewer`, `file-size-analyzer` | `archive-crypto.worker` using **`fflate` / `jszip`** (already installed) + **`crypto.subtle.digest('SHA-256')`** + magic-byte file signature lookup (`%PDF`, `PK\x03\x04`, `\x89PNG`, etc.). | Bundle folder/files → 1-click **Share via P2P**! Preview ZIP tree inside `ActionPanel`. |
| **Privacy & Crypto** | `encrypt-file`, `decrypt-file`, `encrypt-text`, `decrypt-text`, `file-hash`, `text-redactor`, `password-generator`, `passphrase-generator`, `totp-generator`, `ssh-key-generator` | Web Crypto API (`PBKDF2` + `AES-GCM-256`, `ECDSA/RSA/Ed25519` JWK/PEM/OpenSSH exporter, regex PII matcher for emails/phones/cards/Aadhaar/PAN). `otpauth` for live 2FA codes. | Password-protect ANY file locally before sending over P2P or Cloud relay. |
| **QR & Barcodes** | `qr-generator` *(URL, Text, Wi-Fi `WIFI:T:WPA...`, Contact vCard, P2P Quick-Link)*, `qr-scanner`, `barcode-generator` *(Code128, EAN-13, UPC-A)* | **`qrcode`** & **`jsqr`** (already installed!) + `jsbarcode` exporting SVG/PNG/printable sheet PDF. | Generate print-ready QR posters → Send to Print Shop or PNG download. |
| **Missing PDF & Print Tools** | `pdf-booklet`, `pdf-n-up` *(2/4/6/9/16 pages/sheet)*, `pdf-resize` *(A4/Letter/A3/A5/Legal)*, `pdf-margins`, `pdf-interleave` *(front+back scans)*, `pdf-extract-odd-even`, `pdf-bates`, `pdf-header-footer`, `pdf-add-date`, `pdf-flatten`, `pdf-metadata` *(inspect & strip)*, `pdf-size-analyzer`, `pdf-fonts`, `pdf-attachments`, `pdf-images` *(extract embedded images)*, `pdf-to-text`, `pdf-word-counter`, `pdf-to-html`, `text-to-pdf`, `pdf-presentation`, `pdf-screenshot`, `pdf-restrict` | **Client (`pdf-lib` + `pdfjs-dist`):** `embedPages()` for N-up/Booklet imposition, page box resizing, Bates stamping, `form.flatten()`, embedded `PDFName.Image` stream extraction, `getTextContent()` word/text/HTML export, Metadata dict cleanup.<br>**Server (optional):** `pdf-restrict` / `pdf-change-password` via existing `backend/g2p/workers/engines/qpdf.js`. | Huge Print Shop synergy: N-up & Booklet drastically reduce print costs before hitting **Send to Nearby Print Shop**. |

---

### Phase 2: Complete Client-Side Image Studio Suite (High Traffic & Zero Server Cost)
**Goal:** Give Share2Me a full browser-native image suite (~26 core tools + format presets), complementing the existing Python/ONNX `bg-remover`.

| Sub-Suite | Tools & Slugs | Implementation Engine & Library | Share2Me Integration |
| :--- | :--- | :--- | :--- |
| **Optimize & Convert** | `image-compress`, `image-convert` *(+ SEO presets `jpg-to-png`, `png-to-jpg`, `jpg-to-webp`, `png-to-webp`, `webp-to-jpg`, `webp-to-png`, `avif-to-png`)*, `image-resize`, `image-optimizer`, `batch-images` *(batch resize/compress/convert → ZIP)* | Dedicated `image-processor` Web Worker (`createImageBitmap` + `OffscreenCanvas` `convertToBlob`, fallback to DOM `<canvas>` for Safari/WebP/AVIF compatibility) + `jszip` for batch outputs. | Output image or batch `.zip` flows straight to `ActionPanel` → P2P / G2P / Print Shop. |
| **Edit, Annotate & Redact** | `photo-editor` *(crop, rotate, straighten, brightness/contrast/saturation, text/arrows/draw)*, `image-redact` *(blur/pixelate sensitive areas)*, `image-watermark`, `image-border`, `rounded-corners`, `circle-crop`, `image-transform` *(batch rotate/crop)* | Custom React Canvas `ImageStudioUI` (HTML5 Canvas 2D with pointer/touch support, undo/redo history stack, CSS Filter/Canvas 2D pixel filters). | Hide Aadhaar/PAN/passwords/faces on screenshots right before sharing via P2P. |
| **Screenshot & Device Mockups** | `screenshot-studio`, `browser-mockup`, `macos-window-frame`, `windows-window-frame`, `phone-mockup`, `laptop-mockup`, `screenshot-stitch-vertical`, `screenshot-stitch-horizontal`, `image-split`, `contact-sheet` | Layered `ScreenshotStudioUI` canvas composer (gradient/mesh backgrounds, drop shadows, OS window chrome vectors, smart multi-screenshot auto-stitching, grid slicing → ZIP). | Ideal for creators/devs taking screenshots and dropping via Share2Me P2P. |
| **EXIF, Compare & Effects** | `exif-viewer`, `exif-remover`, `image-compare`, `color-extractor` / `image-palette`, `image-effects` *(21 filters: grayscale, sepia, duotone, sketch, halftone, pixelate, sharpen, blur, grain, vignette)*, `image-color-blindness`, `image-to-ascii` | Pure-JS JPEG APP1/APP13 segment parser & lossless stripper (zero re-encoding quality loss!), k-means/quantization color extractor, convolution/Sobel pixel kernels in Worker. | Strip GPS location from phone photos cleanly before sending to strangers. |
| **Icons, GIF & Fast Masking** | `gif-maker`, `gif-frames`, `favicon-generator` *(multi-size `.ico` + Apple/Android/PWA zip)*, `signature-extractor` *(paper scan → transparent PNG)*, `remove-solid-background`, `green-screen-remover`, `meme-generator`, `add-caption`, `sprite-sheet-generator`, `placeholder-image` | `gifenc` for animated GIF creation, pure-JS ICO header builder, adaptive luminance threshold + flood-fill / chroma-key canvas algorithms for instant zero-server signature & logo extraction (faster than AI U2-Net for black-ink-on-white-paper signatures!). | `signature-extractor` outputs directly into `SignPdfUI` / `PdfEditorUI` or downloads! |

---

### Phase 3: Capture, Video & Audio Media Suite (100% In-Browser)
**Goal:** Enable instant screen/audio recording and client-side media compression/trimming with **no heavy video uploads to R2/VM2**.

| Sub-Suite | Tools & Slugs | Implementation Engine & Library | Share2Me Integration |
| :--- | :--- | :--- | :--- |
| **Live Capture Studio** | `screen-recorder` *(screen/window/tab + mic + system audio)*, `webcam-recorder`, `voice-recorder`, `webcam-photo` | Native `navigator.mediaDevices.getDisplayMedia()` + `getUserMedia()` + `AudioContext` track mixing + `MediaRecorder` (`VP9/VP8/H264` or `Opus/WAV`) with live timer & preview. | **Killer Workflow:** Record screen/voice note → stop → immediately click **Share via P2P** without uploading to Google Drive or Loom! |
| **Video Processing Suite** | `video-compress`, `video-trim`, `video-crop`, `video-rotate`, `video-speed`, `mute-video`, `video-converter` *(MP4/WebM)*, `video-to-gif`, `video-frames`, `video-thumbnails`, `video-inspector`, `extract-audio` | Lazy-loaded single-thread `@ffmpeg/ffmpeg` (`@ffmpeg/core`, self-hosted in `/public/wasm/ffmpeg/`) for trim/compress/GIF/convert/extract; plus native `<video>` + `<canvas>` frame extraction for `video-frames` & `video-thumbnails` (instant, zero WASM load!). | Compress oversized WhatsApp/phone videos directly in-browser before sharing. |
| **Audio Processing Suite** | `audio-trimmer`, `audio-joiner`, `audio-converter` *(MP3/M4A/OGG/Video → 16/24/32-bit WAV)*, `audio-volume`, `audio-fade`, `audio-speed`, `audio-tempo`, `audio-pitch`, `normalize-audio`, `remove-silence`, `reverse-audio`, `stereo-to-mono`, `audio-waveform`, `audio-spectrogram`, `tone-generator` *(tone/noise/binaural/sweep/metronome)* | Native Web Audio API (`AudioContext`, `OfflineAudioContext`, `AnalyserNode` FFT for spectrogram & waveform visualization, pure-JS RIFF/WAV PCM encoder). Zero external WASM dependencies! | Preview audio waveform in `ActionPanel`, download WAV or share via P2P. |

---

### Phase 4: Business Printables, Academic/LaTeX & Data/Text Studio
**Goal:** Turn Share2Me into an everyday workstation for Indian students, freelancers, and Print Shop customers.

| Sub-Suite | Tools & Slugs | Implementation Engine & Library | Share2Me Integration |
| :--- | :--- | :--- | :--- |
| **Print-Ready Business Docs** | `invoice-generator` *(+ hourly `invoice-hours`)*, `receipt-generator`, `quote-generator`, `bill-generator` *(Cash Memo)*, `expense-report`, `packing-slip`, `purchase-order`, `proforma-invoice`, `credit-note` | Single unified parameterized **`BusinessDocUI`** template engine supporting GST/VAT rates, INR/USD/EUR/GBP currency, logo upload, line items, discounts, and client-side `pdf-lib` A4/Letter PDF compilation. | **Print-Shop Revenue Booster:** Walk-in & freelancer users generate formatted invoices/bills and send straight to a nearby Print Shop (`PDF` output). |
| **Academic & Writing** | `latex-editor` *(in-browser PDF compiler)*, `markdown-editor`, `text-diff`, `text-cleaner`, `text-analyzer` *(word/char/reading-time/repeat finder)*, `case-converter`, `slug-generator`, `find-replace`, `whitespace-visualizer`, `fancy-text-generator` | **LaTeX:** Self-hosted `SwiftLaTeX` WASM (or fallback KaTeX + Puppeteer server endpoint for complex packages) compiling `.tex` → PDF.<br>**Markdown:** `marked` + `dompurify` + `turndown` (HTML↔MD, TOC, link extractor).<br>**Diff:** `diff` library with side-by-side split view. | Students write LaTeX resumes/lab reports or Markdown notes → 1-click Print Shop or P2P transfer. |
| **Data & Spreadsheets** | `csv-studio` *(inspect columns, clean, dedupe, split/merge columns, sort/filter, plot charts)*, `json-studio` *(format, validate, tree view, flatten/unflatten, JSONPath, Schema, JSON→TS)*, `csv-to-json`, `json-to-csv`, `tsv-to-csv`, `csv-to-sql`, `json-to-sql`, `mock-data-generator`, `statistics-calculator` | **`papaparse`** + **`recharts`** (already installed!) for interactive Bar/Line/Pie/Scatter charts exported as PNG/SVG + `@monaco-editor/react` (already installed!) or lightweight CodeMirror/textarea tree explorer for JSON. | Export cleaned CSV/JSON or chart PNG directly via P2P / G2P. |

---

### Phase 5: Developer, Design, Social & Everyday Calculators
**Goal:** Capture high-intent long-tail organic search traffic using compact, fast React tools.

| Sub-Suite | Tools & Slugs | Implementation Engine & Library | Share2Me Integration |
| :--- | :--- | :--- | :--- |
| **Developer Toolkit** | `code-to-image`, `regex-tester`, `jwt-decoder`, `jwt-generator`, `http-client`, `curl-converter`, `base64`, `url-encoder`, `url-cleaner` *(strip utm/fbclid/gclid)*, `utm-builder`, `hash-generator`, `uuid-generator`, `timestamp-converter`, `cron-helper`, `sql-formatter`, `yaml-json`, `xml-formatter`, `html-css-js-playground`, `subnet-calculator`, `chmod-calculator`, `git-tools` | **`jose`** (already installed!) for JWT verify/sign, pure-JS encoders/formatters, `html-to-image` / `<canvas>` renderer for `code-to-image`, sandboxed `<iframe sandbox="allow-scripts">` for code playground. *(Note: `http-client` runs client `fetch()` directly with transparent CORS notice—never proxy arbitrary SSRF URLs through Express!)*. | Clean tracking URLs, generate code screenshots, or export API test results cleanly. |
| **Design & Social** | `svg-tools` *(viewer, optimizer, inspector, `svg-to-png`)*, `color-tools` *(HEX/RGB/HSL/OKLCH, palettes, WCAG contrast)*, `css-studio` *(gradient, mesh, shadow, glassmorphism, neumorphism, neo-brutalism, `clamp()`)*, `type-scale`, `font-inspector`, `social-image-maker` *(OG 1200×630, YouTube thumb, IG post/story, circle PFP)*, `social-character-counter`, `thread-splitter` | Pure-JS SVGO-style cleanup + `<canvas>` SVG rasterizer, FontFace API (`new FontFace().load()`) for local `.ttf/.woff2` preview, layered Canvas exporter for OG & Social graphics. | Creators design YouTube thumbnails or OG images in-browser and beam them to phones via P2P. |
| **Calculators & Utilities** | `dpi-calculator` *(Print DPI & px/inches)*, `aspect-ratio`, `unit-converter` *(bytes, length, weight, temp, speed, area, volume)*, `scientific-calculator`, `date-tools` *(diff, workdays, timezone, countdown)*, `timer` *(pomodoro/stopwatch)*, `number-to-words` *(cheque writer)*, `financial-calculators` *(EMI, Loan, SIP, Compound Interest, Profit Margin, Freelance Rate, Split Bill)*, `bmi-calculator`, `random-picker` | Stateless pure-TypeScript interactive calculator components with instant copy & shareable parameter URLs (`?v=...`). | `dpi-calculator` directly educates Print Shop customers on print resolution (`300 DPI`). |

---

## 6. SEO & Preset URL Multiplication Strategy

To match Jellykit’s organic SEO reach **without duplicating UI code**:
1. **Preset Routing in `tools/index.ts`:**
   * One core engine (`image-convert`) serves `/tools/image-convert`, `/tools/jpg-to-png`, `/tools/png-to-jpg`, `/tools/jpg-to-webp`, `/tools/png-to-webp`, `/tools/webp-to-png`, `/tools/avif-to-png`.
   * Each preset slug maps to `engineSlug: "image-convert"` and preloads `preset: { targetFormat: "image/png" }` on mount.
2. **Unique Metadata & Schema per Slug (`tools/[slug]/layout.tsx`):**
   * `generateMetadata` outputs tailored `<title>`, `<meta description>`, `canonical: /tools/${slug}`, and OpenGraph tags.
   * Add FAQ / SoftwareApplication JSON-LD structured data per tool to boost search rich snippets.
3. **Automatic Sitemap Updates (`frontend/src/app/sitemap.ts`):**
   * Line 71 imports `PDF_TOOLS` (or expanded `ALL_TOOLS`) dynamically—every new tool & preset automatically enters `sitemap.xml`.
4. **Canonical Internal Linking:**
   * Avoid thin duplicate pages: every preset tool displays tailored step-by-step usage copy, related tools grid (`relatedSlugs`), and Share2Me P2P/Print callouts.

---

## 7. Performance, Memory & OOM Guardrails

1. **Zero Main-Thread Stalls:**
   * All CPU/binary work (PDF manipulation, image batch conversion, ZIP compression, PBKDF2 encryption, hashing, CSV parsing >5MB) executes inside Web Workers using `Transferable` `ArrayBuffer`s (zero-copy ownership transfer).
2. **Memory & ObjectURL Cleanup:**
   * Strictly call `URL.revokeObjectURL(...)` on unmount and file reset.
   * For `<canvas>` / `OffscreenCanvas` batch loops (e.g., resizing 100 images), explicitly release contexts (`canvas.width = 0; canvas.height = 0; bitmap.close()`) after each image to prevent mobile Safari/Chrome tab crashes.
3. **Browser-Safe File Limits & User Warnings:**
   * **Client Video/FFmpeg:** Display a friendly advisory banner above `150 MB` ("Browser video processing works best under 150 MB; for huge raw files consider sending directly over Share2Me P2P!").
   * **ZIP / File Encryption:** Encrypt/zip files cleanly in memory/chunks and guard multi-GB batches with estimated RAM usage checks.
4. **Lazy Chunking:**
   * Keep `@ffmpeg/*`, `@monaco-editor/react`, `recharts`, `swiftlatex` strictly isolated inside dynamically imported route components (`ssr: false`). Enforce bundle size budget checks on `npm run build`.

---

## 8. Verification & QA Checklist

### Pre-Merge Checks per Phase
1. **Static Safety & Build:**
   * `npm run typecheck --prefix frontend` (`tsc --noEmit` → 0 errors).
   * `npm run build --prefix frontend` (standalone Next.js build succeeds cleanly; verify route chunk sizes remain small).
   * `npm run test:routing --prefix frontend` (routing checks pass).
2. **Core Integration Regression (Must Not Break Existing Site):**
   * Verify all existing 33 tools in `PDF_TOOLS` work identically.
   * Verify `ActionPanel` (`Download`, `Preview`, `Share via P2P`, `Send to G2P Inbox`) transfers the generated `File` into `/p2p?source=tool` and `/g2p/nearby?source=tool` via `toolOutputStore.ts` IndexedDB for **ZIP, Encrypted `.enc`, Audio WAV, Video WebM/MP4, Images, and Business PDFs**.
3. **Security & Browser Verification:**
   * Confirm **0 Content-Security-Policy (CSP) console errors** on live Next.js server (workers load from `'self'`, no COEP breakage on AdSense/Razorpay/Google Auth).
   * Test XSS payloads (`<script>alert(1)</script>`, `<img onerror=...>`, SVG scripts) inside `markdown-editor`, `html-css-js-playground`, `svg-tools`, and `csv-studio` — confirm zero execution.
   * Encrypt a test file with `encrypt-file`, transfer via P2P, and decrypt on a second browser tab with `decrypt-file` to verify byte-for-byte SHA-256 identity.
   * Verify mobile Chrome/Safari responsive layouts (375px viewport) and clean `SideRail` + `/tools` horizontal filter behavior.
