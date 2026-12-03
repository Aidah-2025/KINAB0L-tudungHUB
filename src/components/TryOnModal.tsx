"use client";

import type { Hijab } from "@/lib/types";
import { useEffect, useRef, useState } from "react";

export const OUTFIT_PRESETS = [
  { label: "Champagne Satin Baju Kurung", hex: "#E7D8C0" },
  { label: "Sage Green Kebaya Moden", hex: "#9CAF88" },
  { label: "Casual Cream Linen Set", hex: "#F1EADD" },
  { label: "Navy Office Blazer & Palazzo", hex: "#2B3A55" },
] as const;

interface StyleResponse {
  styleMatchScore: number;
  drapingGuide: string[];
  colorHarmonyNote: string;
  completeLookSummary: string;
}

/** Human-friendly silhouette shorthand derived from the preset/input text. */
function silhouetteFrom(outfit: string): "kurung" | "kebaya" | "blazer" | "casual" {
  const s = outfit.toLowerCase();
  if (s.includes("kurung")) return "kurung";
  if (s.includes("kebaya")) return "kebaya";
  if (s.includes("blazer") || s.includes("office") || s.includes("palazzo")) return "blazer";
  return "casual";
}

function LivePreview({ hijab, outfitHex, outfitLabel }: { hijab: Hijab; outfitHex: string; outfitLabel: string }) {
  const silhouette = silhouetteFrom(outfitLabel);

  return (
    <div className="relative overflow-hidden rounded-xl bg-gradient-to-b from-stone-100 to-stone-200 p-4">
      <p className="mb-2 text-center text-[11px] font-medium uppercase tracking-wide text-stone-500">
        Live Try-On Preview
      </p>
      <svg viewBox="0 0 220 200" className="mx-auto h-48 w-auto" role="img" aria-label="Outtry preview">
        {/* body / outfit */}
        <path
          d={
            silhouette === "blazer"
              ? "M60 120 L75 70 Q110 60 145 70 L160 120 L150 190 L70 190 Z"
              : silhouette === "kebaya"
                ? "M70 115 L80 72 Q110 62 140 72 L150 115 L144 190 L76 190 Z"
                : "M55 125 L72 72 Q110 62 148 72 L165 125 L155 190 L65 190 Z"
          }
          fill={outfitHex}
          stroke="rgba(0,0,0,0.12)"
          strokeWidth="1.5"
        />
        {/* head */}
        <circle cx="110" cy="38" r="20" fill="#E8C9A8" />
        {/* hijab drape: outer shell + falling drape over shoulders */}
        <path
          d="M110 8 C 86 8 82 34 88 48 C 92 58 96 62 96 72 L124 72 C 124 62 128 58 132 48 C 138 34 134 8 110 8 Z"
          fill={hijab.hex_color}
        />
        <path
          d="M96 66 C 84 76 74 90 70 108 L92 104 C 96 90 100 80 104 72 Z"
          fill={hijab.hex_color}
          opacity="0.92"
        />
        <path
          d="M124 66 C 136 76 146 90 150 108 L128 104 C 124 90 120 80 116 72 Z"
          fill={hijab.hex_color}
          opacity="0.85"
        />
        {/* drape highlight */}
        <path
          d="M104 14 C 96 22 94 36 100 50"
          stroke="#ffffff"
          strokeOpacity="0.35"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <p className="mt-1 text-center text-xs text-stone-600">{outfitLabel}</p>
      <div className="mt-2 flex items-center justify-center gap-2">
        <span
          className="h-4 w-4 rounded-full ring-1 ring-stone-300"
          style={{ backgroundColor: hijab.hex_color }}
        />
        <span
          className="h-4 w-4 rounded-full ring-1 ring-stone-300"
          style={{ backgroundColor: outfitHex }}
        />
      </div>
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(1, Math.min(100, score));
  const color = clamped >= 80 ? "#16a34a" : clamped >= 60 ? "#d97706" : "#dc2626";
  return (
    <div
      className="flex h-16 w-16 flex-col items-center justify-center rounded-full text-white"
      style={{ background: `conic-gradient(${color} ${clamped * 3.6}deg, #e7e5e4 0deg)` }}
    >
      <div className="flex h-12 w-12 flex-col items-center justify-center rounded-full bg-white">
        <span className="text-sm font-bold" style={{ color }}>
          {clamped}
        </span>
        <span className="text-[9px] uppercase text-stone-400">match</span>
      </div>
    </div>
  );
}

export default function TryOnModal({
  hijab,
  onClose,
}: {
  hijab: Hijab;
  onClose: () => void;
}) {
  const [outfit, setOutfit] = useState<string>(OUTFIT_PRESETS[0].label);
  const [custom, setCustom] = useState("");
  const [loading, setLoading] = useState(false);
  const [style, setStyle] = useState<StyleResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const activeHex = OUTFIT_PRESETS.find((p) => p.label === outfit)?.hex ?? "#C9B8A8";

  async function fetchStyle(outfitText: string) {
    setLoading(true);
    setError(null);
    setStyle(null);
    try {
      const res = await fetch("/api/try-on", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hijab, outfit: outfitText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Something went wrong.");
      setStyle(data as StyleResponse);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Virtual try-on for ${hijab.name}`}
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-[#faf7f2] p-6 shadow-2xl ring-1 ring-stone-200"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">
              ILMU Virtual Try-On &amp; Stylist
            </p>
            <h2 className="text-lg font-bold text-stone-900">{hijab.name}</h2>
            <p className="text-xs text-stone-500">
              {hijab.brand} · {hijab.fabric} {hijab.cut} · {hijab.pattern}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-200 hover:text-stone-700"
          >
            ✕
          </button>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {/* LEFT: preview + outfit selection */}
          <div className="space-y-4">
            <LivePreview
              hijab={hijab}
              outfitHex={activeHex}
              outfitLabel={custom.trim() ? `${outfit} · ${custom.trim()}` : outfit}
            />

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-600">
                Outfit presets
              </p>
              <div className="flex flex-wrap gap-2">
                {OUTFIT_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    onClick={() => setOutfit(p.label)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${
                      outfit === p.label
                        ? "bg-stone-900 text-white ring-stone-900"
                        : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="custom-outfit"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-600"
              >
                Custom outfit details
              </label>
              <textarea
                id="custom-outfit"
                rows={2}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="e.g. dusty pink pleated skirt, gold earrings, evening dinner in KL…"
                className="w-full resize-none rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 placeholder:text-stone-400 focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => fetchStyle(custom.trim() ? `${outfit} — ${custom.trim()}` : outfit)}
                disabled={loading}
                className="flex-1 rounded-full bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-60"
              >
                {loading ? "Styling…" : style ? "Re-style" : "Style this look"}
              </button>
              <a
                href={hijab.redirect_url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-700"
              >
                Buy at {hijab.brand} ↗
              </a>
            </div>
          </div>

          {/* RIGHT: styling result */}
          <div className="space-y-4">
            {loading && (
              <div className="flex h-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-stone-300 p-8 text-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-rose-700 border-t-transparent" />
                <p className="text-sm text-stone-500">ILMU is styling your look…</p>
              </div>
            )}

            {error && !loading && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            {!loading && !error && !style && (
              <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 p-8 text-center">
                <p className="text-sm font-medium text-stone-600">Ready when you are ✨</p>
                <p className="text-xs text-stone-500">
                  Pick an outfit preset or describe your own, then tap{" "}
                  <em>Style this look</em> for a match score, draping guide, and
                  complete-look advice from ILMU.
                </p>
              </div>
            )}

            {style && !loading && (
              <>
                <div className="flex items-center gap-4 rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
                  <ScoreRing score={style.styleMatchScore} />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      Style match
                    </p>
                    <p className="text-sm text-stone-700">{style.colorHarmonyNote}</p>
                  </div>
                </div>

                <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Draping guide
                  </p>
                  <ol className="space-y-1.5">
                    {style.drapingGuide.map((step, i) => (
                      <li key={i} className="flex gap-2 text-sm text-stone-700">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-700 text-[10px] font-bold text-white">
                          {i + 1}
                        </span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Complete the look
                  </p>
                  <p className="text-sm text-stone-700">{style.completeLookSummary}</p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
