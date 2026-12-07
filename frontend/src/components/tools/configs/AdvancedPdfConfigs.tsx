"use client";

import { useEffect } from "react";
import type { ConfigProps } from "./RotateConfig";
import { GlassSelect } from "@/components/ui/GlassSelect";

export function NUpConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) {
      onChange({ pagesPerSheet: 4, pageSize: "A4", drawBorder: true });
    }
  }, [config, onChange]);

  const pagesPerSheet = String(config.pagesPerSheet ?? 4);
  const pageSize = (config.pageSize as string) || "A4";
  const drawBorder = config.drawBorder !== false;

  return (
    <div className="flex flex-col gap-4 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      <div>
        <label className="text-[13px] font-semibold text-on-surface block mb-1.5">Pages per Sheet</label>
        <GlassSelect
          value={pagesPerSheet}
          onChange={(val) => onChange({ ...config, pagesPerSheet: Number(val) })}
          options={[
            { label: "2 pages / sheet (Side-by-side)", value: "2" },
            { label: "4 pages / sheet (2×2 Grid)", value: "4" },
            { label: "6 pages / sheet (3×2 Grid)", value: "6" },
            { label: "9 pages / sheet (3×3 Grid)", value: "9" },
            { label: "16 pages / sheet (4×4 Grid)", value: "16" },
          ]}
        />
      </div>
      <div>
        <label className="text-[13px] font-semibold text-on-surface block mb-1.5">Output Sheet Size</label>
        <GlassSelect
          value={pageSize}
          onChange={(val) => onChange({ ...config, pageSize: val })}
          options={[
            { label: "A4 (Standard India / EU)", value: "A4" },
            { label: "Letter (US Standard)", value: "Letter" },
          ]}
        />
      </div>
      <label className="flex items-center gap-2.5 text-[13px] font-medium text-on-surface cursor-pointer">
        <input
          type="checkbox"
          checked={drawBorder}
          onChange={(e) => onChange({ ...config, drawBorder: e.target.checked })}
          className="rounded border-hairline w-4 h-4 accent-[#111]"
        />
        Draw subtle grid borders around cells
      </label>
    </div>
  );
}

export function BookletConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) onChange({ pageSize: "A4" });
  }, [config, onChange]);

  return (
    <div className="flex flex-col gap-4 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      <div>
        <label className="text-[13px] font-semibold text-on-surface block mb-1.5">Booklet Sheet Size</label>
        <GlassSelect
          value={(config.pageSize as string) || "A4"}
          onChange={(val) => onChange({ ...config, pageSize: val })}
          options={[
            { label: "A4 Landscape (folds to A5 booklet)", value: "A4" },
            { label: "Letter Landscape (folds to Half-Letter)", value: "Letter" },
          ]}
        />
      </div>
      <p className="text-xs text-on-surface-variant leading-relaxed">
        Print double-sided (flip on short edge), stack pages flat, fold in half, and staple down the spine.
      </p>
    </div>
  );
}

export function ResizePdfConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) onChange({ targetSize: "A4", keepOrientation: true });
  }, [config, onChange]);

  return (
    <div className="flex flex-col gap-4 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      <div>
        <label className="text-[13px] font-semibold text-on-surface block mb-1.5">Target Paper Size</label>
        <GlassSelect
          value={(config.targetSize as string) || "A4"}
          onChange={(val) => onChange({ ...config, targetSize: val })}
          options={[
            { label: "A4 (210 × 297 mm)", value: "A4" },
            { label: "Letter (8.5 × 11 in)", value: "Letter" },
            { label: "A3 (297 × 420 mm)", value: "A3" },
            { label: "A5 (148 × 210 mm)", value: "A5" },
            { label: "Legal (8.5 × 14 in)", value: "Legal" },
            { label: "B5 (176 × 250 mm)", value: "B5" },
          ]}
        />
      </div>
      <label className="flex items-center gap-2.5 text-[13px] font-medium text-on-surface cursor-pointer">
        <input
          type="checkbox"
          checked={config.keepOrientation !== false}
          onChange={(e) => onChange({ ...config, keepOrientation: e.target.checked })}
          className="w-4 h-4 accent-[#111]"
        />
        Auto-match landscape vs portrait orientation
      </label>
    </div>
  );
}

export function MarginsConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) {
      onChange({ topMm: "15", rightMm: "15", bottomMm: "15", leftMm: "25" });
    }
  }, [config, onChange]);

  const field = (key: string, label: string, fallback: string) => (
    <div>
      <label className="text-[12px] font-semibold text-on-surface block mb-1">{label} (mm)</label>
      <input
        type="number"
        min="0"
        max="100"
        value={(config[key] as string) ?? fallback}
        onChange={(e) => onChange({ ...config, [key]: e.target.value })}
        className="w-full h-10 px-3 bg-surface-container border border-hairline rounded-lg text-[14px] text-on-surface outline-none focus:border-ink"
      />
    </div>
  );

  return (
    <div className="grid grid-cols-2 gap-3 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      {field("topMm", "Top", "15")}
      {field("bottomMm", "Bottom", "15")}
      {field("leftMm", "Left (Binding)", "25")}
      {field("rightMm", "Right", "15")}
    </div>
  );
}

export function InterleaveConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) onChange({ reverseBack: true });
  }, [config, onChange]);

  return (
    <div className="flex flex-col gap-3 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      <p className="text-xs text-on-surface-variant leading-relaxed">
        Upload <strong>Front Pages PDF</strong> first, then <strong>Back Pages PDF</strong> second.
      </p>
      <label className="flex items-center gap-2.5 text-[13px] font-medium text-on-surface cursor-pointer">
        <input
          type="checkbox"
          checked={config.reverseBack !== false}
          onChange={(e) => onChange({ ...config, reverseBack: e.target.checked })}
          className="w-4 h-4 accent-[#111]"
        />
        Reverse Back Scan order (duplex sheet-feeder stack)
      </label>
    </div>
  );
}

export function OddEvenConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) onChange({ mode: "odd" });
  }, [config, onChange]);

  return (
    <div className="flex flex-col gap-3 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      <label className="text-[13px] font-semibold text-on-surface block">Extraction Mode</label>
      <GlassSelect
        value={(config.mode as string) || "odd"}
        onChange={(val) => onChange({ ...config, mode: val })}
        options={[
          { label: "Odd Pages Only (1, 3, 5…)", value: "odd" },
          { label: "Even Pages Only (2, 4, 6…)", value: "even" },
          { label: "Reverse All Pages (Last → First)", value: "reverse" },
        ]}
      />
    </div>
  );
}

export function HeaderFooterConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) {
      onChange({
        headerLeft: "",
        headerCenter: "",
        headerRight: "{date}",
        footerLeft: "Share2Me Document",
        footerCenter: "",
        footerRight: "Page {page} of {total}",
        fontSize: "10",
      });
    }
  }, [config, onChange]);

  const input = (key: string, label: string, placeholder: string) => (
    <div>
      <label className="text-[11px] font-semibold text-on-surface-variant block mb-1">{label}</label>
      <input
        type="text"
        value={(config[key] as string) ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange({ ...config, [key]: e.target.value })}
        className="w-full h-9 px-2.5 bg-surface-container border border-hairline rounded-lg text-xs text-on-surface outline-none focus:border-ink"
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-3 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      <p className="text-[11px] text-on-surface-variant">Tokens: <code>{"{page}"}</code>, <code>{"{total}"}</code>, <code>{"{date}"}</code></p>
      <div className="grid grid-cols-1 gap-2">
        {input("headerLeft", "Header Left", "e.g. Confidential")}
        {input("headerCenter", "Header Center", "e.g. Project Proposal")}
        {input("headerRight", "Header Right", "{date}")}
        {input("footerLeft", "Footer Left", "Company Name")}
        {input("footerRight", "Footer Right", "Page {page} of {total}")}
      </div>
    </div>
  );
}

export function BatesConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) {
      onChange({ prefix: "CASE-", startNumber: "1", digits: "6", position: "bottom-right", fontSize: "11" });
    }
  }, [config, onChange]);

  return (
    <div className="flex flex-col gap-3 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      <div>
        <label className="text-[12px] font-semibold block mb-1">Prefix</label>
        <input
          type="text"
          value={(config.prefix as string) ?? "CASE-"}
          onChange={(e) => onChange({ ...config, prefix: e.target.value })}
          className="w-full h-10 px-3 bg-surface-container border border-hairline rounded-lg text-sm outline-none focus:border-ink"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-[12px] font-semibold block mb-1">Start #</label>
          <input
            type="number"
            min="0"
            value={(config.startNumber as string) ?? "1"}
            onChange={(e) => onChange({ ...config, startNumber: e.target.value })}
            className="w-full h-10 px-3 bg-surface-container border border-hairline rounded-lg text-sm outline-none focus:border-ink"
          />
        </div>
        <div>
          <label className="text-[12px] font-semibold block mb-1">Digits</label>
          <input
            type="number"
            min="1"
            max="10"
            value={(config.digits as string) ?? "6"}
            onChange={(e) => onChange({ ...config, digits: e.target.value })}
            className="w-full h-10 px-3 bg-surface-container border border-hairline rounded-lg text-sm outline-none focus:border-ink"
          />
        </div>
      </div>
      <div>
        <label className="text-[12px] font-semibold block mb-1">Stamp Position</label>
        <GlassSelect
          value={(config.position as string) || "bottom-right"}
          onChange={(val) => onChange({ ...config, position: val })}
          options={[
            { label: "Bottom Right", value: "bottom-right" },
            { label: "Bottom Left", value: "bottom-left" },
            { label: "Top Right", value: "top-right" },
            { label: "Top Left", value: "top-left" },
          ]}
        />
      </div>
    </div>
  );
}

export function TextToPdfConfig({ config, onChange }: ConfigProps) {
  useEffect(() => {
    if (Object.keys(config).length === 0) {
      onChange({ pageSize: "A4", fontFamily: "Helvetica", fontSize: "11" });
    }
  }, [config, onChange]);

  return (
    <div className="flex flex-col gap-3 bg-surface border border-hairline rounded-xl p-5 shadow-soft">
      <div>
        <label className="text-[12px] font-semibold block mb-1">Page Size</label>
        <GlassSelect
          value={(config.pageSize as string) || "A4"}
          onChange={(val) => onChange({ ...config, pageSize: val })}
          options={[
            { label: "A4 (Standard)", value: "A4" },
            { label: "Letter", value: "Letter" },
          ]}
        />
      </div>
      <div>
        <label className="text-[12px] font-semibold block mb-1">Font Family</label>
        <GlassSelect
          value={(config.fontFamily as string) || "Helvetica"}
          onChange={(val) => onChange({ ...config, fontFamily: val })}
          options={[
            { label: "Sans-serif (Helvetica)", value: "Helvetica" },
            { label: "Serif (Times Roman)", value: "TimesRoman" },
            { label: "Monospace (Courier)", value: "Courier" },
          ]}
        />
      </div>
      <div>
        <label className="text-[12px] font-semibold block mb-1">Font Size (pt)</label>
        <input
          type="number"
          min="8"
          max="20"
          value={(config.fontSize as string) || "11"}
          onChange={(e) => onChange({ ...config, fontSize: e.target.value })}
          className="w-full h-10 px-3 bg-surface-container border border-hairline rounded-lg text-sm outline-none focus:border-ink"
        />
      </div>
    </div>
  );
}
