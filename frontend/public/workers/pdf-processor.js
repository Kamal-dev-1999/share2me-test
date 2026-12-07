/**
 * Share2Me PDF Processing Microservice — Browser Web Worker
 *
 * Architecture: This file is the isolated "PDF Processing Service". It runs
 * in a dedicated worker thread. All PDF operations happen here and NEVER
 * block the main UI thread. Communication uses a typed message-passing API
 * identical to a REST API contract (slug + config in, progress events + blob out).
 *
 * Message Contract (Main → Worker):
 *   { type: 'PROCESS', requestId: string, slug: string, buffers: ArrayBuffer[], config: object }
 *
 * Message Contract (Worker → Main):
 *   { type: 'PROGRESS', requestId, pct: number, message: string }
 *   { type: 'COMPLETE',  requestId, buffer: ArrayBuffer, filename: string, mimeType: string }
 *   { type: 'ERROR',     requestId, code: string, message: string }
 *
 * Each handler is a completely isolated async function.
 * Adding a new tool = add one entry to TOOL_HANDLERS. Nothing else changes.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Import pdf-lib — loaded as a classic script via importScripts in the worker.
// Prioritize self-hosted local bundle to guarantee instant loading, zero CSP
// violations, and full offline/firewall resilience.
// ─────────────────────────────────────────────────────────────────────────────

if (typeof PDFLib === 'undefined') {
  try {
    importScripts('./pdf-lib.min.js');
  } catch (e1) {
    try {
      importScripts('/workers/pdf-lib.min.js');
    } catch (e2) {
      importScripts('https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js');
    }
  }
}

// pdf-lib is now available as the global `PDFLib`
const { PDFDocument, degrees, rgb, StandardFonts, PageSizes } = PDFLib;

// ─────────────────────────────────────────────────────────────────────────────
// Resilience Patch for pdf-lib (Hopding/pdf-lib issue #902)
// In non-standard or scanned PDFs, missing/pruned dictionary keys (such as in
// normalizedEntries: Font, XObject, ExtGState, or missing indirect refs) cause
// PDFContext.lookup to throw: "Expected instance of e, but got instance of undefined".
// This patch gracefully supplies empty fallbacks instead of crashing the worker.
// ─────────────────────────────────────────────────────────────────────────────
if (PDFLib && PDFLib.PDFContext && PDFLib.PDFContext.prototype.lookup) {
  const origLookup = PDFLib.PDFContext.prototype.lookup;
  PDFLib.PDFContext.prototype.lookup = function (ref, ...types) {
    try {
      return origLookup.call(this, ref, ...types);
    } catch (err) {
      if (err && err.message && err.message.includes('Expected instance of') && err.message.includes('undefined')) {
        if (PDFLib.PDFDict && types.includes(PDFLib.PDFDict)) return this.obj({});
        if (PDFLib.PDFArray && types.includes(PDFLib.PDFArray)) return this.obj([]);
        return undefined;
      }
      throw err;
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Utilities
// ─────────────────────────────────────────────────────────────────────────────

/** Emit a progress update back to the main thread */
function progress(requestId, pct, message) {
  self.postMessage({ type: 'PROGRESS', requestId, pct: Math.min(100, Math.max(0, pct)), message });
}

/** Emit final success result */
function complete(requestId, buffer, filename, mimeType = 'application/pdf') {
  self.postMessage({ type: 'COMPLETE', requestId, buffer, filename, mimeType }, [buffer]);
}

/** Emit an error */
function error(requestId, code, message) {
  self.postMessage({ type: 'ERROR', requestId, code, message });
}

/** Load a PDFDocument from an ArrayBuffer with copy-protection bypass */
async function loadPdf(buffer, config = {}) {
  try {
    return await PDFDocument.load(buffer, {
      ignoreEncryption: true,
      throwOnInvalidObject: false,
      password: config.password || undefined,
    });
  } catch (e) {
    if (e.message && e.message.includes('encrypted')) {
      throw Object.assign(new Error('This PDF is password-protected. Please provide the password in options.'), { code: 'ENCRYPTED' });
    }
    throw e;
  }
}

/** Parse a page range string like "1-3,5,7-9" into 0-indexed page indices */
function parsePageRange(rangeStr, totalPages) {
  if (!rangeStr || rangeStr.trim() === '') return Array.from({ length: totalPages }, (_, i) => i);
  const indices = new Set();
  for (const part of rangeStr.split(',')) {
    const [start, end] = part.trim().split('-').map(n => parseInt(n.trim(), 10) - 1);
    if (isNaN(start)) continue;
    const s = Math.max(0, start);
    const e = end !== undefined && !isNaN(end) ? Math.min(totalPages - 1, end) : s;
    for (let i = s; i <= e; i++) indices.add(i);
  }
  return [...indices].sort((a, b) => a - b);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tool Handlers
// Each handler is: async function(requestId, buffers, config) → void
// It MUST call either complete() or error() exactly once.
// ─────────────────────────────────────────────────────────────────────────────

const TOOL_HANDLERS = {

  // ── MERGE PDF ─────────────────────────────────────────────────────────────
  'merge-pdf': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading documents…');
    const merged = await PDFDocument.create();

    for (let i = 0; i < buffers.length; i++) {
      const doc = await loadPdf(buffers[i], config);
      const pageCount = doc.getPageCount();
      progress(requestId, 5 + Math.round(((i + 1) / buffers.length) * 80), `Merging document ${i + 1} of ${buffers.length}…`);
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach(p => merged.addPage(p));
    }

    progress(requestId, 90, 'Finalizing…');
    const bytes = await merged.save();
    complete(requestId, bytes.buffer, 'merged.pdf');
  },

  // ── SPLIT PDF ─────────────────────────────────────────────────────────────
  // For simplicity: produces a single PDF with the requested page range.
  // Multi-file split (one PDF per page) is a future enhancement (requires ZIP).
  'split-pdf': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const src = await loadPdf(buffers[0], config);
    const totalPages = src.getPageCount();
    const indices = parsePageRange(config.pageRange, totalPages);

    if (indices.length === 0) {
      error(requestId, 'INVALID_RANGE', 'The specified page range is out of bounds or invalid.');
      return;
    }

    progress(requestId, 30, `Extracting ${indices.length} page(s)…`);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    copied.forEach(p => out.addPage(p));

    progress(requestId, 90, 'Saving…');
    const bytes = await out.save();
    complete(requestId, bytes.buffer, 'split.pdf');
  },

  // ── ROTATE PDF ────────────────────────────────────────────────────────────
  'rotate-pdf': async (requestId, buffers, config) => {
    const rotateDeg = parseInt(config.degrees || '90', 10); // 90, 180, 270
    progress(requestId, 5, 'Loading document…');
    const doc = await loadPdf(buffers[0], config);
    const pages = doc.getPages();
    const indices = parsePageRange(config.pageRange, pages.length);

    progress(requestId, 30, 'Rotating pages…');
    for (const i of indices) {
      const page = pages[i];
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + rotateDeg) % 360));
    }

    progress(requestId, 90, 'Saving…');
    const bytes = await doc.save();
    complete(requestId, bytes.buffer, 'rotated.pdf');
  },

  // ── ORGANIZE PDF (REORDER) ────────────────────────────────────────────────
  // config.order: array of 0-based page indices in desired order e.g. [2,0,1]
  'organize-pdf': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const src = await loadPdf(buffers[0], config);
    const totalPages = src.getPageCount();
    const order = config.order
      ? config.order.map(n => parseInt(n, 10)).filter(n => n >= 0 && n < totalPages)
      : Array.from({ length: totalPages }, (_, i) => i);

    progress(requestId, 30, 'Reordering pages…');
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, order);
    copied.forEach(p => out.addPage(p));

    progress(requestId, 90, 'Saving…');
    const bytes = await out.save();
    complete(requestId, bytes.buffer, 'organized.pdf');
  },

  // ── CROP PDF ────────────────────hi──────────────────────────────────────────
  // config: { left, top, right, bottom } — margins to remove in points (1pt = 1/72 inch)
  'crop-pdf': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const doc = await loadPdf(buffers[0], config);
    const pages = doc.getPages();
    const { left = 0, top = 0, right = 0, bottom = 0 } = config;

    progress(requestId, 30, 'Cropping pages…');
    for (const page of pages) {
      const { width, height } = page.getSize();
      const newWidth = width - parseFloat(left) - parseFloat(right);
      const newHeight = height - parseFloat(top) - parseFloat(bottom);
      if (newWidth <= 0 || newHeight <= 0) {
        throw Object.assign(new Error('The crop margins are too large and result in an invalid page size.'), { code: 'INVALID_CROP' });
      }
      page.setCropBox(
        parseFloat(left),
        parseFloat(bottom),
        newWidth,
        newHeight,
      );
    }

    progress(requestId, 90, 'Saving…');
    const bytes = await doc.save();
    complete(requestId, bytes.buffer, 'cropped.pdf');
  },

  // ── PAGE NUMBERS ──────────────────────────────────────────────────────────
  // config: { position: 'bottom-center'|'bottom-right'|'top-center', startFrom: 1, fontSize: 11 }
  'page-numbers': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const doc = await loadPdf(buffers[0], config);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const fontSize = parseFloat(config.fontSize || '11');
    const startFrom = parseInt(config.startFrom || '1', 10);
    const position = config.position || 'bottom-center';
    const totalPages = pages.length;

    progress(requestId, 20, 'Adding page numbers…');
    for (let i = 0; i < totalPages; i++) {
      const page = pages[i];
      const { width, height } = page.getSize();
      const label = String(startFrom + i);
      const textWidth = font.widthOfTextAtSize(label, fontSize);

      let x, y;
      switch (position) {
        case 'bottom-left':   x = 36; y = 24; break;
        case 'bottom-right':  x = width - textWidth - 36; y = 24; break;
        case 'top-left':      x = 36; y = height - 36; break;
        case 'top-center':    x = (width - textWidth) / 2; y = height - 36; break;
        case 'top-right':     x = width - textWidth - 36; y = height - 36; break;
        case 'bottom-center':
        default:              x = (width - textWidth) / 2; y = 24;
      }

      page.drawText(label, { x, y, size: fontSize, font, color: rgb(0, 0, 0) });
      progress(requestId, 20 + Math.round(((i + 1) / totalPages) * 70), `Adding page numbers…`);
    }

    progress(requestId, 95, 'Saving…');
    const bytes = await doc.save();
    complete(requestId, bytes.buffer, 'numbered.pdf');
  },

  // ── JPG/PNG → PDF ─────────────────────────────────────────────────────────
  'jpg-to-pdf': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Creating PDF…');
    const doc = await PDFDocument.create();

    for (let i = 0; i < buffers.length; i++) {
      progress(requestId, 5 + Math.round(((i + 1) / buffers.length) * 80), `Embedding image ${i + 1} of ${buffers.length}…`);
      const bytes = new Uint8Array(buffers[i]);

      // Detect format by magic bytes
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
      let img;
      if (isPng) {
        img = await doc.embedPng(bytes);
      } else {
        img = await doc.embedJpg(bytes);
      }

      const { width, height } = img.scale(1);
      // fitToPage === true fits to A4; fitToPage === false retains original image dimensions
      const shouldFitA4 = config.fitToPage === true || (config.fitToPage !== false && config.pageSize !== 'fit');
      const pageSize = shouldFitA4 ? PageSizes.A4 : [width, height];
      const page = doc.addPage(pageSize);

      const maxW = page.getWidth();
      const maxH = page.getHeight();
      const scale = Math.min(maxW / width, maxH / height);

      page.drawImage(img, {
        x: (maxW - width * scale) / 2,
        y: (maxH - height * scale) / 2,
        width: width * scale,
        height: height * scale,
      });
    }

    progress(requestId, 95, 'Saving…');
    const bytes = await doc.save();
    complete(requestId, bytes.buffer, 'images.pdf');
  },

  // ── WATERMARK PDF ─────────────────────────────────────────────────────────
  // config: { text: 'CONFIDENTIAL', opacity: 0.25, angle: 45, fontSize: 64 }
  'watermark-pdf': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const doc = await loadPdf(buffers[0], config);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages();
    const text = config.text || 'CONFIDENTIAL';
    const fontSize = parseFloat(config.fontSize || '64');
    const opacity = parseFloat(config.opacity || '0.25');
    const angle = parseFloat(config.angle || '45');
    const totalPages = pages.length;

    for (let i = 0; i < totalPages; i++) {
      const page = pages[i];
      const { width, height } = page.getSize();
      const textWidth = font.widthOfTextAtSize(text, fontSize);

      try {
        page.drawText(text, {
          x: (width - textWidth) / 2,
          y: (height - fontSize) / 2,
          size: fontSize,
          font,
          color: rgb(0.5, 0.5, 0.5),
          opacity,
          rotate: degrees(angle),
        });
      } catch (err) {
        if (err.message && err.message.includes('WinAnsi')) {
          throw Object.assign(new Error('The watermark text contains unsupported characters (e.g., non-English characters or emojis). Please use standard English characters.'), { code: 'UNSUPPORTED_CHARACTERS' });
        }
        throw err;
      }
      progress(requestId, 10 + Math.round(((i + 1) / totalPages) * 80), 'Adding watermark…');
    }

    progress(requestId, 95, 'Saving…');
    const bytes = await doc.save();
    complete(requestId, bytes.buffer, 'watermarked.pdf');
  },



  // ── UNLOCK PDF ────────────────────────────────────────────────────────────
  // config: { password: string }
  'unlock-pdf': async (requestId, buffers, config) => {
    progress(requestId, 10, 'Attempting to unlock…');

    if (!config.password) {
      error(requestId, 'MISSING_PASSWORD', 'Please provide the document password.');
      return;
    }

    let src;
    try {
      src = await PDFDocument.load(buffers[0], { password: config.password });
    } catch (e) {
      error(requestId, 'WRONG_PASSWORD', 'The password is incorrect. Please try again.');
      return;
    }

    progress(requestId, 50, 'Removing password protection…');
    // Copy into a new unencrypted document
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach(p => out.addPage(p));

    progress(requestId, 90, 'Saving unlocked PDF…');
    const bytes = await out.save();
    complete(requestId, bytes.buffer, 'unlocked.pdf');
  },

  // ── COMPRESS PDF ──────────────────────────────────────────────────────────
  // Uses pdf-lib's built-in objectsPerTick optimization and re-saves.
  // Advanced image recompression requires canvas API (not available in Worker
  // by default) — for now this applies structural compression only.
  // config: { quality: 'screen' | 'ebook' | 'printer' } (maps to compression level)
  'compress-pdf': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const doc = await loadPdf(buffers[0], config);

    progress(requestId, 30, 'Optimizing structure…');
    // pdf-lib's useObjectStreams=true significantly reduces file size for most PDFs
    const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });

    progress(requestId, 95, 'Complete');
    complete(requestId, bytes.buffer, 'compressed.pdf');
  },

  // ── PDF → JPG ─────────────────────────────────────────────────────────────
  // This tool requires canvas API. In a Worker we use OffscreenCanvas if available.
  // Falls back to a structured error if OffscreenCanvas not supported (old browsers).
  'pdf-to-jpg': async (requestId, buffers, config) => {
    // PDF.js requires a full DOM environment — this tool must be handled
    // in the main thread (not the worker). We redirect to main thread handler.
    // The worker posts a special message that tells the main thread to handle it.
    self.postMessage({ type: 'DELEGATE_TO_MAIN', requestId, slug: 'pdf-to-jpg', buffers, config }, buffers);
  },

  // ── N-UP PDF (PAGES PER SHEET) ───────────────────────────────────────────
  'pdf-n-up': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const src = await loadPdf(buffers[0], config);
    const total = src.getPageCount();
    const n = [2, 4, 6, 9, 16].includes(Number(config.pagesPerSheet)) ? Number(config.pagesPerSheet) : 4;
    const baseSize = config.pageSize === 'Letter' ? PageSizes.Letter : PageSizes.A4;
    const drawBorder = config.drawBorder !== false;

    const cols = n === 2 ? 2 : n === 4 ? 2 : n === 6 ? 3 : n === 9 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    const sheetW = n === 2 || n === 6 ? Math.max(baseSize[0], baseSize[1]) : Math.min(baseSize[0], baseSize[1]);
    const sheetH = n === 2 || n === 6 ? Math.min(baseSize[0], baseSize[1]) : Math.max(baseSize[0], baseSize[1]);
    const margin = 18;
    const gutter = 10;
    const cellW = (sheetW - margin * 2 - gutter * (cols - 1)) / cols;
    const cellH = (sheetH - margin * 2 - gutter * (rows - 1)) / rows;

    const out = await PDFDocument.create();
    const srcIndices = src.getPageIndices();
    const totalSheets = Math.ceil(total / n);

    for (let s = 0; s < totalSheets; s++) {
      const sheet = out.addPage([sheetW, sheetH]);
      const slice = srcIndices.slice(s * n, (s + 1) * n);
      for (let slot = 0; slot < slice.length; slot++) {
        const srcPage = src.getPage(slice[slot]);
        const embedded = await out.embedPage(srcPage).catch(() => null);
        const col = slot % cols;
        const row = Math.floor(slot / cols);
        const x0 = margin + col * (cellW + gutter);
        const y0 = sheetH - margin - (row + 1) * cellH - row * gutter;

        if (drawBorder) {
          sheet.drawRectangle({ x: x0, y: y0, width: cellW, height: cellH, borderColor: rgb(0.82, 0.84, 0.87), borderWidth: 0.6 });
        }
        if (embedded) {
          const scale = Math.min(cellW / embedded.width, cellH / embedded.height) * 0.96;
          const dw = embedded.width * scale;
          const dh = embedded.height * scale;
          sheet.drawPage(embedded, {
            x: x0 + (cellW - dw) / 2,
            y: y0 + (cellH - dh) / 2,
            width: dw,
            height: dh,
          });
        }
      }
      progress(requestId, 10 + Math.round(((s + 1) / totalSheets) * 80), `Laying out sheet ${s + 1} of ${totalSheets}…`);
    }

    progress(requestId, 95, 'Finalizing N-up PDF…');
    const bytes = await out.save({ useObjectStreams: true });
    complete(requestId, bytes.buffer, `n-up-${n}x.pdf`);
  },

  // ── PDF BOOKLET MAKER (SADDLE-STITCH) ─────────────────────────────────────
  'pdf-booklet': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const src = await loadPdf(buffers[0], config);
    const total = src.getPageCount();
    const baseSize = config.pageSize === 'Letter' ? PageSizes.Letter : PageSizes.A4;
    const sheetW = Math.max(baseSize[0], baseSize[1]);
    const sheetH = Math.min(baseSize[0], baseSize[1]);
    const halfW = (sheetW - 24) / 2;
    const usableH = sheetH - 24;

    const paddedTotal = Math.ceil(Math.max(1, total) / 4) * 4;
    const out = await PDFDocument.create();
    const sheets = paddedTotal / 2;

    for (let s = 0; s < sheets; s++) {
      const sheet = out.addPage([sheetW, sheetH]);
      const isFront = s % 2 === 0;
      const k = Math.floor(s / 2);
      const leftNum = isFront ? paddedTotal - 2 * k : 2 * k + 2;
      const rightNum = isFront ? 2 * k + 1 : paddedTotal - (2 * k + 1);

      const slots = [leftNum - 1, rightNum - 1];
      for (let side = 0; side < 2; side++) {
        const idx = slots[side];
        if (idx >= 0 && idx < total) {
          const embedded = await out.embedPage(src.getPage(idx)).catch(() => null);
          if (embedded) {
            const scale = Math.min(halfW / embedded.width, usableH / embedded.height) * 0.96;
            const dw = embedded.width * scale;
            const dh = embedded.height * scale;
            const slotX = 12 + side * halfW;
            sheet.drawPage(embedded, {
              x: slotX + (halfW - dw) / 2,
              y: 12 + (usableH - dh) / 2,
              width: dw,
              height: dh,
            });
          }
        }
      }
      progress(requestId, 10 + Math.round(((s + 1) / sheets) * 80), `Imposing booklet sheet ${s + 1}/${sheets}…`);
    }

    progress(requestId, 95, 'Saving booklet PDF…');
    const bytes = await out.save({ useObjectStreams: true });
    complete(requestId, bytes.buffer, 'booklet.pdf');
  },

  // ── RESIZE PDF PAGES ──────────────────────────────────────────────────────
  'pdf-resize': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const src = await loadPdf(buffers[0], config);
    const total = src.getPageCount();
    const sizeMap = {
      A4: PageSizes.A4,
      Letter: PageSizes.Letter,
      A3: PageSizes.A3,
      A5: PageSizes.A5,
      Legal: PageSizes.Legal,
      B5: PageSizes.B5,
    };
    const rawTarget = sizeMap[config.targetSize] || PageSizes.A4;
    const out = await PDFDocument.create();

    for (let i = 0; i < total; i++) {
      const srcPage = src.getPage(i);
      const { width: sw, height: sh } = srcPage.getSize();
      const target = config.keepOrientation !== false && sw > sh
        ? [Math.max(rawTarget[0], rawTarget[1]), Math.min(rawTarget[0], rawTarget[1])]
        : rawTarget;
      const outPage = out.addPage(target);
      const embedded = await out.embedPage(srcPage).catch(() => null);
      if (embedded) {
        const scale = config.scaleMode === 'fill'
          ? Math.max(target[0] / embedded.width, target[1] / embedded.height)
          : Math.min(target[0] / embedded.width, target[1] / embedded.height);
        const dw = embedded.width * scale;
        const dh = embedded.height * scale;
        outPage.drawPage(embedded, {
          x: (target[0] - dw) / 2,
          y: (target[1] - dh) / 2,
          width: dw,
          height: dh,
        });
      }
      progress(requestId, 10 + Math.round(((i + 1) / total) * 80), `Resizing page ${i + 1}/${total}…`);
    }

    progress(requestId, 95, 'Saving resized PDF…');
    const bytes = await out.save();
    complete(requestId, bytes.buffer, `resized-${(config.targetSize || 'A4').toLowerCase()}.pdf`);
  },

  // ── ADD PDF MARGINS ───────────────────────────────────────────────────────
  'pdf-margins': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const src = await loadPdf(buffers[0], config);
    const total = src.getPageCount();
    const ptPerMm = 2.83465;
    const top = (parseFloat(config.topMm ?? '15') || 0) * ptPerMm;
    const right = (parseFloat(config.rightMm ?? '15') || 0) * ptPerMm;
    const bottom = (parseFloat(config.bottomMm ?? '15') || 0) * ptPerMm;
    const left = (parseFloat(config.leftMm ?? '20') || 0) * ptPerMm;
    const out = await PDFDocument.create();

    for (let i = 0; i < total; i++) {
      const srcPage = src.getPage(i);
      const { width, height } = srcPage.getSize();
      const outPage = out.addPage([width + left + right, height + top + bottom]);
      const embedded = await out.embedPage(srcPage).catch(() => null);
      if (embedded) {
        outPage.drawPage(embedded, { x: left, y: bottom, width, height });
      }
      progress(requestId, 10 + Math.round(((i + 1) / total) * 80), `Adding margins (${i + 1}/${total})…`);
    }

    progress(requestId, 95, 'Saving PDF…');
    const bytes = await out.save();
    complete(requestId, bytes.buffer, 'margined.pdf');
  },

  // ── INTERLEAVE FRONT & BACK SCANS ─────────────────────────────────────────
  'pdf-interleave': async (requestId, buffers, config) => {
    if (buffers.length < 2) {
      error(requestId, 'NEED_TWO_PDFS', 'Please select both a Front Scan PDF and a Back Scan PDF.');
      return;
    }
    progress(requestId, 10, 'Loading front & back PDFs…');
    const frontDoc = await loadPdf(buffers[0], config);
    const backDoc = await loadPdf(buffers[1], config);
    const out = await PDFDocument.create();

    const frontIndices = frontDoc.getPageIndices();
    let backIndices = backDoc.getPageIndices();
    if (config.reverseBack !== false) {
      backIndices = [...backIndices].reverse();
    }

    const copiedFront = await out.copyPages(frontDoc, frontIndices);
    const copiedBack = await out.copyPages(backDoc, backIndices);
    const maxLen = Math.max(copiedFront.length, copiedBack.length);

    for (let i = 0; i < maxLen; i++) {
      if (i < copiedFront.length) out.addPage(copiedFront[i]);
      if (i < copiedBack.length) out.addPage(copiedBack[i]);
      progress(requestId, 20 + Math.round(((i + 1) / maxLen) * 70), `Interleaving pair ${i + 1}/${maxLen}…`);
    }

    progress(requestId, 95, 'Saving interleaved PDF…');
    const bytes = await out.save();
    complete(requestId, bytes.buffer, 'interleaved.pdf');
  },

  // ── EXTRACT ODD / EVEN / REVERSE ──────────────────────────────────────────
  'pdf-extract-odd-even': async (requestId, buffers, config) => {
    progress(requestId, 10, 'Loading document…');
    const src = await loadPdf(buffers[0], config);
    const total = src.getPageCount();
    const mode = config.mode || 'odd';
    let indices = [];
    if (mode === 'odd') {
      indices = Array.from({ length: total }, (_, i) => i).filter(i => i % 2 === 0);
    } else if (mode === 'even') {
      indices = Array.from({ length: total }, (_, i) => i).filter(i => i % 2 === 1);
    } else {
      indices = Array.from({ length: total }, (_, i) => total - 1 - i);
    }

    if (indices.length === 0) {
      error(requestId, 'EMPTY_SELECTION', 'No pages matched that selection (e.g. a 1-page PDF has no even pages).');
      return;
    }

    progress(requestId, 50, `Extracting ${indices.length} page(s)…`);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    copied.forEach(p => out.addPage(p));

    progress(requestId, 95, 'Saving PDF…');
    const bytes = await out.save();
    complete(requestId, bytes.buffer, `${mode}-pages.pdf`);
  },

  // ── HEADER & FOOTER / DATE STAMP ──────────────────────────────────────────
  'pdf-header-footer': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const doc = await loadPdf(buffers[0], config);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const total = pages.length;
    const fontSize = Math.max(7, Math.min(24, parseFloat(config.fontSize || '10')));
    const todayStr = (config.customDate && String(config.customDate).trim()) || new Date().toISOString().slice(0, 10);

    const resolveTokens = (tmpl, idx) =>
      String(tmpl || '')
        .replace(/\{page\}/gi, String(idx + 1))
        .replace(/\{total\}/gi, String(total))
        .replace(/\{date\}/gi, todayStr);

    const sanitizeAnsi = (s) => s.replace(/[^\x20-\x7E\xA0-\xFF]/g, '-');

    for (let i = 0; i < total; i++) {
      const p = pages[i];
      const { width, height } = p.getSize();
      const entries = [
        { text: sanitizeAnsi(resolveTokens(config.headerLeft, i)), align: 'left', y: height - 26 },
        { text: sanitizeAnsi(resolveTokens(config.headerCenter, i)), align: 'center', y: height - 26 },
        { text: sanitizeAnsi(resolveTokens(config.headerRight, i)), align: 'right', y: height - 26 },
        { text: sanitizeAnsi(resolveTokens(config.footerLeft, i)), align: 'left', y: 18 },
        { text: sanitizeAnsi(resolveTokens(config.footerCenter, i)), align: 'center', y: 18 },
        { text: sanitizeAnsi(resolveTokens(config.footerRight, i)), align: 'right', y: 18 },
      ];
      for (const item of entries) {
        if (!item.text.trim()) continue;
        const tw = font.widthOfTextAtSize(item.text, fontSize);
        const x = item.align === 'left' ? 32 : item.align === 'right' ? width - tw - 32 : (width - tw) / 2;
        p.drawText(item.text, { x, y: item.y, size: fontSize, font, color: rgb(0.2, 0.22, 0.25) });
      }
      progress(requestId, 15 + Math.round(((i + 1) / total) * 75), `Stamping page ${i + 1}/${total}…`);
    }

    progress(requestId, 95, 'Saving PDF…');
    const bytes = await doc.save();
    complete(requestId, bytes.buffer, 'stamped.pdf');
  },

  // ── BATES NUMBERING ───────────────────────────────────────────────────────
  'pdf-bates': async (requestId, buffers, config) => {
    progress(requestId, 5, 'Loading document…');
    const doc = await loadPdf(buffers[0], config);
    const font = await doc.embedFont(StandardFonts.CourierBold);
    const pages = doc.getPages();
    const total = pages.length;
    const prefix = String(config.prefix ?? 'DOC-').replace(/[^\x20-\x7E]/g, '');
    const suffix = String(config.suffix ?? '').replace(/[^\x20-\x7E]/g, '');
    const startNum = Math.max(0, parseInt(config.startNumber || '1', 10));
    const digits = Math.max(1, Math.min(12, parseInt(config.digits || '6', 10)));
    const fontSize = Math.max(8, Math.min(24, parseFloat(config.fontSize || '11')));
    const position = config.position || 'bottom-right';

    for (let i = 0; i < total; i++) {
      const p = pages[i];
      const { width, height } = p.getSize();
      const numStr = String(startNum + i).padStart(digits, '0');
      const label = `${prefix}${numStr}${suffix}`;
      const tw = font.widthOfTextAtSize(label, fontSize);
      const x = position.includes('left') ? 28 : width - tw - 28;
      const y = position.includes('top') ? height - 28 : 20;
      p.drawRectangle({ x: x - 4, y: y - 3, width: tw + 8, height: fontSize + 6, color: rgb(1, 1, 1), opacity: 0.85 });
      p.drawText(label, { x, y, size: fontSize, font, color: rgb(0.05, 0.05, 0.08) });
      progress(requestId, 15 + Math.round(((i + 1) / total) * 75), `Applying Bates stamp ${i + 1}/${total}…`);
    }

    progress(requestId, 95, 'Saving Bates PDF…');
    const bytes = await doc.save();
    complete(requestId, bytes.buffer, 'bates-numbered.pdf');
  },

  // ── FLATTEN PDF FORM ──────────────────────────────────────────────────────
  'pdf-flatten': async (requestId, buffers, config) => {
    progress(requestId, 15, 'Loading PDF form…');
    const doc = await loadPdf(buffers[0], config);
    progress(requestId, 55, 'Flattening interactive form fields…');
    try {
      const form = doc.getForm();
      form.flatten();
    } catch {
      // No interactive AcroForm fields or already flat — re-save cleanly
    }
    progress(requestId, 90, 'Saving flattened PDF…');
    const bytes = await doc.save({ useObjectStreams: true });
    complete(requestId, bytes.buffer, 'flattened.pdf');
  },

  // ── TEXT TO PDF ───────────────────────────────────────────────────────────
  'text-to-pdf': async (requestId, buffers, config) => {
    progress(requestId, 10, 'Formatting text document…');
    const rawText = new TextDecoder('utf-8').decode(new Uint8Array(buffers[0]));
    const cleanText = rawText
      .replace(/\r\n/g, '\n')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2022/g, '*')
      .replace(/\t/g, '    ')
      .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, ' ');

    const doc = await PDFDocument.create();
    const fontName = config.fontFamily === 'Courier'
      ? StandardFonts.Courier
      : config.fontFamily === 'TimesRoman'
      ? StandardFonts.TimesRoman
      : StandardFonts.Helvetica;
    const font = await doc.embedFont(fontName);
    const pageSize = config.pageSize === 'Letter' ? PageSizes.Letter : PageSizes.A4;
    const fontSize = Math.max(8, Math.min(20, parseFloat(config.fontSize || '11')));
    const margin = 48;
    const lineHeight = fontSize * 1.45;
    const maxWidth = pageSize[0] - margin * 2;

    const lines = [];
    for (const para of cleanText.split('\n')) {
      if (para.trim() === '') {
        lines.push('');
        continue;
      }
      const words = para.split(/\s+/);
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
          current = candidate;
        } else {
          if (current) lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
    }

    let page = doc.addPage(pageSize);
    let y = pageSize[1] - margin;
    for (let i = 0; i < lines.length; i++) {
      if (y < margin + lineHeight) {
        page = doc.addPage(pageSize);
        y = pageSize[1] - margin;
      }
      if (lines[i]) {
        page.drawText(lines[i], { x: margin, y, size: fontSize, font, color: rgb(0.08, 0.08, 0.1) });
      }
      y -= lineHeight;
    }

    progress(requestId, 95, 'Saving PDF…');
    const bytes = await doc.save();
    complete(requestId, bytes.buffer, 'text-document.pdf');
  },

};

// ─────────────────────────────────────────────────────────────────────────────
// Message Router — dispatches incoming messages to the correct handler
// ─────────────────────────────────────────────────────────────────────────────

self.onmessage = async function (event) {
  const { type, requestId, slug, buffers, config } = event.data;

  if (type !== 'PROCESS') return;

  const handler = TOOL_HANDLERS[slug];

  if (!handler) {
    error(requestId, 'UNKNOWN_TOOL', `No handler registered for tool: "${slug}". This tool may require server-side processing.`);
    return;
  }

  try {
    await handler(requestId, buffers, config || {});
  } catch (err) {
    const code = err.code || 'PROCESSING_ERROR';
    const message = err.message || 'An unexpected error occurred while processing your file.';
    error(requestId, code, message);
  }
};
