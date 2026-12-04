"use client";

import type { Hijab } from "@/lib/types";
import {
  colorTheoryVerdict,
  SKIN_DEPTHS,
  UNDERTONES,
  STORAGE_KEY,
  type SkinProfile,
} from "@/lib/colorTheory";
import { useEffect, useState } from "react";

interface Verdict {
  winnerName: string;
  reasonSummary: string;
  bestForHijabA: string;
  bestForHijabB: string;
  stylingTip: string;
}

/** Malaysian climate/practicality attributes derived from fabric and cut. */
function climateComfort(h: Hijab): { label: string; note: string } {
  switch (h.fabric) {
    case "Modal":
      return { label: "Excellent", note: "Breathable, moisture-wicking, stays cool in humid KL weather" };
    case "Cotton":
      return { label: "Very Good", note: "Absorbs sweat well; slightly heavier when damp" };
    case "Chiffon":
      return { label: "Good", note: "Light and airy, but may cling when very humid" };
    case "Heavy Chiffon":
      return { label: "Moderate", note: "Airier than satin but warmer than plain chiffon; holds shape in heat" };
    default:
      return { label: "Good", note: "Comfortable for everyday Malaysian weather" };
  }
}

function stylingDifficulty(h: Hijab): { label: string; note: string } {
  if (h.cut === "Bawal") {
    return {
      label: "Beginner-friendly",
      note: "Square fold gives instant structure — fold once, pin, go. Fast for mornings and school runs",
    };
  }
  return {
    label: "Intermediate",
    note: "Needs draping and side-pinning for volume; more versatile for styling but slower to put on",
  };
}

function bestOccasions(h: Hijab): string {
  const heavy = h.fabric === "Heavy Chiffon";
  const printed = h.pattern === "Printed";
  if (heavy && !printed) return "Weddings, kenduri, Raya open houses, formal office events";
  if (printed) return "Brunches, weekend outings, travel, casual gatherings";
  if (h.fabric === "Cotton") return "Daily wear, classes, errands, hot outdoor days";
  if (h.cut === "Bawal") return "Work, interviews, quick everyday modest looks";
  return "Office wear, dinners, semi-formal meetups";
}

function PriceTag({ hijab, isLower }: { hijab: Hijab; isLower: boolean }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <span
        className={`rounded-full px-3 py-1 text-sm font-bold ${
          isLower ? "bg-green-100 text-green-800 ring-1 ring-green-300" : "bg-stone-100 text-stone-700"
        }`}
      >
        RM{hijab.price_myr.toFixed(2)}
        {isLower && <span className="ml-1.5 text-xs font-semibold">· lower price</span>}
      </span>
    </div>
  );
}

export default function CompareModal({
  hijabA,
  hijabB,
  onPickFavourite,
  onClose,
}: {
  hijabA: Hijab;
  hijabB: Hijab;
  onPickFavourite: (h: Hijab) => void;
  onClose: () => void;
}) {
  const [occasion, setOccasion] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skinProfile, setSkinProfile] = useState<SkinProfile | null>(null);

  const lowerPrice = Math.min(hijabA.price_myr, hijabB.price_myr);

  useEffect(() => {
    // read the persisted skin profile set in the catalog's SkinToneSelector
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setSkinProfile(JSON.parse(raw) as SkinProfile);
    } catch {
      // no stored profile
    }
  }, []);

  async function askIlmu() {
    setLoading(true);
    setError(null);
    setVerdict(null);
    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hijabA,
          hijabB,
          occasion: occasion.trim(),
          skinProfile: skinProfile ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Something went wrong.");
      setVerdict(data as Verdict);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const col = (h: Hijab, isLower: boolean) => (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-[#EAE7E1]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={h.image_url}
          alt={`${h.brand} ${h.name}`}
          className="h-full w-full object-cover object-top"
          onError={(e) => {
            const img = e.currentTarget;
            if (img.dataset.fallback) return;
            img.dataset.fallback = "1";
            img.src = `data:image/svg+xml;utf8,${encodeURIComponent(
              `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="${h.hex_color}"/></svg>`
            )}`;
          }}
        />
        <span
          className="absolute bottom-2 right-2 h-7 w-7 rounded-full ring-2 ring-white shadow"
          style={{ backgroundColor: h.hex_color }}
          title={h.hex_color}
        />
      </div>
      <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">{h.brand}</p>
      <h3 className="text-sm font-bold leading-snug text-stone-900">{h.name}</h3>
      <PriceTag hijab={h} isLower={h.price_myr === lowerPrice && hijabA.price_myr !== hijabB.price_myr} />
      <div className="flex items-center gap-2 text-xs text-stone-600">
        <span
          className="h-5 w-5 rounded-full ring-1 ring-stone-300"
          style={{ backgroundColor: h.hex_color }}
        />
        <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[11px] text-stone-600">
          {h.hex_color.toUpperCase()}
        </code>
      </div>
      <p className="text-xs text-stone-500">
        {h.fabric} · {h.cut} · {h.pattern}
      </p>
      <a
        href={h.redirect_url}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-full bg-stone-900 px-4 py-2 text-center text-sm font-medium text-white transition hover:bg-rose-700"
      >
        Buy at {h.brand} ↗
      </a>
      <button
        onClick={() => onPickFavourite(h)}
        className="block w-full rounded-full bg-amber-400 px-4 py-2 text-center text-sm font-semibold text-stone-900 ring-1 ring-amber-500 transition hover:bg-amber-500"
      >
        ★ Pick as Favourite
      </button>
    </div>
  );

  const attrRow = (label: string, a: string, b: string) => (
    <tr className="border-t border-stone-200">
      <td className="px-3 py-2.5 text-xs font-semibold text-stone-500">{label}</td>
      <td className="px-3 py-2.5 text-xs text-stone-700">{a}</td>
      <td className="px-3 py-2.5 text-xs text-stone-700">{b}</td>
    </tr>
  );

  const comfortA = climateComfort(hijabA);
  const comfortB = climateComfort(hijabB);
  const diffA = stylingDifficulty(hijabA);
  const diffB = stylingDifficulty(hijabB);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Hijab comparison"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-[#faf7f2] p-6 shadow-2xl ring-1 ring-stone-200"
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">
              Side-by-Side Comparison
            </p>
            <h2 className="text-lg font-bold text-stone-900">Compare Hijabs</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-200 hover:text-stone-700"
          >
            ✕
          </button>
        </div>

        {/* two-column product comparison */}
        <div className="grid grid-cols-2 gap-6">
          {col(hijabA, hijabA.price_myr <= hijabB.price_myr)}
          {col(hijabB, hijabB.price_myr < hijabA.price_myr)}
        </div>

        {/* structured attribute table */}
        <div className="mt-6 overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-stone-50">
                <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Attribute
                </th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-rose-700">{hijabA.name}</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-rose-700">{hijabB.name}</th>
              </tr>
            </thead>
            <tbody>
              {attrRow("Climate comfort", `${comfortA.label} — ${comfortA.note}`, `${comfortB.label} — ${comfortB.note}`)}
              {attrRow("Styling difficulty", diffA.label, diffB.label)}
              {attrRow("Drape behaviour", diffA.note, diffB.note)}
              {attrRow("Best occasions", bestOccasions(hijabA), bestOccasions(hijabB))}
              {skinProfile &&
                attrRow(
                  "Skin Tone & Color Theory",
                  colorTheoryVerdict(hijabA.hex_color, skinProfile).label,
                  colorTheoryVerdict(hijabB.hex_color, skinProfile).label
                )}
            </tbody>
          </table>
        </div>

        {/* ILMU head-to-head verdict */}
        <div className="mt-6 rounded-xl bg-white p-5 ring-1 ring-stone-200">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-500">
            Ask ILMU for a head-to-head verdict
            {skinProfile && (
              <span className="ml-2 normal-case text-stone-400">
                · factoring in{" "}
                {SKIN_DEPTHS.find((d) => d.key === skinProfile.depth)?.label} (
                {SKIN_DEPTHS.find((d) => d.key === skinProfile.depth)?.malay}) ·{" "}
                {UNDERTONES.find((u) => u.key === skinProfile.undertone)?.label}{" "}
                undertone
              </span>
            )}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              placeholder='e.g. "round face, humid outdoor kenduri" or "daily office wear"'
              className="flex-1 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm text-stone-800 placeholder:text-stone-400 focus:border-rose-700 focus:outline-none"
            />
            <button
              onClick={askIlmu}
              disabled={loading}
              className="rounded-full bg-rose-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-60"
            >
              {loading ? "Comparing…" : "Ask ILMU to Compare"}
            </button>
          </div>

          {loading && (
            <div className="mt-4 flex items-center gap-3">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-rose-700 border-t-transparent" />
              <p className="text-sm text-stone-500">ILMU is weighing both hijabs…</p>
            </div>
          )}

          {error && !loading && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
          )}

          {verdict && !loading && (
            <div className="mt-4 space-y-3">
              <div className="rounded-lg bg-rose-50 p-3 ring-1 ring-rose-200">
                <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">Winner</p>
                <p className="mt-0.5 text-sm font-bold text-stone-900">{verdict.winnerName}</p>
                <p className="mt-1.5 text-sm text-stone-700">{verdict.reasonSummary}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-stone-50 p-3">
                  <p className="text-xs font-semibold text-stone-500">Best for {hijabA.name}</p>
                  <p className="mt-1 text-xs text-stone-700">{verdict.bestForHijabA}</p>
                </div>
                <div className="rounded-lg bg-stone-50 p-3">
                  <p className="text-xs font-semibold text-stone-500">Best for {hijabB.name}</p>
                  <p className="mt-1 text-xs text-stone-700">{verdict.bestForHijabB}</p>
                </div>
              </div>
              <div className="rounded-lg bg-stone-900 p-3 text-white">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-300">Styling tip</p>
                <p className="mt-1 text-sm">{verdict.stylingTip}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
