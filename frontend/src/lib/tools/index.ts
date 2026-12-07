import { EXISTING_PDF_TOOLS } from "./pdf";
import { IMAGE_TOOLS } from "./images";
import { FILE_TOOLS, SECURITY_TOOLS } from "./files-and-security";
import { MEDIA_TOOLS } from "./media";
import { BUSINESS_TOOLS, DATA_TOOLS, TEXT_TOOLS } from "./business-data-text";
import {
  DEVELOPER_TOOLS,
  DESIGN_TOOLS,
  UTILITY_TOOLS,
  SOCIAL_TOOLS,
} from "./dev-design-utilities-social";
import { TOOL_CATEGORIES, type PdfTool, type ToolCategory } from "./types";

export * from "./types";

export const ALL_TOOLS: PdfTool[] = [
  ...EXISTING_PDF_TOOLS,
  ...IMAGE_TOOLS,
  ...FILE_TOOLS,
  ...SECURITY_TOOLS,
  ...MEDIA_TOOLS,
  ...BUSINESS_TOOLS,
  ...DATA_TOOLS,
  ...TEXT_TOOLS,
  ...DEVELOPER_TOOLS,
  ...DESIGN_TOOLS,
  ...UTILITY_TOOLS,
  ...SOCIAL_TOOLS,
];

/** Preserves backward compatibility with sitemap.ts, ToolDiscovery.tsx, and /tools consumers. */
export const PDF_TOOLS: PdfTool[] = ALL_TOOLS;

const TOOL_BY_SLUG = new Map<string, PdfTool>(ALL_TOOLS.map((t) => [t.slug, t]));

export function getToolBySlug(slug: string): PdfTool | undefined {
  return TOOL_BY_SLUG.get(slug);
}

export function getToolsByCategory(category: ToolCategory): PdfTool[] {
  return ALL_TOOLS.filter((t) => t.category === category);
}

export function categoryLabel(category: ToolCategory): string {
  return TOOL_CATEGORIES.find((c) => c.key === category)?.label ?? category;
}
