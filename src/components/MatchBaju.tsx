"use client";

import { useRef, useState } from "react";

interface ExtractedColors {
  dominant: string;
  accent: string;
}

interface BajuNote {
  outfitColorName: string;
  pairingAdvice: string;
  recommendedContrastHex: string;
}

interface SwatchCandidate {
  hex: string;
  label: string;
}

/**
 * Quantizes a downsampled photo to find the outfit's dominant + accent colors.
 * Pure white/near-black/transparent background pixels are excluded.
 */
function extractOutfitColors(img: HTMLImageElement): ExtractedColors | null {
  const SIZE = 120;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);

  // coarse RGB buckets of 32 to group similar pixels
  const buckets = new Map<
    string,
    { r: number; g: number; b: number; count: number }
  >();
  let counted = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    // ignore transparent, pure white / near-white, and pure black / near-black
    if (a < 128) continue;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum > 242) continue;
    if (lum < 14) continue;
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, count: 0 };
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.count += 1;
    buckets.set(key, bucket);
    counted += 1;
  }
  if (counted < 40) return null; // mostly blank/white photo

  const sorted = [...buckets.values()]
    .map((v) => ({
      r: Math.round(v.r / v.count),
      g: Math.round(v.g / v.count),
      b: Math.round(v.b / v.count),
      count: v.count,
    }))
    .sort((a, b) => b.count - a.count);

  if (sorted.length === 0) return null;

  const toHex = (r: number, g: number, b: number) =>
    "#" +
    [r, g, b]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();

  const dominant = sorted[0];
  // accent = the most frequent bucket that is clearly distinct from dominant
  const dist = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) =>
    Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
  const accent =
    sorted.slice(1).find((c) => dist(c, dominant) > 64) ?? sorted[Math.min(1, sorted.length - 1)];

  return {
    dominant: toHex(dominant.r, dominant.g, dominant.b),
    accent: toHex(accent.r, accent.g, accent.b),
  };
}

function hexToHslValues(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h: h * 360, s, l };
}

export default function MatchBaju({
  onSelectColor,
}: {
  /** Fires when the user picks Dominant / Accent / contrast as the sort reference. */
  onSelectColor: (hex: string) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [colors, setColors] = useState<ExtractedColors | null>(null);
  const [note, setNote] = useState<BajuNote | null>(null);
  const [noteLoading, setNoteLoading] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [activeHex, setActiveHex] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setNote(null);
    setNoteError(null);
    setColors(null);
    setPreview(URL.createObjectURL(file));

    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const extracted = extractOutfitColors(img);
        setColors(extracted);
        resolve();
      };
      img.onerror = () => {
        setColors(null);
        resolve();
      };
      img.src = URL.createObjectURL(file);
    });
  }

  async function fetchNote(dominant: string, accent: string) {
    setNoteLoading(true);
    setNoteError(null);
    setNote(null);
    try {
      const res = await fetch("/api/match-baju", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dominantHex: dominant, accentHex: accent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Something went wrong.");
      setNote(data as BajuNote);
    } catch (e) {
      setNoteError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setNoteLoading(false);
    }
  }

  function pick(hex: string, label: string) {
    setActiveHex(hex);
    onSelectColor(hex);
    if (!note && colors && !noteLoading && !noteError) {
      fetchNote(colors.dominant, colors.accent);
    }
    void label;
  }

  const swatches: SwatchCandidate[] = [];
  if (colors) {
    swatches.push({ hex: colors.dominant, label: "Dominant" });
    if (colors.accent !== colors.dominant)
      swatches.push({ hex: colors.accent, label: "Accent" });
    if (note) swatches.push({ hex: note.recommendedContrastHex, label: "ILMU Contrast" });
  }

  return (
    <div className="mt-5 rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 p-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">
            Match My Baju
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Upload or snap a photo of your baju — we&apos;ll extract its colors
            and sort hijabs that match.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />
        <button
          onClick={() => inputRef.current?.click()}
          className="shrink-0 rounded-full bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
        >
          📷 Upload / Camera
        </button>
      </div>

      {preview && (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {/* preview thumbnail */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt="Uploaded baju"
            className="h-20 w-20 rounded-xl object-cover ring-1 ring-stone-300"
          />

          {colors ? (
            <div className="flex flex-wrap items-center gap-3">
              {swatches.map((s) => (
                <button
                  key={s.hex + s.label}
                  onClick={() => pick(s.hex, s.label)}
                  aria-pressed={activeHex === s.hex}
                  title={`${s.label} — sort by ${s.hex}`}
                  className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-medium ring-1 transition ${
                    activeHex === s.hex
                      ? "bg-stone-900 text-white ring-stone-900"
                      : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"
                  }`}
                >
                  <span
                    className="h-7 w-7 rounded-full ring-1 ring-black/10"
                    style={{ backgroundColor: s.hex }}
                  />
                  {s.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-stone-400">
              Couldn&apos;t read colors from this photo — try one with more of
              the baju visible.
            </p>
          )}
        </div>
      )}

      {noteLoading && (
        <div className="mt-3 flex items-center gap-2 text-xs text-stone-500">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-rose-700 border-t-transparent" />
          ILMU is styling your baju…
        </div>
      )}

      {noteError && (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
          {noteError}
        </p>
      )}

      {note && !noteLoading && (
        <div className="mt-3 rounded-xl bg-white p-3.5 ring-1 ring-stone-200">
          <p className="text-xs font-bold text-stone-800">
            {note.outfitColorName}
            <span className="ml-2 font-normal text-stone-400">baju</span>
          </p>
          <p className="mt-1 text-xs leading-relaxed text-stone-600">
            {note.pairingAdvice}
          </p>
        </div>
      )}
    </div>
  );
}
