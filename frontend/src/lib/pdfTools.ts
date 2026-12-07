/**
 * Unified Tool Registry facade.
 * Modules split cleanly by domain under `@/lib/tools/*`; all legacy exports
 * (`PDF_TOOLS`, `TOOL_CATEGORIES`, `getToolBySlug`, `categoryLabel`, types)
 * are preserved here for zero-breakage compatibility across the codebase.
 */
export * from "./tools";
