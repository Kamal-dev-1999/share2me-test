import type { LucideIcon } from "lucide-react";

export type ToolCategory =
  | "organize"
  | "convert-to-pdf"
  | "convert-from-pdf"
  | "edit"
  | "security"
  | "optimize"
  | "ai"
  | "images"
  | "files"
  | "media"
  | "data"
  | "text"
  | "business"
  | "design"
  | "developer"
  | "utilities"
  | "social";

export type ToolPhase = "ready" | "soon";

export type ToolProcessingTier =
  | "client"   // Runs locally in browser / Web Worker (zero server cost)
  | "server"   // Runs in backend BullMQ queue (LibreOffice, Puppeteer, AI, QPDF)
  | "hybrid";  // Client first with optional server fallback

export interface PdfTool {
  /** URL slug — matches `/tools/{slug}`. */
  slug: string;
  /** Display title. */
  title: string;
  /** Concise description shown on cards, tool header, and SEO meta tags. */
  description: string;
  /** Lucide icon rendered inside the icon tile. */
  icon: LucideIcon;
  /** Grouping used by landing-page filter tabs & breadcrumbs. */
  category: ToolCategory;
  /** `ready` = live tool. `soon` = placeholder. */
  phase: ToolPhase;
  /** Where processing runs. */
  processingTier: ToolProcessingTier;
  /** Short badge shown on card (e.g. "DOCX", "PNG/JPG", "AES-256", "PRINT"). */
  tag?: string;
  /** MIME types / extensions accepted by dropzones. */
  accept?: string[];
  /** Search keywords for instant filtering on `/tools`. */
  aliases?: string[];
  /**
   * When set, this tool is a dedicated SEO / preset entry point powered by a shared UI engine
   * (e.g. `jpg-to-png` -> engineSlug: `"image-convert"` with `preset: { format: "image/png" }`).
   */
  engineSlug?: string;
  /** Initial preset configuration injected into the shared UI engine. */
  preset?: Record<string, unknown>;
  /** Hide preset alias cards from the default unfiltered `/tools` grid while keeping routes & search active. */
  isPreset?: boolean;
  /** Accent hint for 3D icon card gradients. */
  accent?: string;
}

export const TOOL_CATEGORIES: { key: ToolCategory; label: string }[] = [
  { key: "organize",          label: "Organize PDF" },
  { key: "convert-to-pdf",    label: "Convert to PDF" },
  { key: "convert-from-pdf",  label: "Convert from PDF" },
  { key: "edit",              label: "Edit PDF" },
  { key: "security",          label: "Security & Crypto" },
  { key: "optimize",          label: "Optimize PDF" },
  { key: "ai",                label: "AI Tools" },
  { key: "images",            label: "Images" },
  { key: "files",             label: "Files & ZIP" },
  { key: "media",             label: "Audio & Video" },
  { key: "business",          label: "Business & Print" },
  { key: "data",              label: "Data & CSV/JSON" },
  { key: "text",              label: "Text & LaTeX" },
  { key: "developer",         label: "Developer" },
  { key: "design",            label: "Design & CSS" },
  { key: "utilities",         label: "QR & Calculators" },
  { key: "social",            label: "Social & OG" },
];
