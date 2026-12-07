"use client";

import { use, useState } from "react";
import dynamic from "next/dynamic";
import { notFound } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PdfToolShell } from "@/components/PdfToolShell";
import { getToolBySlug, type PdfTool } from "@/lib/pdfTools";
import * as Configs from "@/components/tools/configs";

function StudioLoading() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-8">
      <div className="flex items-center gap-3 px-6 py-4 rounded-2xl bg-white border border-hairline shadow-sm">
        <Loader2 className="w-5 h-5 animate-spin text-ink" />
        <span className="text-sm font-semibold text-on-surface">Loading tool studio…</span>
      </div>
    </div>
  );
}

const ScanToPdfUI = dynamic(() => import("@/components/tools/ScanToPdfUI").then((m) => m.ScanToPdfUI), { ssr: false, loading: StudioLoading });
const SignPdfUI = dynamic(() => import("@/components/tools/SignPdfUI").then((m) => m.SignPdfUI), { ssr: false, loading: StudioLoading });
const PdfFormsUI = dynamic(() => import("@/components/tools/PdfFormsUI").then((m) => m.PdfFormsUI), { ssr: false, loading: StudioLoading });
const RedactPdfUI = dynamic(() => import("@/components/tools/RedactPdfUI").then((m) => m.RedactPdfUI), { ssr: false, loading: StudioLoading });
const ComparePdfUI = dynamic(() => import("@/components/tools/ComparePdfUI").then((m) => m.ComparePdfUI), { ssr: false, loading: StudioLoading });
const BgRemoverUI = dynamic(() => import("@/components/tools/BgRemoverUI").then((m) => m.BgRemoverUI), { ssr: false, loading: StudioLoading });
const PdfEditorUI = dynamic(() => import("@/components/tools/PdfEditorUI").then((m) => m.PdfEditorUI), { ssr: false, loading: StudioLoading });

// New Lazy-Loaded Tool Studios
const PdfInsightsUI = dynamic(() => import("@/components/tools/PdfInsightsUI").then((m) => m.PdfInsightsUI), { ssr: false, loading: StudioLoading });
const PdfPresenterUI = dynamic(() => import("@/components/tools/PdfPresenterUI").then((m) => m.PdfPresenterUI), { ssr: false, loading: StudioLoading });
const ArchiveToolsUI = dynamic(() => import("@/components/tools/ArchiveToolsUI").then((m) => m.ArchiveToolsUI), { ssr: false, loading: StudioLoading });
const CryptoPrivacyUI = dynamic(() => import("@/components/tools/CryptoPrivacyUI").then((m) => m.CryptoPrivacyUI), { ssr: false, loading: StudioLoading });
const QrBarcodeUI = dynamic(() => import("@/components/tools/QrBarcodeUI").then((m) => m.QrBarcodeUI), { ssr: false, loading: StudioLoading });
const ImageOptimizeUI = dynamic(() => import("@/components/tools/ImageOptimizeUI").then((m) => m.ImageOptimizeUI), { ssr: false, loading: StudioLoading });
const ImageEditAndRedactUI = dynamic(() => import("@/components/tools/ImageEditAndRedactUI").then((m) => m.ImageEditAndRedactUI), { ssr: false, loading: StudioLoading });
const ImageMetaAndExtractUI = dynamic(() => import("@/components/tools/ImageMetaAndExtractUI").then((m) => m.ImageMetaAndExtractUI), { ssr: false, loading: StudioLoading });
const MediaCaptureUI = dynamic(() => import("@/components/tools/MediaCaptureUI").then((m) => m.MediaCaptureUI), { ssr: false, loading: StudioLoading });
const BusinessAndAcademicUI = dynamic(() => import("@/components/tools/BusinessAndAcademicUI").then((m) => m.BusinessAndAcademicUI), { ssr: false, loading: StudioLoading });
const DataStudioUI = dynamic(() => import("@/components/tools/DataStudioUI").then((m) => m.DataStudioUI), { ssr: false, loading: StudioLoading });
const DevToolsUI = dynamic(() => import("@/components/tools/DevToolsUI").then((m) => m.DevToolsUI), { ssr: false, loading: StudioLoading });
const DesignSocialCalcUI = dynamic(() => import("@/components/tools/DesignSocialCalcUI").then((m) => m.DesignSocialCalcUI), { ssr: false, loading: StudioLoading });

interface PageProps {
  params: Promise<{ slug: string }>;
}

const ConfigMap: Record<string, React.ComponentType<Configs.ConfigProps>> = {
  "rotate-pdf": Configs.RotateConfig,
  "split-pdf": Configs.SplitConfig,
  "page-numbers": Configs.PageNumbersConfig,
  "watermark-pdf": Configs.WatermarkConfig,
  "protect-pdf": Configs.ProtectConfig,
  "unlock-pdf": Configs.UnlockConfig,
  "compress-pdf": Configs.CompressConfig,
  "crop-pdf": Configs.CropConfig,
  "organize-pdf": Configs.OrganizeConfig,
  "jpg-to-pdf": Configs.JpgToPdfConfig,
  "pdf-to-jpg": Configs.PdfToJpgConfig,
  "markdown-to-pdf": Configs.MarkdownToPdfConfig,
  "translate-pdf": Configs.TranslateConfig,
  "pdf-n-up": Configs.NUpConfig,
  "pdf-booklet": Configs.BookletConfig,
  "pdf-resize": Configs.ResizePdfConfig,
  "pdf-margins": Configs.MarginsConfig,
  "pdf-interleave": Configs.InterleaveConfig,
  "pdf-extract-odd-even": Configs.OddEvenConfig,
  "pdf-header-footer": Configs.HeaderFooterConfig,
  "pdf-add-date": Configs.HeaderFooterConfig,
  "pdf-bates": Configs.BatesConfig,
  "text-to-pdf": Configs.TextToPdfConfig,
};

const STUDIO_MAP: Record<string, React.ComponentType<{ tool: PdfTool }>> = {
  // Archive & File tools
  "zip-studio": ArchiveToolsUI,
  "batch-rename": ArchiveToolsUI,
  "file-analyzer": ArchiveToolsUI,
  "file-inspector": ArchiveToolsUI,
  // Security & Crypto
  "crypto-vault": CryptoPrivacyUI,
  "text-redactor": CryptoPrivacyUI,
  "password-studio": CryptoPrivacyUI,
  "totp-studio": CryptoPrivacyUI,
  "keygen-studio": CryptoPrivacyUI,
  // QR & Barcodes
  "qr-studio": QrBarcodeUI,
  "barcode-studio": QrBarcodeUI,
  // Image Studios
  "image-optimize": ImageOptimizeUI,
  "image-combine": ImageOptimizeUI,
  "image-compare": ImageOptimizeUI,
  "gif-maker": ImageOptimizeUI,
  "photo-editor": ImageEditAndRedactUI,
  "image-redact": ImageEditAndRedactUI,
  "screenshot-studio": ImageEditAndRedactUI,
  "exif-studio": ImageMetaAndExtractUI,
  "color-extractor": ImageMetaAndExtractUI,
  "favicon-generator": ImageMetaAndExtractUI,
  "signature-extractor": ImageMetaAndExtractUI,
  "image-ascii": ImageMetaAndExtractUI,
  // Media & Capture
  "recorder-studio": MediaCaptureUI,
  "video-studio": MediaCaptureUI,
  "audio-studio": MediaCaptureUI,
  "tone-studio": MediaCaptureUI,
  // Business, Academic, Text
  "business-docs": BusinessAndAcademicUI,
  "markdown-studio": BusinessAndAcademicUI,
  "diff-studio": BusinessAndAcademicUI,
  "text-studio": BusinessAndAcademicUI,
  "latex-studio": BusinessAndAcademicUI,
  // Data
  "csv-studio": DataStudioUI,
  "json-studio": DataStudioUI,
  "mock-data": DataStudioUI,
  "stats-studio": DataStudioUI,
  // Developer
  "code-to-image": DevToolsUI,
  "regex-studio": DevToolsUI,
  "jwt-studio": DevToolsUI,
  "encoding-studio": DevToolsUI,
  "dev-formatters": DevToolsUI,
  "http-studio": DevToolsUI,
  "code-playground": DevToolsUI,
  // Design, Calculators & Social
  "svg-studio": DesignSocialCalcUI,
  "design-studio": DesignSocialCalcUI,
  "calculator-suite": DesignSocialCalcUI,
  "social-studio": DesignSocialCalcUI,
  // PDF Insights & Presentation
  "pdf-metadata": PdfInsightsUI,
  "pdf-to-text": PdfInsightsUI,
  "pdf-size-analyzer": PdfInsightsUI,
  "pdf-images": PdfInsightsUI,
  "pdf-presentation": PdfPresenterUI,
};

const MARKDOWN_PLACEHOLDER = `# Project Notes

Write **Markdown** here, or upload a .md file instead.

## Highlights
- CommonMark and GitHub Flavored Markdown
- Tables, code blocks, task lists and links
- [x] Print-ready A4 output

| Item | Status |
| --- | --- |
| Draft | Ready |
`;

const TEXT_PLACEHOLDER = `Project Meeting Notes

1. Finalize direct WebRTC encryption handshake
2. Print booklet handouts via nearby Share2Me Print Shop
3. Verify offline worker conversion speed
`;

export default function ToolPage({ params }: PageProps) {
  const { slug } = use(params);
  const tool = getToolBySlug(slug);
  const [config, setConfig] = useState<Record<string, unknown>>({});

  if (!tool) {
    notFound();
  }

  const singleFileTools = new Set([
    "split-pdf", "rotate-pdf", "organize-pdf", "crop-pdf", "page-numbers",
    "pdf-to-jpg", "pdf-to-word", "pdf-to-excel", "pdf-to-powerpoint",
    "pdf-to-markdown", "pdf-to-pdfa", "watermark-pdf", "protect-pdf",
    "unlock-pdf", "sign-pdf", "repair-pdf", "ocr-pdf", "ai-summarizer",
    "translate-pdf", "html-to-pdf", "markdown-to-pdf", "text-to-pdf",
    "edit-pdf", "pdf-forms", "redact-pdf",
    "pdf-n-up", "pdf-booklet", "pdf-resize", "pdf-margins",
    "pdf-extract-odd-even", "pdf-header-footer", "pdf-add-date",
    "pdf-bates", "pdf-flatten",
  ]);

  if (tool.slug === "edit-pdf") return <PdfEditorUI tool={tool} />;
  if (tool.slug === "scan-to-pdf") return <ScanToPdfUI tool={tool} />;
  if (tool.slug === "sign-pdf") return <SignPdfUI tool={tool} />;
  if (tool.slug === "pdf-forms") return <PdfFormsUI tool={tool} />;
  if (tool.slug === "redact-pdf") return <RedactPdfUI tool={tool} />;
  if (tool.slug === "compare-pdf") return <ComparePdfUI tool={tool} />;
  if (tool.slug === "bg-remover") return <BgRemoverUI tool={tool} />;

  const engineKey = tool.engineSlug || tool.slug;
  const CustomStudio = STUDIO_MAP[engineKey];
  if (CustomStudio) {
    return <CustomStudio tool={tool} />;
  }

  const ConfigComponent = ConfigMap[engineKey] || ConfigMap[tool.slug];

  return (
    <PdfToolShell
      tool={tool}
      multiple={!singleFileTools.has(tool.slug)}
      toolConfig={config}
      allowTextInput={tool.slug === "markdown-to-pdf" || tool.slug === "text-to-pdf"}
      textPlaceholder={tool.slug === "text-to-pdf" ? TEXT_PLACEHOLDER : MARKDOWN_PLACEHOLDER}
      configSidebar={
        ConfigComponent ? <ConfigComponent config={config} onChange={setConfig} /> : undefined
      }
    />
  );
}
