"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Shuffle, Sparkles } from "lucide-react";
import { PDF_TOOLS, categoryLabel, type PdfTool } from "@/lib/pdfTools";

/**
 * Native-feeling discovery for the PDF tools. Only shipped, non-AI tools are
 * eligible so a recommendation never sends someone to an unfinished feature.
 */
const DISCOVERY_TOOLS = PDF_TOOLS.filter(
  (tool) => tool.phase === "ready" && tool.category !== "ai",
);

const DEFAULT_TOOL = DISCOVERY_TOOLS[0];

function pickTool(currentSlug?: string): PdfTool {
  const pool = currentSlug
    ? DISCOVERY_TOOLS.filter((tool) => tool.slug !== currentSlug)
    : DISCOVERY_TOOLS;

  return pool[Math.floor(Math.random() * pool.length)] ?? DEFAULT_TOOL;
}

function ToolIcon({ tool, size = "sm" }: { tool: PdfTool; size?: "sm" | "md" }) {
  const Icon = tool.icon;
  const box = size === "md" ? "w-11 h-11 rounded-[15px]" : "w-9 h-9 rounded-[12px]";
  const glyph = size === "md" ? "w-5 h-5" : "w-4 h-4";

  return (
    <span
      className={`${box} shrink-0 flex items-center justify-center bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4338CA] text-white shadow-[0_5px_14px_-3px_rgba(91,33,182,0.55)]`}
      aria-hidden="true"
    >
      <Icon className={glyph} strokeWidth={2.2} />
    </span>
  );
}

export function ToolDiscovery({
  variant = "inline",
  className = "",
  onNavigate,
}: {
  variant?: "inline" | "folder" | "chip";
  className?: string;
  onNavigate?: () => void;
}) {
  // Deterministic first render keeps SSR and hydration identical; the random
  // pick happens after mount, once per visit.
  const [tool, setTool] = useState<PdfTool>(DEFAULT_TOOL);

  useEffect(() => {
    setTool(pickTool(DEFAULT_TOOL.slug));
  }, []);

  const shuffle = () => setTool((current) => pickTool(current.slug));
  const isFolder = variant === "folder";
  const isChip = variant === "chip";

  return (
    <div
      data-tool-discovery
      data-tool-variant={variant}
      data-tool-slug={tool.slug}
      className={[
        "group/discovery relative flex min-w-0 items-center border border-white/80 bg-white/55 backdrop-blur-md",
        isChip
          ? "gap-1 rounded-full py-1 pl-2.5 pr-1 shadow-[0_4px_14px_rgba(30,20,60,0.08)]"
          : isFolder
            ? "gap-3 rounded-2xl p-3.5 shadow-[0_8px_24px_rgba(30,20,60,0.08)]"
            : "gap-2.5 rounded-2xl px-3 py-2.5 shadow-[0_6px_18px_rgba(30,20,60,0.07)]",
        className,
      ].join(" ")}
    >
      <Link
        href={`/tools/${tool.slug}`}
        aria-label={`Try ${tool.title} — ${tool.description}`}
        onClick={onNavigate}
        className={[
          "flex min-w-0 flex-1 items-center outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white",
          isChip ? "gap-1.5 rounded-full" : "gap-2.5 rounded-xl",
        ].join(" ")}
      >
        {isChip ? (
          <>
            <Sparkles
              className="w-3 h-3 shrink-0 text-[#6D28D9]"
              strokeWidth={2.5}
              aria-hidden="true"
            />
            <span className="min-w-0 truncate text-[10px] font-bold tracking-tight text-[#171226]">
              Try <span className="text-[#6D28D9]">{tool.title}</span>
            </span>
          </>
        ) : (
          <>
            <ToolIcon tool={tool} size={isFolder ? "md" : "sm"} />

            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-[#6D28D9]">
                <Sparkles className="w-2.5 h-2.5" strokeWidth={2.5} aria-hidden="true" />
                {isFolder ? "Try a tool" : "Quick tool"}
                <span className="font-semibold tracking-[0.06em] text-[#6B6480]">
                  · {categoryLabel(tool.category)}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[12px] font-semibold leading-4 text-[#171226]">
                {tool.title}
              </span>
              <span
                className={`${isFolder ? "line-clamp-2" : "hidden sm:block truncate"} mt-0.5 text-[10.5px] leading-4 text-[#4B4560]`}
              >
                {tool.description}
              </span>
            </span>

            <span className="shrink-0 self-center w-6 h-6 rounded-full bg-white/70 border border-white/90 flex items-center justify-center text-[#4B4560] transition-transform duration-200 group-hover/discovery:translate-x-0.5 group-hover/discovery:text-[#171226]">
              <ArrowRight className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />
            </span>
          </>
        )}
      </Link>

      <button
        type="button"
        onClick={shuffle}
        aria-label="Show another tool"
        title="Show another tool"
        className={[
          "shrink-0 rounded-full flex items-center justify-center text-[#6B6480] hover:text-[#171226] hover:bg-white/80 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/70",
          isChip ? "w-5 h-5" : "w-7 h-7",
        ].join(" ")}
      >
        <Shuffle
          className={isChip ? "w-3 h-3" : "w-3.5 h-3.5"}
          strokeWidth={2.3}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
