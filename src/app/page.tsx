"use client";

import rawHijabs from "@/data/hijabs.json";
import type { Hijab } from "@/lib/types";

const baseHijabs = rawHijabs as Hijab[];
import { colorDistance } from "@/lib/color";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import CompareModal from "@/components/CompareModal";
import MatchBaju from "@/components/MatchBaju";
import SkinToneSelector from "@/components/SkinToneSelector";
import {
  colorTheoryScore,
  colorTheoryVerdict,
  type SkinProfile,
} from "@/lib/colorTheory";

const TYPES = ["Shawl", "Bawal", "Instant"] as const;
const FABRICS = ["Modal", "Cotton", "Chiffon", "Satin", "Jersey"] as const;
const PATTERNS = ["Plain", "Printed"] as const;

const PRICE_MIN = 0;
const PRICE_MAX = 150;

type PriceSort = "featured" | "low-high" | "high-low";

/** Heavy Chiffon products are reachable through the Chiffon chip. */
const FABRIC_ALIASES: Record<string, string> = {
  "heavy chiffon": "chiffon",
};

function matchesFabric(productFabric: string, selected: string[]): boolean {
  if (selected.length === 0) return true;
  const normalized =
    FABRIC_ALIASES[productFabric.toLowerCase()] ?? productFabric.toLowerCase();
  return selected.some((f) => f.toLowerCase() === normalized);
}

/** Palette drawn from the catalog itself, plus neutral pickers everyone looks for. */
const RAW_SWATCHES = Array.from(
  new Map(
    [
      ...baseHijabs.map((h) => h.hex_color),
      "#101010", // black
      "#F5F0E6", // off-white
      "#B85C5C", // maroon
      "#2E4B45", // emerald
      "#D9A648", // mustard
    ].map((hex) => [hex.toUpperCase(), hex])
  ).values()
);

/** Convert "#RRGGBB" to HSL (h in degrees 0-360, s & l in 0-1). */
function hexToHslValues(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean.split("").map((ch) => ch + ch).join("")
      : clean;
  const num = parseInt(full, 16);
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

/** Euclidean RGB distance between two hex colors. */
function rgbDist(a: string, b: string): number {
  const pa = parseInt(a.replace("#", ""), 16);
  const pb = parseInt(b.replace("#", ""), 16);
  const dr = ((pa >> 16) & 255) - ((pb >> 16) & 255);
  const dg = ((pa >> 8) & 255) - ((pb >> 8) & 255);
  const db = (pa & 255) - (pb & 255);
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export type ColorFamily =
  | "all"
  | "neutrals"
  | "nudes"
  | "pinks"
  | "reds"
  | "greens"
  | "blues";

const COLOR_FAMILIES: { key: ColorFamily; label: string }[] = [
  { key: "all", label: "All" },
  { key: "neutrals", label: "Neutrals & Black" },
  { key: "nudes", label: "Nudes & Earth" },
  { key: "pinks", label: "Pinks & Mauves" },
  { key: "reds", label: "Reds & Maroon" },
  { key: "greens", label: "Greens" },
  { key: "blues", label: "Blues & Purples" },
];

/** Classify a hex into a color family via HSL. */
function classifyFamily(hex: string): Exclude<ColorFamily, "all"> {
  const { h, s, l } = hexToHslValues(hex);
  if (s < 0.12 || l < 0.09 || l > 0.94) return "neutrals";
  // near-whites and near-blacks read as neutral even when HSL saturation is inflated
  if ((l > 0.9 || l < 0.12) && s < 0.5) return "neutrals";
  // warm earthy browns: orange-yellow hue, low saturation or low lightness
  if (h >= 20 && h < 70 && (s < 0.55 || l < 0.45)) return "nudes";
  if (h < 15 || h >= 345) return "reds";
  if (h < 45) return "nudes"; // orange/terracotta
  if (h < 70) return "nudes"; // yellow-gold
  if (h < 175) return "greens";
  if (h < 200) return "blues"; // teal/cyan
  if (h < 265) return "blues";
  if (h < 300) return "pinks"; // purple/violet-mauve
  if (h < 345) return "pinks"; // magenta/pink
  return "reds";
}

/** Dedupe near-identical shades (RGB distance ≤ 24) and sort by hue then lightness. */
const SWATCHES = (() => {
  const unique: string[] = [];
  for (const hex of RAW_SWATCHES) {
    if (!unique.some((u) => rgbDist(u, hex) <= 24)) unique.push(hex);
  }
  return unique.sort((a, b) => {
    const ha = hexToHslValues(a);
    const hb = hexToHslValues(b);
    // grays first (s ~ 0) sorted by lightness, then chromatics by hue, then lightness
    if (ha.s < 0.1 && hb.s < 0.1) return ha.l - hb.l;
    if (ha.s < 0.1) return -1;
    if (hb.s < 0.1) return 1;
    return ha.h - hb.h || ha.l - hb.l;
  });
})();

/** Human-friendly shade name for the active status label. */
function shadeName(hex: string): string {
  const { h, s, l } = hexToHslValues(hex);
  if (s < 0.12) {
    if (l < 0.12) return "Black";
    if (l > 0.9) return "White";
    if (l > 0.72) return "Ivory";
    if (l > 0.5) return "Light Grey";
    if (l > 0.28) return "Charcoal";
    return "Deep Charcoal";
  }
  const hueNames: [number, string][] = [
    [15, "Red"],
    [40, "Terracotta"],
    [65, "Gold"],
    [90, "Olive Sage"],
    [150, "Emerald"],
    [185, "Teal"],
    [225, "Blue"],
    [255, "Navy"],
    [285, "Purple"],
    [315, "Mauve"],
    [345, "Pink"],
    [360, "Red"],
  ];
  const base = hueNames.find(([max]) => h < max)?.[1] ?? "Red";
  const tones: [number, string][] = [
    [0.25, "Deep"],
    [0.45, "Dark"],
    [0.62, ""],
    [0.8, "Soft"],
    [1.01, "Pastel"],
  ];
  const tone = tones.find(([max]) => l < max)?.[1] ?? "";
  return tone ? `${tone} ${base}` : base;
}

/** Styled fabric-drape SVG tinted with the hijab's color, used if the photo fails to load. */
function drapeFallback(hex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex}"/>
      <stop offset="1" stop-color="${hex}" stop-opacity="0.55"/>
    </linearGradient>
  </defs>
  <rect width="800" height="600" fill="url(#g)"/>
  <path d="M-40 0 C 120 150 60 350 180 600" stroke="#ffffff" stroke-opacity="0.18" stroke-width="26" fill="none"/>
  <path d="M140 0 C 300 180 220 400 340 600" stroke="#ffffff" stroke-opacity="0.14" stroke-width="22" fill="none"/>
  <path d="M320 0 C 480 160 400 380 520 600" stroke="#000000" stroke-opacity="0.08" stroke-width="24" fill="none"/>
  <path d="M500 0 C 660 200 580 420 700 600" stroke="#ffffff" stroke-opacity="0.12" stroke-width="22" fill="none"/>
  <path d="M660 0 C 820 160 740 380 860 600" stroke="#000000" stroke-opacity="0.07" stroke-width="26" fill="none"/>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function Chip({
  label,
  active,
  onClick,
  size = "md",
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  size?: "md" | "sm";
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full font-medium transition-all duration-200 active:scale-95 ${
        size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
      } ${
        active
          ? "bg-rose-700 text-white shadow-md shadow-rose-700/25 ring-1 ring-rose-700"
          : "bg-white text-stone-600 ring-1 ring-stone-200 hover:-translate-y-0.5 hover:text-rose-700 hover:ring-rose-300 hover:shadow-sm"
      }`}
    >
      {label}
    </button>
  );
}

/** Dual-thumb price range slider built from two stacked native range inputs. */
function PriceRangeSlider({
  min,
  max,
  onChange,
}: {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}) {
  const pct = (v: number) => ((v - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100;
  return (
    <div className="w-full">
      <div className="relative h-6 w-full select-none">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-stone-200" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-rose-700"
          style={{ left: `${pct(min)}%`, right: `${100 - pct(max)}%` }}
        />
        <input
          type="range"
          min={PRICE_MIN}
          max={PRICE_MAX}
          step={1}
          value={min}
          aria-label="Minimum price"
          onChange={(e) => onChange(Math.min(Number(e.target.value), max - 1), max)}
          className="range-thumb pointer-events-none absolute inset-x-0 top-1/2 w-full -translate-y-1/2 appearance-none bg-transparent"
        />
        <input
          type="range"
          min={PRICE_MIN}
          max={PRICE_MAX}
          step={1}
          value={max}
          aria-label="Maximum price"
          onChange={(e) => onChange(min, Math.max(Number(e.target.value), min + 1))}
          className="range-thumb pointer-events-none absolute inset-x-0 top-1/2 w-full -translate-y-1/2 appearance-none bg-transparent"
        />
      </div>
      <p className="mt-2 text-sm font-semibold text-stone-800">
        RM{min} – RM{max}
      </p>
    </div>
  );
}

function ProductCard({
  hijab,
  matchPct,
  glowPct,
  compareState,
  onToggleCompare,
}: {
  hijab: Hijab;
  matchPct?: number;
  glowPct?: number;
  compareState: "none" | "slot-a" | "slot-b" | "favourite";
  onToggleCompare: (h: Hijab) => void;
}) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200 transition duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#EAE7E1]">
        <Image
          src={hijab.image_url}
          alt={`${hijab.brand} ${hijab.name}`}
          width={800}
          height={1000}
          onError={(e) => {
            const img = e.currentTarget;
            if (img.dataset.fallback) return;
            img.dataset.fallback = "1";
            img.src = drapeFallback(hijab.hex_color);
          }}
          className="h-full w-full object-cover object-top"
        />
        <span
          className="absolute bottom-3 right-3 z-10 h-8 w-8 rounded-full bg-white/70 ring-2 ring-white shadow-md backdrop-blur-sm"
          style={{ backgroundColor: hijab.hex_color }}
          title={hijab.hex_color}
        />
        {matchPct !== undefined && (
          <span className="absolute left-3 top-3 z-10 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
            {matchPct}% color match
          </span>
        )}
        {glowPct !== undefined && glowPct >= 72 && (
          <span className="absolute right-3 top-3 z-10 rounded-full bg-gradient-to-r from-amber-300 to-yellow-200 px-2.5 py-1 text-[11px] font-bold text-amber-900 shadow-md ring-1 ring-amber-400">
            ✨ Glow Match
          </span>
        )}
        <span className="absolute bottom-3 left-3 z-10 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-stone-700 shadow-sm backdrop-blur-sm">
          RM{hijab.price_myr.toFixed(2)}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">
            {hijab.brand}
          </p>
          <span
            className="h-5 w-5 rounded-full ring-1 ring-stone-300"
            style={{ backgroundColor: hijab.hex_color }}
            title={hijab.hex_color}
          />
        </div>

        <h3 className="text-sm font-semibold leading-snug text-stone-800">
          {hijab.name}
        </h3>

        <p className="text-xs text-stone-500">
          {hijab.fabric} · {hijab.cut} · {hijab.pattern}
        </p>

        <button
          onClick={() => onToggleCompare(hijab)}
          aria-pressed={compareState !== "none"}
          className={`w-full rounded-full px-4 py-2 text-center text-sm font-medium transition ${
            compareState === "favourite"
              ? "bg-amber-400 text-stone-900 ring-1 ring-amber-500 hover:bg-amber-500"
              : compareState !== "none"
                ? "bg-emerald-700 text-white ring-1 ring-emerald-700 hover:bg-emerald-800"
                : "text-stone-700 ring-1 ring-stone-300 hover:ring-stone-500"
          }`}
        >
          {compareState === "favourite"
            ? "★ Favourite"
            : compareState !== "none"
              ? "✓ Selected"
              : "+ Compare"}
        </button>

        <a
          href={hijab.redirect_url}
          target="_blank"
          rel="noopener noreferrer"
          className="block rounded-full ring-1 ring-stone-900 px-4 py-2 text-center text-sm font-medium text-stone-900 transition hover:bg-stone-900 hover:text-white"
        >
          Buy at {hijab.brand} ↗
        </a>
      </div>
    </div>
  );
}

export default function Home() {
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [selectedFabrics, setSelectedFabrics] = useState<string[]>([]);
  const [selectedPattern, setSelectedPattern] = useState<string | null>(null);
  const [priceSort, setPriceSort] = useState<PriceSort>("featured");
  const [priceRange, setPriceRange] = useState<[number, number]>([
    PRICE_MIN,
    PRICE_MAX,
  ]);
  const [colorFamily, setColorFamily] = useState<ColorFamily>("all");
  const [customColor, setCustomColor] = useState<string | null>(null);
  const [bajuColor, setBajuColor] = useState<string | null>(null);
  const [compareA, setCompareA] = useState<Hijab | null>(null);
  const [compareB, setCompareB] = useState<Hijab | null>(null);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  /** Locked favourite from the comparison modal's "★ Pick as Favourite". */
  const [favourite, setFavourite] = useState<Hijab | null>(null);
  const [skinProfile, setSkinProfile] = useState<SkinProfile | null>(null);
  const [skinSort, setSkinSort] = useState(false);
  // catalog = static seed + TudungPeople fetched server-side at load
  const [tpItems, setTpItems] = useState<Hijab[]>([]);
  const hijabs = useMemo(() => [...baseHijabs, ...tpItems], [tpItems]);

  // fetch TudungPeople listings (live store with static fallback)
  useEffect(() => {
    let cancelled = false;
    fetch("/api/tudungpeople")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.items?.length) {
          setTpItems(
            (data.items as Hijab[]).map((it) => ({
              ...it,
              // the compare modal + cards read redirect_url for "Buy at"
              redirect_url: it.buy_url ?? it.redirect_url,
            }))
          );
        }
      })
      .catch(() => {
        // offline — static fallback already served by the route
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const compareCount = (compareA ? 1 : 0) + (compareB ? 1 : 0);

  /**
   * Toggle compare selection. When a favourite is locked, any new pick is
   * paired against it immediately (favourite = slot A, new pick = slot B).
   */
  const toggleCompare = (h: Hijab) => {
    setCompareNotice(null);
    if (favourite) {
      if (favourite.id === h.id) {
        setCompareA(null);
        setCompareB(null);
        return;
      }
      setCompareA(favourite);
      setCompareB(h);
      return;
    }
    if (compareA?.id === h.id) {
      setCompareA(compareB);
      setCompareB(null);
      return;
    }
    if (compareB?.id === h.id) {
      setCompareB(null);
      return;
    }
    if (!compareA) {
      setCompareA(h);
    } else if (!compareB) {
      setCompareB(h);
    } else {
      setCompareB(h);
      setCompareNotice(`${h.name} replaced ${compareB.name} in the compare list`);
      window.clearTimeout(
        (toggleCompare as unknown as { noticeTimer?: ReturnType<typeof setTimeout> }).noticeTimer
      );
      (toggleCompare as unknown as { noticeTimer?: ReturnType<typeof setTimeout> }).noticeTimer =
        setTimeout(() => setCompareNotice(null), 3500);
    }
  };

  /** Called by CompareModal when the user picks a favourite. */
  const pickFavourite = (h: Hijab) => {
    setFavourite(h);
    setCompareA(h);
    setCompareB(null);
    setCompareOpen(false);
    setCompareNotice(null);
  };

  const compareStateFor = (h: Hijab): "none" | "slot-a" | "slot-b" | "favourite" =>
    favourite?.id === h.id
      ? "favourite"
      : compareA?.id === h.id
        ? "slot-a"
        : compareB?.id === h.id
          ? "slot-b"
          : "none";

  const toggleFabric = (fabric: string) =>
    setSelectedFabrics((list) =>
      list.includes(fabric) ? list.filter((f) => f !== fabric) : [...list, fabric]
    );

  const [minPrice, maxPrice] = priceRange;
  const hasActiveFilters =
    selectedType !== null ||
    selectedFabrics.length > 0 ||
    selectedPattern !== null ||
    priceSort !== "featured" ||
    minPrice > PRICE_MIN ||
    maxPrice < PRICE_MAX ||
    selectedColor !== null;

  const products = useMemo(() => {
    let list: Hijab[] = hijabs.filter(
      (h) =>
        (selectedType === null ||
          h.cut.toLowerCase() === selectedType.toLowerCase()) &&
        matchesFabric(h.fabric, selectedFabrics) &&
        (selectedPattern === null ||
          h.pattern.toLowerCase() === selectedPattern.toLowerCase()) &&
        h.price_myr >= minPrice &&
        h.price_myr <= maxPrice
    );

    if (skinSort && skinProfile) {
      // "Best for My Skin Tone": score each hijab against the saved profile
      list = [...list].sort(
        (a, b) =>
          colorTheoryScore(b.hex_color, skinProfile) -
          colorTheoryScore(a.hex_color, skinProfile)
      );
    } else if (priceSort === "low-high") {
      list = [...list].sort((a, b) => a.price_myr - b.price_myr);
    } else if (priceSort === "high-low") {
      list = [...list].sort((a, b) => b.price_myr - a.price_myr);
    } else if (selectedColor) {
      const reference = selectedColor;
      list = [...list].sort(
        (a, b) =>
          colorDistance(a.hex_color, reference) -
          colorDistance(b.hex_color, reference)
      );
    } else if (customColor) {
      // custom outfit color from the color-wheel picker
      list = [...list].sort(
        (a, b) =>
          colorDistance(a.hex_color, customColor) -
          colorDistance(b.hex_color, customColor)
      );
    } else if (bajuColor) {
      // color extracted from the user's uploaded baju photo
      list = [...list].sort(
        (a, b) =>
          colorDistance(a.hex_color, bajuColor) -
          colorDistance(b.hex_color, bajuColor)
      );
    } else if (colorFamily !== "all") {
      // prioritize hijabs in the selected family, keeping their relative order
      list = [...list].sort((a, b) => {
        const aIn = classifyFamily(a.hex_color) === colorFamily ? 0 : 1;
        const bIn = classifyFamily(b.hex_color) === colorFamily ? 0 : 1;
        return aIn - bIn;
      });
    }

    return list.map((h) => ({
      hijab: h,
      matchPct:
        selectedColor !== undefined && selectedColor !== null
          ? Math.max(
              0,
              Math.round(
                (1 - colorDistance(h.hex_color, selectedColor!) / 441.7) * 100
              )
            )
          : undefined,
      glowPct:
        skinProfile && skinSort
          ? colorTheoryScore(h.hex_color, skinProfile)
          : undefined,
    }));
  }, [selectedColor, customColor, bajuColor, colorFamily, skinProfile, skinSort, selectedType, selectedFabrics, selectedPattern, priceSort, minPrice, maxPrice]);

  /** Swatches visible in the picker, honoring the active family filter. */
  const visibleSwatches = useMemo(
    () =>
      colorFamily === "all"
        ? SWATCHES
        : SWATCHES.filter((hex) => classifyFamily(hex) === colorFamily),
    [colorFamily]
  );

  const clearAllFilters = () => {
    setSelectedType(null);
    setSelectedFabrics([]);
    setSelectedPattern(null);
    setPriceSort("featured");
    setPriceRange([PRICE_MIN, PRICE_MAX]);
    setSelectedColor(null);
    setColorFamily("all");
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-10 text-center">
        <h1 className="flex items-baseline justify-center text-4xl tracking-tight sm:text-5xl">
          <span className="font-semibold text-stone-900">tudung</span>
          <span className="font-script px-3 text-5xl font-normal leading-none text-rose-700 sm:px-4 sm:text-6xl">
            Hub
          </span>
        </h1>
        <p className="mt-2 text-stone-600">
          Discover hijabs from your favourite brands — choose, compare,
          purchase!
        </p>
      </header>

      {/* Filter + sorting toolbar */}
      <section className="mb-6 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
          {/* Filters */}
          <div className="flex flex-1 flex-col gap-4">
            <div>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-stone-500">
                Shop by Type
              </h2>
              <div className="flex flex-wrap gap-2">
                {TYPES.map((t) => (
                  <Chip
                    key={t}
                    label={t}
                    active={selectedType === t}
                    onClick={() => setSelectedType(selectedType === t ? null : t)}
                  />
                ))}
              </div>
            </div>
            <div>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-stone-500">
                Shop by Fabric
              </h2>
              <div className="flex flex-wrap gap-2">
                {FABRICS.map((f) => (
                  <Chip
                    key={f}
                    label={f}
                    active={selectedFabrics.includes(f)}
                    onClick={() => toggleFabric(f)}
                  />
                ))}
              </div>
            </div>
            <div>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-stone-500">
                Shop by Printed or Plain
              </h2>
              <div className="flex flex-wrap gap-2">
                {PATTERNS.map((p) => (
                  <Chip
                    key={p}
                    label={p}
                    active={selectedPattern === p}
                    onClick={() =>
                      setSelectedPattern(selectedPattern === p ? null : p)
                    }
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Divider — vertical on desktop, horizontal on smaller screens */}
          <div className="border-t border-stone-100 lg:hidden" aria-hidden="true" />
          <div
            className="hidden w-px self-stretch bg-stone-100 lg:block"
            aria-hidden="true"
          />

          {/* Sorting */}
          <div className="flex w-full flex-col gap-4 lg:w-72 lg:shrink-0">
            <div>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-stone-500">
                Sort by Price
              </h2>
              <div className="flex flex-wrap gap-2">
                <Chip
                  size="sm"
                  label="Featured"
                  active={priceSort === "featured"}
                  onClick={() => setPriceSort("featured")}
                />
                <Chip
                  size="sm"
                  label="Low to High"
                  active={priceSort === "low-high"}
                  onClick={() => setPriceSort("low-high")}
                />
                <Chip
                  size="sm"
                  label="High to Low"
                  active={priceSort === "high-low"}
                  onClick={() => setPriceSort("high-low")}
                />
              </div>
            </div>
            <div>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-stone-500">
                Price Range
              </h2>
              <PriceRangeSlider
                min={minPrice}
                max={maxPrice}
                onChange={(min, max) => setPriceRange([min, max])}
              />
            </div>
          </div>
        </div>

        {/* Results count + clear all */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
          <p className="text-sm text-stone-600">
            Showing{" "}
            <span className="font-semibold text-stone-900">{products.length}</span>{" "}
            of <span className="font-semibold text-stone-900">{hijabs.length}</span>{" "}
            {hijabs.length === 1 ? "hijab" : "hijabs"}
          </p>
          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="rounded-full bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-100 hover:ring-rose-300 active:scale-95"
            >
              Clear All Filters ✕
            </button>
          )}
        </div>
      </section>

      <section className="mb-8 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-stone-500">
            Pick a color
          </h2>
          {colorFamily !== "all" && (
            <button
              onClick={() => setColorFamily("all")}
              className="rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-100"
            >
              Reset ✕
            </button>
          )}
        </div>

        {/* color family filter pills */}
        <div className="mb-5 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {COLOR_FAMILIES.map((f) => (
            <button
              key={f.key}
              onClick={() => setColorFamily(f.key)}
              aria-pressed={colorFamily === f.key}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-medium ring-1 transition ${
                colorFamily === f.key
                  ? "bg-stone-900 text-white ring-stone-900"
                  : "bg-white text-stone-600 ring-stone-300 hover:ring-stone-500"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* swatch row: custom picker + hue-sorted, deduped shades */}
        <div className="flex flex-wrap items-center gap-3">
          {/* custom outfit color picker */}
          <label
            title="Pick any custom outfit color to sort hijabs by closest shade"
            className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full ring-2 ring-stone-900 transition hover:scale-110"
            style={{
              background:
                "conic-gradient(#ef4444, #f97316, #eab308, #22c55e, #06b6d4, #3b82f6, #8b5cf6, #ec4899, #ef4444)",
            }}
          >
            <span
              className="pointer-events-none flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-[10px] font-bold text-stone-700"
              style={
                customColor ? { backgroundColor: customColor, color: "transparent" } : undefined
              }
            >
              +
            </span>
            <input
              type="color"
              aria-label="Pick a custom outfit color"
              value={customColor ?? "#c9b8a8"}
              onChange={(e) => {
                setCustomColor(e.target.value.toUpperCase());
                setSelectedColor(null);
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>

          {visibleSwatches.map((hex) => (
            <button
              key={hex}
              title={hex}
              aria-label={`Sort by color ${hex}`}
              aria-pressed={selectedColor === hex}
              onClick={() => {
                setSelectedColor(hex === selectedColor ? null : hex);
                setCustomColor(null);
              }}
              className={`h-10 w-10 rounded-full ring-2 transition hover:scale-110 ${
                selectedColor === hex
                  ? "scale-110 ring-stone-900"
                  : "ring-stone-200"
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>

        {/* active status label */}
        <p className="mt-4 text-xs text-stone-500">
          {selectedColor ? (
            <>
              Sorting by closest match to{" "}
              <span className="font-semibold text-stone-700">
                {shadeName(selectedColor)} ({selectedColor})
              </span>
              .{" "}
              <button
                onClick={() => setSelectedColor(null)}
                className="font-medium text-rose-700 hover:underline"
              >
                Clear filter
              </button>
            </>
          ) : bajuColor ? (
            <>
              Sorting by closest match to your baju{" "}
              <span className="font-semibold text-stone-700">({bajuColor})</span>
              .{" "}
              <button
                onClick={() => setBajuColor(null)}
                className="font-medium text-rose-700 hover:underline"
              >
                Clear filter
              </button>
            </>
          ) : customColor ? (
            <>
              Sorting by closest match to your outfit color{" "}
              <span className="font-semibold text-stone-700">
                ({customColor})
              </span>
              .{" "}
              <button
                onClick={() => setCustomColor(null)}
                className="font-medium text-rose-700 hover:underline"
              >
                Clear filter
              </button>
            </>
          ) : colorFamily !== "all" ? (
            <>
              Showing{" "}
              <span className="font-semibold text-stone-700">
                {
                  COLOR_FAMILIES.find((f) => f.key === colorFamily)?.label
                }
              </span>{" "}
              shades ({visibleSwatches.length}).{" "}
              <button
                onClick={() => setColorFamily("all")}
                className="font-medium text-rose-700 hover:underline"
              >
                Reset
              </button>
            </>
          ) : (
            "Tap a swatch to sort products by closest color match, or use + Match Outfit for a custom shade."
          )}
        </p>

        {/* Match My Baju — photo color extractor */}
        <MatchBaju
          onSelectColor={(hex) => {
            setBajuColor(hex);
            setSelectedColor(null);
            setCustomColor(null);
          }}
        />

        {/* Skin tone & undertone personalization */}
        <SkinToneSelector profile={skinProfile} onChange={setSkinProfile} />

        {/* Best for My Skin Tone sort toggle */}
        {skinProfile && (
          <div className="mt-4 flex items-center justify-between rounded-full bg-stone-100 px-4 py-2.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={skinSort}
                onChange={(e) => setSkinSort(e.target.checked)}
                className="h-4 w-4 accent-rose-700"
              />
              Best for My Skin Tone
            </label>
            {skinSort && (
              <button
                onClick={() => setSkinSort(false)}
                className="text-xs font-medium text-rose-700 hover:underline"
              >
                Turn off
              </button>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 transition-all duration-300 sm:grid-cols-2 lg:grid-cols-4">
        {products.map(({ hijab, matchPct, glowPct }) => (
          <ProductCard
            key={hijab.id}
            hijab={hijab}
            matchPct={matchPct}
            glowPct={glowPct}
            compareState={compareStateFor(hijab)}
            onToggleCompare={toggleCompare}
          />
        ))}
      </div>

      {compareOpen && compareA && compareB && (
        <CompareModal
          hijabA={compareA}
          hijabB={compareB}
          onPickFavourite={pickFavourite}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* floating compare bar */}
      {(compareCount > 0 || favourite) && !compareOpen && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2">
              {[compareA, compareB].map((h, i) =>
                h ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={h.id}
                    src={h.image_url}
                    alt={h.name}
                    title={`${h.brand} ${h.name}`}
                    className="h-11 w-11 rounded-lg object-cover ring-2"
                    style={{ borderColor: h.hex_color, boxShadow: `0 0 0 2px ${h.hex_color}` }}
                  />
                ) : (
                  <div
                    key={`empty-${i}`}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-dashed border-stone-300 text-[10px] font-semibold text-stone-400"
                  >
                    {i === 0 ? "A" : "B"}
                  </div>
                )
              )}
            </div>

            <p className="text-sm text-stone-600">
              {favourite ? (
                <>
                  <span className="mr-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-300">
                    ★ Favourite: {favourite.name}
                  </span>
                  {compareCount === 2
                    ? "ready to compare against your favourite"
                    : "Select 1 more hijab to compare against your favourite"}
                </>
              ) : compareCount === 2 ? (
                <>
                  <span className="font-semibold text-stone-900">{compareA!.name}</span>
                  <span className="mx-1 text-stone-400">vs</span>
                  <span className="font-semibold text-stone-900">{compareB!.name}</span>
                </>
              ) : (
                compareNotice ?? "Select 1 more hijab to compare"
              )}
            </p>

            <div className="ml-auto flex items-center gap-2">
              {compareNotice && (
                <span className="hidden rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800 sm:inline">
                  {compareNotice}
                </span>
              )}
              {favourite && (
                <button
                  onClick={() => {
                    // clear pairing but keep the favourite locked
                    setCompareA(favourite);
                    setCompareB(null);
                    setCompareNotice(null);
                  }}
                  className="rounded-full px-4 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-300 transition hover:ring-amber-500"
                >
                  Change Favourite
                </button>
              )}
              <button
                onClick={() => {
                  setCompareA(null);
                  setCompareB(null);
                  setFavourite(null);
                  setCompareNotice(null);
                }}
                className="rounded-full px-4 py-2 text-sm font-medium text-stone-600 ring-1 ring-stone-300 transition hover:ring-stone-500"
              >
                Clear
              </button>
              <button
                onClick={() => compareCount === 2 && setCompareOpen(true)}
                disabled={compareCount !== 2}
                className="rounded-full bg-rose-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-500"
              >
                {compareCount === 2
                  ? "Compare Hijabs (2/2)"
                  : `Select 1 more hijab (${compareCount}/2)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {products.length === 0 && (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white/60 p-12 text-center text-stone-500">
          <p className="text-2xl">🧕</p>
          <p className="mt-3">
            No hijabs found matching your selected filters. Try adjusting your
            filters or price range.
          </p>
        </div>
      )}

      <footer className="mt-16 border-t border-stone-200 pt-6 text-center text-xs text-stone-400">
        tudungHUB · A color-first discovery site for Malaysian hijab brands.
        All purchases redirect to the brand&apos;s official store.
      </footer>
    </main>
  );
}
