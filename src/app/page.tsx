"use client";

import rawHijabs from "@/data/hijabs.json";
import type { Hijab } from "@/lib/types";

const hijabs = rawHijabs as Hijab[];
import { colorDistance } from "@/lib/color";
import { useMemo, useState } from "react";
import Image from "next/image";

const FABRICS = ["Modal", "Cotton", "Chiffon", "Heavy Chiffon"] as const;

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

const MAX_PRICE = 60;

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

function ProductCard({ hijab, matchPct }: { hijab: Hijab; matchPct?: number }) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200 transition hover:shadow-md">
      <div className="relative">
        <Image
          src={hijab.image_url}
          alt={`${hijab.brand} ${hijab.name}`}
          width={800}
          height={600}
          onError={(e) => {
            const img = e.currentTarget;
            if (img.dataset.fallback) return;
            img.dataset.fallback = "1";
            img.src = drapeFallback(hijab.hex_color);
          }}
          className="h-44 w-full object-cover"
        />
        <span
          className="absolute bottom-3 right-3 h-8 w-8 rounded-full ring-2 ring-white shadow-md"
          style={{ backgroundColor: hijab.hex_color }}
          title={hijab.hex_color}
        />
        {matchPct !== undefined && (
          <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
            {matchPct}% color match
          </span>
        )}
        <span className="absolute bottom-3 left-3 rounded-full bg-white/85 px-2.5 py-1 text-xs font-medium text-stone-700">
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

        <a
          href={hijab.redirect_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto block rounded-full bg-stone-900 px-4 py-2 text-center text-sm font-medium text-white transition hover:bg-rose-700"
        >
          Buy at {hijab.brand} ↗
        </a>
      </div>
    </div>
  );
}

export default function Home() {
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [fabric, setFabric] = useState<string>("All");
  const [pattern, setPattern] = useState<string>("All");
  const [maxPrice, setMaxPrice] = useState<number>(MAX_PRICE);

  const products = useMemo(() => {
    let list: Hijab[] = hijabs.filter(
      (h) =>
        (fabric === "All" || h.fabric === fabric) &&
        (pattern === "All" || h.pattern === pattern) &&
        h.price_myr <= maxPrice
    );

    if (selectedColor) {
      const reference = selectedColor;
      list = [...list].sort(
        (a, b) => colorDistance(a.hex_color, reference) - colorDistance(b.hex_color, reference)
      );
    }

    return list.map((h) => ({
      hijab: h,
      matchPct:
        selectedColor !== undefined && selectedColor !== null
          ? Math.max(0, Math.round((1 - colorDistance(h.hex_color, selectedColor!) / 441.7) * 100))
          : undefined,
    }));
  }, [selectedColor, fabric, pattern, maxPrice]);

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

      <section className="mb-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-700">
            1 · Pick a color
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
                  ? "ring-stone-900 scale-110"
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

      <section className="mb-8 grid gap-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200 sm:grid-cols-3">
        <div>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-700">
            2 · Fabric
          </h2>
          <div className="flex flex-wrap gap-2">
            {["All", ...FABRICS].map((f) => (
              <button
                key={f}
                onClick={() => setFabric(f)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${
                  fabric === f
                    ? "bg-stone-900 text-white ring-stone-900"
                    : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-700">
            3 · Pattern
          </h2>
          <div className="flex flex-wrap gap-2">
            {["All", "Plain", "Printed"].map((p) => (
              <button
                key={p}
                onClick={() => setPattern(p)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${
                  pattern === p
                    ? "bg-stone-900 text-white ring-stone-900"
                    : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-700">
            4 · Max price
          </h2>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={20}
              max={MAX_PRICE}
              step={1}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-rose-700"
            />
            <span className="w-16 text-sm font-medium text-stone-700">
              RM{maxPrice}
            </span>
          </div>
        </div>
      </section>

      <p className="mb-4 text-sm text-stone-500">
        {products.length} {products.length === 1 ? "hijab" : "hijabs"} found
      </p>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {products.map(({ hijab, matchPct }) => (
          <ProductCard key={hijab.id} hijab={hijab} matchPct={matchPct} />
        ))}
      </div>

      {products.length === 0 && (
        <div className="rounded-2xl border border-dashed border-stone-300 p-12 text-center text-stone-500">
          No hijabs match your filters. Try widening the price range or clearing
          a filter.
        </div>
      )}

      <footer className="mt-16 border-t border-stone-200 pt-6 text-center text-xs text-stone-400">
        tudungHUB · A color-first discovery site for Malaysian hijab brands.
        All purchases redirect to the brand&apos;s official store.
      </footer>
    </main>
  );
}
