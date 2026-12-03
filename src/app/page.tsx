"use client";

import rawHijabs from "@/data/hijabs.json";
import type { Hijab } from "@/lib/types";

const hijabs = rawHijabs as Hijab[];
import { colorDistance } from "@/lib/color";
import { useMemo, useState } from "react";
import Image from "next/image";
import TryOnModal from "@/components/TryOnModal";
import CompareModal from "@/components/CompareModal";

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
const SWATCHES = Array.from(
  new Map(
    [
      ...hijabs.map((h) => h.hex_color),
      "#101010", // black
      "#F5F0E6", // off-white
      "#B85C5C", // maroon
      "#2E4B45", // emerald
      "#D9A648", // mustard
    ].map((hex) => [hex.toUpperCase(), hex])
  ).values()
);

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
  onTryOn,
  compareState,
  onToggleCompare,
}: {
  hijab: Hijab;
  matchPct?: number;
  onTryOn: (h: Hijab) => void;
  compareState: "none" | "slot-a" | "slot-b";
  onToggleCompare: (h: Hijab) => void;
}) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200 transition duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative aspect-[4/5] w-full bg-[#EAE7E1]">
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
          className="h-full w-full object-contain"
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
            compareState !== "none"
              ? "bg-emerald-700 text-white ring-1 ring-emerald-700 hover:bg-emerald-800"
              : "text-stone-700 ring-1 ring-stone-300 hover:ring-stone-500"
          }`}
        >
          {compareState !== "none" ? "✓ Selected" : "+ Compare"}
        </button>

        <button
          onClick={() => onTryOn(hijab)}
          className="w-full rounded-full bg-rose-700 px-4 py-2 text-center text-sm font-medium text-white transition hover:bg-rose-800"
        >
          ✨ Try On &amp; Style with ILMU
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
  const [tryOnHijab, setTryOnHijab] = useState<Hijab | null>(null);
  const [compareA, setCompareA] = useState<Hijab | null>(null);
  const [compareB, setCompareB] = useState<Hijab | null>(null);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);

  const compareCount = (compareA ? 1 : 0) + (compareB ? 1 : 0);

  /** Toggle compare selection; max 2 slots, newest third pick replaces slot B. */
  const toggleCompare = (h: Hijab) => {
    setCompareNotice(null);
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

  const compareStateFor = (h: Hijab): "none" | "slot-a" | "slot-b" =>
    compareA?.id === h.id ? "slot-a" : compareB?.id === h.id ? "slot-b" : "none";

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

  const clearAllFilters = () => {
    setSelectedType(null);
    setSelectedFabrics([]);
    setSelectedPattern(null);
    setPriceSort("featured");
    setPriceRange([PRICE_MIN, PRICE_MAX]);
    setSelectedColor(null);
  };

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

    if (priceSort === "low-high") {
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
    }));
  }, [selectedColor, selectedType, selectedFabrics, selectedPattern, priceSort, minPrice, maxPrice]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-10 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-stone-900">
          tudung<span className="text-rose-700">HUB</span>
        </h1>
        <p className="mt-2 text-stone-600">
          Discover hijabs from Malaysia&apos;s favourite brands — sorted by your
          perfect shade.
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
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-stone-500">
            Pick a color
          </h2>
          {selectedColor && (
            <button
              onClick={() => setSelectedColor(null)}
              className="text-xs font-medium text-rose-700 hover:underline"
            >
              Clear selection
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {SWATCHES.map((hex) => (
            <button
              key={hex}
              title={hex}
              aria-label={`Sort by color ${hex}`}
              onClick={() => setSelectedColor(hex === selectedColor ? null : hex)}
              className={`h-10 w-10 rounded-full ring-2 transition hover:scale-110 ${
                selectedColor === hex
                  ? "scale-110 ring-stone-900"
                  : "ring-stone-200"
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-stone-500">
          {selectedColor
            ? `Showing closest matches to ${selectedColor}.`
            : "Tap a swatch to sort products by closest color match."}
        </p>
      </section>

      <div className="grid grid-cols-1 gap-5 transition-all duration-300 sm:grid-cols-2 lg:grid-cols-4">
        {products.map(({ hijab, matchPct }) => (
          <ProductCard
            key={hijab.id}
            hijab={hijab}
            matchPct={matchPct}
            onTryOn={setTryOnHijab}
            compareState={compareStateFor(hijab)}
            onToggleCompare={toggleCompare}
          />
        ))}
      </div>

      {tryOnHijab && (
        <TryOnModal hijab={tryOnHijab} onClose={() => setTryOnHijab(null)} />
      )}

      {compareOpen && compareA && compareB && (
        <CompareModal
          hijabA={compareA}
          hijabB={compareB}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* floating compare bar */}
      {compareCount > 0 && !tryOnHijab && !compareOpen && (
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
              {compareCount === 2 ? (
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
              <button
                onClick={() => {
                  setCompareA(null);
                  setCompareB(null);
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
