"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search, ShieldCheck, Sparkles, Zap, ArrowRight, X,
  LayoutGrid, ChevronLeft, ChevronRight, SlidersHorizontal,
} from "lucide-react";
import {
  PDF_TOOLS,
  TOOL_CATEGORIES,
  type ToolCategory,
  type PdfTool,
  categoryLabel,
} from "@/lib/pdfTools";

type CategoryFilter = "all" | ToolCategory;

const CORE_TOOLS = PDF_TOOLS.filter((t) => !t.isPreset);
const READY_COUNT = CORE_TOOLS.filter((t) => t.phase === "ready").length;

const CATEGORY_3D_STYLES: Record<string, { bg: string; shadow: string; text: string }> = {
  images: { bg: "bg-gradient-to-br from-pink-500 via-rose-500 to-orange-500", shadow: "shadow-[0_8px_20px_-4px_rgba(244,63,94,0.45)]", text: "text-white" },
  files: { bg: "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500", shadow: "shadow-[0_8px_20px_-4px_rgba(245,158,11,0.45)]", text: "text-white" },
  security: { bg: "bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700", shadow: "shadow-[0_8px_20px_-4px_rgba(16,185,129,0.45)]", text: "text-white" },
  media: { bg: "bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-700", shadow: "shadow-[0_8px_20px_-4px_rgba(139,92,246,0.45)]", text: "text-white" },
  business: { bg: "bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-800", shadow: "shadow-[0_8px_20px_-4px_rgba(37,99,235,0.45)]", text: "text-white" },
  data: { bg: "bg-gradient-to-br from-teal-500 via-emerald-600 to-green-700", shadow: "shadow-[0_8px_20px_-4px_rgba(20,184,166,0.45)]", text: "text-white" },
  text: { bg: "bg-gradient-to-br from-slate-600 via-zinc-700 to-neutral-800", shadow: "shadow-[0_8px_20px_-4px_rgba(71,85,105,0.45)]", text: "text-white" },
  developer: { bg: "bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700", shadow: "shadow-[0_8px_20px_-4px_rgba(14,165,233,0.45)]", text: "text-white" },
  design: { bg: "bg-gradient-to-br from-fuchsia-500 via-purple-600 to-pink-600", shadow: "shadow-[0_8px_20px_-4px_rgba(217,70,239,0.45)]", text: "text-white" },
  utilities: { bg: "bg-gradient-to-br from-cyan-500 via-teal-500 to-blue-600", shadow: "shadow-[0_8px_20px_-4px_rgba(6,182,212,0.45)]", text: "text-white" },
  social: { bg: "bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600", shadow: "shadow-[0_8px_20px_-4px_rgba(236,72,153,0.45)]", text: "text-white" },
};

// Vibrant 3D Icon styling per tool
const TOOL_3D_STYLES: Record<string, { bg: string; shadow: string; text: string }> = {
  // AI Tools
  "bg-remover": {
    bg: "bg-gradient-to-br from-emerald-400 via-teal-500 to-indigo-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(20,184,166,0.45)]",
    text: "text-white",
  },
  "ai-summarizer": {
    bg: "bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(168,85,247,0.45)]",
    text: "text-white",
  },
  "translate-pdf": {
    bg: "bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(6,182,212,0.45)]",
    text: "text-white",
  },
  "ocr-pdf": {
    bg: "bg-gradient-to-br from-amber-400 via-orange-500 to-red-500",
    shadow: "shadow-[0_8px_20px_-4px_rgba(249,115,22,0.45)]",
    text: "text-white",
  },
  "scan-to-pdf": {
    bg: "bg-gradient-to-br from-rose-400 via-pink-500 to-purple-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(244,63,94,0.45)]",
    text: "text-white",
  },

  // Organize
  "merge-pdf": {
    bg: "bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-500",
    shadow: "shadow-[0_8px_20px_-4px_rgba(99,102,241,0.45)]",
    text: "text-white",
  },
  "split-pdf": {
    bg: "bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(59,130,246,0.45)]",
    text: "text-white",
  },
  "rotate-pdf": {
    bg: "bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(14,165,233,0.45)]",
    text: "text-white",
  },
  "organize-pdf": {
    bg: "bg-gradient-to-br from-teal-400 via-emerald-500 to-green-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(20,184,166,0.45)]",
    text: "text-white",
  },
  "crop-pdf": {
    bg: "bg-gradient-to-br from-orange-400 via-amber-500 to-yellow-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(249,115,22,0.45)]",
    text: "text-white",
  },
  "page-numbers": {
    bg: "bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(16,185,129,0.45)]",
    text: "text-white",
  },

  // Convert to PDF
  "jpg-to-pdf": {
    bg: "bg-gradient-to-br from-pink-500 via-rose-500 to-red-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(236,72,153,0.45)]",
    text: "text-white",
  },
  "word-to-pdf": {
    bg: "bg-gradient-to-br from-blue-600 via-indigo-600 to-blue-800",
    shadow: "shadow-[0_8px_20px_-4px_rgba(37,99,235,0.45)]",
    text: "text-white",
  },
  "excel-to-pdf": {
    bg: "bg-gradient-to-br from-emerald-500 via-green-600 to-teal-700",
    shadow: "shadow-[0_8px_20px_-4px_rgba(22,163,74,0.45)]",
    text: "text-white",
  },
  "powerpoint-to-pdf": {
    bg: "bg-gradient-to-br from-orange-500 via-red-500 to-amber-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(234,88,12,0.45)]",
    text: "text-white",
  },
  "html-to-pdf": {
    bg: "bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700",
    shadow: "shadow-[0_8px_20px_-4px_rgba(124,58,237,0.45)]",
    text: "text-white",
  },
  "markdown-to-pdf": {
    bg: "bg-gradient-to-br from-slate-500 via-indigo-600 to-violet-700",
    shadow: "shadow-[0_8px_20px_-4px_rgba(79,70,229,0.45)]",
    text: "text-white",
  },

  // Convert from PDF
  "pdf-to-jpg": {
    bg: "bg-gradient-to-br from-amber-400 via-orange-500 to-red-500",
    shadow: "shadow-[0_8px_20px_-4px_rgba(245,158,11,0.45)]",
    text: "text-white",
  },
  "pdf-to-word": {
    bg: "bg-gradient-to-br from-blue-500 via-sky-500 to-indigo-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(59,130,246,0.45)]",
    text: "text-white",
  },
  "pdf-to-excel": {
    bg: "bg-gradient-to-br from-teal-500 via-emerald-600 to-green-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(20,184,166,0.45)]",
    text: "text-white",
  },
  "pdf-to-powerpoint": {
    bg: "bg-gradient-to-br from-red-500 via-rose-600 to-pink-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(239,68,68,0.45)]",
    text: "text-white",
  },
  "pdf-to-markdown": {
    bg: "bg-gradient-to-br from-slate-600 via-zinc-700 to-gray-800",
    shadow: "shadow-[0_8px_20px_-4px_rgba(71,85,105,0.45)]",
    text: "text-white",
  },
  "pdf-to-pdfa": {
    bg: "bg-gradient-to-br from-cyan-500 via-teal-600 to-blue-700",
    shadow: "shadow-[0_8px_20px_-4px_rgba(6,182,212,0.45)]",
    text: "text-white",
  },

  // Edit & Security
  "sign-pdf": {
    bg: "bg-gradient-to-br from-rose-500 via-pink-600 to-purple-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(244,63,94,0.45)]",
    text: "text-white",
  },
  "protect-pdf": {
    bg: "bg-gradient-to-br from-red-600 via-rose-700 to-pink-700",
    shadow: "shadow-[0_8px_20px_-4px_rgba(220,38,38,0.45)]",
    text: "text-white",
  },
  "unlock-pdf": {
    bg: "bg-gradient-to-br from-emerald-500 via-green-600 to-teal-600",
    shadow: "shadow-[0_8px_20px_-4px_rgba(16,185,129,0.45)]",
    text: "text-white",
  },
  "compress-pdf": {
    bg: "bg-gradient-to-br from-purple-500 via-violet-600 to-indigo-700",
    shadow: "shadow-[0_8px_20px_-4px_rgba(147,51,234,0.45)]",
    text: "text-white",
  },
};

const DEFAULT_3D_STYLE = {
  bg: "bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600",
  shadow: "shadow-[0_8px_20px_-4px_rgba(99,102,241,0.45)]",
  text: "text-white",
};

export default function ToolsLanding() {
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [stickySearchOpen, setStickySearchOpen] = useState(false);
  const [heroSearchHidden, setHeroSearchHidden] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const stickySearchRef = useRef<HTMLInputElement>(null);
  const heroSearchContainerRef = useRef<HTMLDivElement>(null);
  const stickyNavRef = useRef<HTMLElement>(null);
  const gridTopRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of CORE_TOOLS) {
      counts[t.category] = (counts[t.category] || 0) + 1;
    }
    return counts;
  }, []);

  const syncRailArrows = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const cat = new URLSearchParams(window.location.search).get("category") as ToolCategory | null;
    if (cat && TOOL_CATEGORIES.some((c) => c.key === cat)) {
      setFilter(cat);
    }
    const onPopState = () => {
      const nextCat = new URLSearchParams(window.location.search).get("category") as ToolCategory | null;
      if (nextCat && TOOL_CATEGORIES.some((c) => c.key === nextCat)) {
        setFilter(nextCat);
      } else {
        setFilter("all");
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (heroSearchHidden) {
          setStickySearchOpen(true);
          requestAnimationFrame(() => stickySearchRef.current?.focus());
        } else {
          searchRef.current?.focus();
        }
      } else if (e.key === "Escape") {
        setCategorySheetOpen(false);
        setStickySearchOpen(false);
      }
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [heroSearchHidden]);

  // Show compact Search button inside sticky bar once hero search scrolls out of view.
  useEffect(() => {
    const el = heroSearchContainerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const hidden = !entry.isIntersecting;
        setHeroSearchHidden(hidden);
        if (!hidden) setStickySearchOpen(false);
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    syncRailArrows();
    window.addEventListener("resize", syncRailArrows, { passive: true });
    return () => window.removeEventListener("resize", syncRailArrows);
  }, [syncRailArrows]);

  // Keep active category chip smoothly centered inside the horizontal strip.
  useEffect(() => {
    const activeChip = chipRefs.current[filter];
    if (activeChip && typeof activeChip.scrollIntoView === "function") {
      activeChip.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [filter]);

  const handleSelectCategory = useCallback((next: CategoryFilter, fromSheet = false) => {
    setFilter(next);
    if (query) setQuery("");
    if (fromSheet) setCategorySheetOpen(false);

    if (typeof window !== "undefined") {
      const url = next === "all" ? "/tools" : `/tools?category=${encodeURIComponent(next)}`;
      window.history.replaceState(null, "", url);

      // If user already scrolled deep into the grid, bring top of filtered tools cleanly below sticky bar.
      const gridEl = gridTopRef.current;
      const navHeight = stickyNavRef.current?.offsetHeight || 64;
      if (gridEl) {
        const rect = gridEl.getBoundingClientRect();
        if (rect.top < navHeight) {
          const targetY = Math.max(0, window.scrollY + rect.top - navHeight - 16);
          window.scrollTo({ top: targetY, behavior: "smooth" });
        }
      }
    }
  }, [query]);

  const scrollRail = useCallback((direction: "left" | "right") => {
    const el = railRef.current;
    if (!el) return;
    const delta = Math.max(220, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: direction === "left" ? -delta : delta, behavior: "smooth" });
  }, []);

  const activeCategoryLabel = filter === "all" ? "All Tools" : categoryLabel(filter);

  const visibleTools = useMemo(() => {
    const q = query.trim().toLowerCase();

    return PDF_TOOLS.filter((t) => {
      // Hide preset shortcuts in the default grid unless user actively searches
      if (!q && t.isPreset) return false;
      if (!q && filter !== "all" && t.category !== filter) return false;

      if (q) {
        const titleMatch = t.title.toLowerCase().includes(q);
        const descMatch = t.description.toLowerCase().includes(q);
        const slugMatch = t.slug.toLowerCase().replace(/-/g, " ").includes(q);
        const tagMatch = t.tag ? t.tag.toLowerCase().includes(q) : false;
        const catMatch = categoryLabel(t.category).toLowerCase().includes(q);
        const toolAliases = t.aliases || [];
        const aliasMatch = toolAliases.some((alias) => alias.toLowerCase().includes(q) || q.includes(alias.toLowerCase()));

        if (!titleMatch && !descMatch && !slugMatch && !tagMatch && !catMatch && !aliasMatch) {
          return false;
        }
      }
      return true;
    });
  }, [filter, query]);

  return (
    <div className="min-h-screen bg-background flex flex-col text-on-surface font-body">

      {/* COMPACT HERO */}
      <section className="w-full border-b border-hairline bg-surface">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-5 md:py-8">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 md:gap-4 mb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <span className="status-pill text-[12px]">
                  <span className="status-dot status-dot-success" />
                  {READY_COUNT} tools ready
                </span>
                <span className="text-[12px] text-on-surface-variant hidden sm:inline">·</span>
                <span className="text-[12px] text-on-surface-variant hidden sm:inline">All outputs share directly via P2P &amp; Print Shop</span>
              </div>
              <h1 className="text-[24px] md:text-[32px] font-semibold text-on-surface leading-tight tracking-tight">
                File, PDF &amp; Studio Tools
              </h1>
              <p className="text-[13px] md:text-[14px] text-on-surface-variant mt-1 max-w-[640px] line-clamp-2 sm:line-clamp-none">
                PDFs, images, ZIP archives, encryption, capture, QR codes, invoices &amp; dev utilities — fast, private, browser-native.
              </p>
            </div>
            <div className="hidden sm:flex flex-wrap items-center gap-2 shrink-0">
              <span className="chip-outline"><ShieldCheck className="w-3 h-3 mr-1" strokeWidth={2} /> In-browser</span>
              <span className="chip-outline"><Zap className="w-3 h-3 mr-1" strokeWidth={2} /> No sign-up</span>
              <span className="chip-yellow">Free</span>
            </div>
          </div>

          {/* Search Input Bar */}
          <div ref={heroSearchContainerRef} className="max-w-2xl">
            <div className="flex items-center bg-surface border-2 border-ink rounded-2xl overflow-hidden shadow-sm focus-within:shadow-md focus-within:border-black transition-all">
              <div className="pl-3.5 sm:pl-4 pr-2 py-2.5 sm:py-3 flex items-center">
                <Search className="w-4 h-4 sm:w-5 sm:h-5 text-on-surface-variant" strokeWidth={2.2} />
              </div>
              <input
                ref={searchRef}
                id="tools-search"
                name="search"
                suppressHydrationWarning
                type="text"
                aria-label="Search tools"
                maxLength={100}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${CORE_TOOLS.length}+ tools — merge, compress, zip, qr… (Ctrl+K)`}
                className="flex-1 bg-transparent border-none py-2.5 sm:py-3 pr-3 sm:pr-4 text-sm sm:text-base font-medium text-ink placeholder:text-outline focus:outline-none focus:ring-0 w-full min-w-0"
              />
              {query && (
                <button
                  suppressHydrationWarning
                  onClick={() => setQuery("")}
                  className="text-xs font-bold text-on-surface-variant hover:text-on-surface px-3 sm:px-4 py-2.5 flex items-center gap-1 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SINGLE-ROW STICKY NAVIGATION RAIL (Never wraps or eats vertical mobile space) */}
      <section ref={stickyNavRef} className="w-full bg-background border-b border-hairline sticky top-0 z-40">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 md:px-8 lg:px-12 py-2.5">
          <div className="flex items-center gap-2">
            {/* Instant All-Categories Drawer Trigger */}
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => setCategorySheetOpen((prev) => !prev)}
              aria-expanded={categorySheetOpen}
              aria-label="Browse all tool categories"
              className={`shrink-0 inline-flex items-center gap-1.5 text-[12.5px] font-bold rounded-full px-3 py-1.5 border transition-all ${
                categorySheetOpen
                  ? "bg-black text-white border-black shadow-sm"
                  : "bg-surface text-on-surface border-hairline hover:border-black"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span className="hidden sm:inline">Categories</span>
              <span className="sm:hidden max-w-[100px] truncate">{activeCategoryLabel}</span>
            </button>

            <div className="w-px h-5 bg-hairline shrink-0" aria-hidden="true" />

            {/* Desktop left chevron */}
            {canScrollLeft && (
              <button
                type="button"
                onClick={() => scrollRail("left")}
                aria-label="Scroll categories left"
                className="hidden md:flex shrink-0 w-7 h-7 items-center justify-center rounded-full bg-surface border border-hairline text-on-surface hover:border-black transition-colors shadow-xs"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            {/* Horizontally scrollable 1-line pill strip */}
            <div className="relative flex-1 min-w-0">
              <div
                ref={railRef}
                onScroll={syncRailArrows}
                role="tablist"
                aria-label="Tool categories"
                className="flex flex-nowrap items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide py-0.5 scroll-smooth"
              >
                <FilterChip
                  buttonRef={(el) => { chipRefs.current.all = el; }}
                  active={!query && filter === "all"}
                  onClick={() => handleSelectCategory("all")}
                  label="All Tools"
                  count={CORE_TOOLS.length}
                />
                {TOOL_CATEGORIES.map((c) => {
                  const count = categoryCounts[c.key] || 0;
                  if (count === 0) return null;
                  return (
                    <FilterChip
                      key={c.key}
                      buttonRef={(el) => { chipRefs.current[c.key] = el; }}
                      active={!query && filter === c.key}
                      onClick={() => handleSelectCategory(c.key)}
                      label={c.label}
                      count={count}
                    />
                  );
                })}
              </div>
            </div>

            {/* Desktop right chevron */}
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollRail("right")}
                aria-label="Scroll categories right"
                className="hidden md:flex shrink-0 w-7 h-7 items-center justify-center rounded-full bg-surface border border-hairline text-on-surface hover:border-black transition-colors shadow-xs"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {/* Sticky quick-search button when scrolled past hero search */}
            {heroSearchHidden && (
              <button
                type="button"
                onClick={() => {
                  setStickySearchOpen((prev) => !prev);
                  if (!stickySearchOpen) {
                    requestAnimationFrame(() => stickySearchRef.current?.focus());
                  }
                }}
                aria-label="Search tools"
                aria-expanded={stickySearchOpen}
                className={`shrink-0 inline-flex items-center gap-1.5 text-[12px] font-bold rounded-full px-3 py-1.5 border transition-all ${
                  stickySearchOpen || query
                    ? "bg-black text-white border-black"
                    : "bg-surface text-on-surface border-hairline hover:border-black"
                }`}
              >
                <Search className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span className="hidden sm:inline">{query ? "Searching" : "Search"}</span>
              </button>
            )}
          </div>

          {/* Expandable compact sticky search row (only when scrolled & toggled) */}
          {heroSearchHidden && stickySearchOpen && (
            <div className="mt-2 flex items-center bg-surface border border-ink rounded-xl overflow-hidden shadow-sm">
              <div className="pl-3 pr-2 py-2 flex items-center">
                <Search className="w-4 h-4 text-on-surface-variant" />
              </div>
              <input
                ref={stickySearchRef}
                type="text"
                aria-label="Quick search tools"
                maxLength={100}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${CORE_TOOLS.length}+ tools…`}
                className="flex-1 bg-transparent border-none py-2 pr-2 text-sm font-medium text-ink placeholder:text-outline focus:outline-none focus:ring-0 min-w-0"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="px-3 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface shrink-0"
                >
                  Clear
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStickySearchOpen(false)}
                  aria-label="Close quick search"
                  className="px-3 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ALL CATEGORIES DRAWER / POPOVER */}
      {categorySheetOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-start sm:justify-center sm:pt-20 p-0 sm:p-4"
          onClick={() => setCategorySheetOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Choose tool category"
            className="w-full sm:max-w-2xl bg-white rounded-t-[28px] sm:rounded-[24px] border border-hairline shadow-2xl p-5 pb-24 sm:pb-6 max-h-[80dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-ink" />
                <h2 className="text-[16px] font-bold text-on-surface">Browse Categories</h2>
              </div>
              <button
                type="button"
                onClick={() => setCategorySheetOpen(false)}
                aria-label="Close categories"
                className="w-8 h-8 rounded-full bg-surface-muted flex items-center justify-center text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSelectCategory("all", true)}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-[13px] font-semibold transition-all ${
                  filter === "all" && !query
                    ? "bg-black text-white border-black shadow-xs"
                    : "bg-surface-muted/60 text-on-surface border-hairline hover:border-black"
                }`}
              >
                <span className="truncate">All Tools</span>
                <span className={`text-[11px] font-bold ${filter === "all" && !query ? "text-white/75" : "text-on-surface-variant"}`}>
                  {CORE_TOOLS.length}
                </span>
              </button>

              {TOOL_CATEGORIES.map((c) => {
                const count = categoryCounts[c.key] || 0;
                if (count === 0) return null;
                const active = filter === c.key && !query;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => handleSelectCategory(c.key, true)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-[13px] font-semibold transition-all ${
                      active
                        ? "bg-black text-white border-black shadow-xs"
                        : "bg-surface-muted/60 text-on-surface border-hairline hover:border-black"
                    }`}
                  >
                    <span className="truncate">{c.label}</span>
                    <span className={`text-[11px] font-bold shrink-0 ${active ? "text-white/75" : "text-on-surface-variant"}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TOOL GRID */}
      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12 pt-5 pb-12 md:py-10 flex-1">
        <div ref={gridTopRef} className="flex items-center justify-between gap-3 mb-4 text-[12.5px] text-on-surface-variant">
          <div>
            {query ? (
              <span>
                Showing <strong className="text-on-surface">{visibleTools.length}</strong> result{visibleTools.length === 1 ? "" : "s"} across all tools for &quot;{query.trim()}&quot;
              </span>
            ) : (
              <span>
                <strong className="text-on-surface">{activeCategoryLabel}</strong> · {visibleTools.length} tool{visibleTools.length === 1 ? "" : "s"}
              </span>
            )}
          </div>
          {(query || filter !== "all") && (
            <button
              type="button"
              onClick={() => { setQuery(""); handleSelectCategory("all"); }}
              className="font-semibold text-on-surface hover:underline shrink-0"
            >
              Reset filter
            </button>
          )}
        </div>

        {visibleTools.length === 0 ? (
          <div className="card-brutalist p-10 text-center max-w-lg mx-auto">
            <div className="w-12 h-12 bg-surface-muted rounded-2xl flex items-center justify-center mx-auto mb-4 border-2 border-ink">
              <Search className="w-6 h-6 text-on-surface-variant" strokeWidth={2} />
            </div>
            <h3 className="text-[18px] font-bold text-on-surface mb-1">No matching tools found</h3>
            <p className="text-[13px] text-on-surface-variant mb-4">
              We couldn&apos;t find any tool matching &quot;{query}&quot;. Try another term like &quot;bg remover&quot;, &quot;merge&quot;, or &quot;sign&quot;.
            </p>
            <button
              onClick={() => { setQuery(""); handleSelectCategory("all"); }}
              className="px-4 py-2 bg-ink text-white rounded-xl text-xs font-bold shadow hover:opacity-90"
            >
              Clear Search & Show All Tools
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {visibleTools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        )}

        {/* Bottom callout */}
        <div className="mt-14 card-mint p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white rounded-xl border-2 border-ink flex items-center justify-center shrink-0 shadow-sm">
              <Sparkles className="w-6 h-6 text-on-surface" strokeWidth={1.75} />
            </div>
            <div>
              <h3 className="text-[18px] md:text-[20px] font-semibold text-on-surface leading-tight">
                Need direct transfer instead?
              </h3>
              <p className="text-[13px] text-on-surface-variant mt-1">
                Skip the tools — use P2P or a permanent portal to send files device-to-device.
              </p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <Link href="/p2p" className="btn-brutalist">
              Try P2P
            </Link>
            <Link href="/g2p" className="btn-brutalist-ghost">
              Open portal
            </Link>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-hairline bg-surface py-6">
        <div className="max-w-[1440px] mx-auto px-5 md:px-8 lg:px-12 flex flex-col md:flex-row justify-between items-center gap-3 text-[12px] text-on-surface-variant">
          <span className="font-semibold text-on-surface">Share2Me</span>
          <span>© 2026 Share2Me — All rights reserved</span>
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="hover:text-on-surface transition-colors">Privacy</Link>
            <Link href="/terms" className="hover:text-on-surface transition-colors">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FilterChip({
  active, onClick, label, count, buttonRef,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count?: number;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="tab"
      aria-selected={active}
      suppressHydrationWarning
      onClick={onClick}
      className={`shrink-0 inline-flex items-center text-[12.5px] font-bold rounded-full px-3.5 py-1.5 transition-all whitespace-nowrap ${
        active
          ? "bg-black text-white shadow-sm"
          : "bg-surface border border-hairline text-on-surface hover:border-black hover:bg-surface-container"
      }`}
    >
      <span>{label}</span>
      {typeof count === "number" && (
        <span className={`ml-1.5 font-semibold ${active ? "text-white/75" : "text-ink/60"}`}>
          {count}
        </span>
      )}
    </button>
  );
}

function ToolCard({ tool }: { tool: PdfTool }) {
  const router = useRouter();
  const isReady = tool.phase === "ready";
  const Icon = tool.icon;
  const style3D = TOOL_3D_STYLES[tool.slug] || CATEGORY_3D_STYLES[tool.category] || DEFAULT_3D_STYLE;

  const inner = (
    <div
      className={`h-full card-brutalist p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4 group relative overflow-hidden transition-all duration-200 ${
        isReady ? "hover:border-black hover:shadow-xl hover:-translate-y-1" : "opacity-80"
      }`}
    >
      {/* Glossy background accent on hover */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-black/5 to-transparent rounded-bl-full pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />

      <div className="flex items-start justify-between gap-3">
        {/* 3D Icon Tile Container */}
        <div
          className={`relative w-12 h-12 rounded-2xl ${style3D.bg} ${style3D.shadow} ${style3D.text} border border-white/40 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-translate-y-1 group-hover:rotate-3 transition-all duration-300 shadow-md`}
        >
          {/* Inner specular gloss highlight */}
          <div className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-white/30 via-transparent to-transparent pointer-events-none" />
          <Icon className="w-6 h-6 drop-shadow-sm relative z-10" strokeWidth={2.2} />
        </div>

        <div className="flex items-center gap-1.5">
          {tool.tag && (
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-container border border-ink/15 text-on-surface-variant">
              {tool.tag}
            </span>
          )}
          {isReady ? (
            <span className="status-pill text-[11px] font-semibold">
              <span className="status-dot status-dot-success" />
              Ready
            </span>
          ) : (
            <span className="status-pill text-[11px] font-semibold">
              <span className="status-dot status-dot-warning" />
              Soon
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <h3 className="text-[16px] font-bold text-on-surface leading-tight group-hover:text-black transition-colors flex items-center gap-1.5">
          {tool.title}
          {tool.category === "ai" && <Sparkles className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />}
        </h3>
        <p className="text-on-surface-variant text-[13px] mt-1.5 leading-relaxed line-clamp-2">
          {tool.description}
        </p>
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-hairline text-[12px] font-bold">
        <span className="text-on-surface-variant font-medium">
          {categoryLabel(tool.category)}
        </span>
        <span className={`inline-flex items-center gap-1 ${isReady ? "text-ink group-hover:translate-x-1 transition-transform" : "text-on-surface-variant opacity-60"}`}>
          {isReady ? (
            <>
              Open <ArrowRight className="w-3.5 h-3.5" />
            </>
          ) : (
            "Coming soon"
          )}
        </span>
      </div>
    </div>
  );

  if (!isReady) {
    return <div className="cursor-not-allowed h-full">{inner}</div>;
  }
  return (
    <Link 
      href={`/tools/${tool.slug}`} 
      onMouseEnter={() => router.prefetch(`/tools/${tool.slug}`)}
      className="block h-full"
    >
      {inner}
    </Link>
  );
}
