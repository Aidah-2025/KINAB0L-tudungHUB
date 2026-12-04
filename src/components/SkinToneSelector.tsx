"use client";

import {
  SKIN_DEPTHS,
  UNDERTONES,
  STORAGE_KEY,
  type SkinProfile,
} from "@/lib/colorTheory";
import { useEffect, useState } from "react";

export default function SkinToneSelector({
  profile,
  onChange,
}: {
  profile: SkinProfile | null;
  onChange: (p: SkinProfile | null) => void;
}) {
  const [open, setOpen] = useState(false);

  // hydrate from localStorage on first mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) onChange(JSON.parse(raw) as SkinProfile);
    } catch {
      // ignore corrupted storage
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(next: SkinProfile | null) {
    onChange(next);
    try {
      if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // storage blocked — state still holds for this session
    }
  }

  const depth = profile ? SKIN_DEPTHS.find((d) => d.key === profile.depth) : null;
  const undertone = profile ? UNDERTONES.find((u) => u.key === profile.undertone) : null;

  return (
    <div className="mt-5 rounded-2xl border border-stone-200 bg-gradient-to-br from-amber-50/80 to-rose-50/60 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">
            My Skin Tone &amp; Undertone
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {profile && depth && undertone ? (
              <>
                <span className="font-semibold text-stone-700">
                  {depth.label} ({depth.malay})
                </span>{" "}
                ·{" "}
                <span className="font-semibold text-stone-700">
                  {undertone.label}
                </span>{" "}
                undertone — powering Glow Match
              </>
            ) : (
              "Set your depth & undertone for personalized ✨ Glow Match scoring."
            )}
          </p>
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="shrink-0 rounded-full bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
        >
          {profile ? "Edit" : "Set Skin Profile"}
        </button>
      </div>

      {open && (
        <div className="mt-4 space-y-4 border-t border-stone-200 pt-4">
          {/* depth */}
          <div>
            <p className="mb-2 text-xs font-semibold text-stone-600">Depth</p>
            <div className="flex flex-wrap gap-2.5">
              {SKIN_DEPTHS.map((d) => (
                <button
                  key={d.key}
                  onClick={() =>
                    update(
                      profile
                        ? { ...profile, depth: d.key }
                        : { depth: d.key, undertone: "neutral" }
                    )
                  }
                  aria-pressed={profile?.depth === d.key}
                  title={`${d.label} (${d.malay})`}
                  className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-medium ring-1 transition ${
                    profile?.depth === d.key
                      ? "bg-stone-900 text-white ring-stone-900"
                      : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"
                  }`}
                >
                  <span
                    className="h-7 w-7 rounded-full ring-1 ring-black/10"
                    style={{
                      background: `radial-gradient(circle at 35% 30%, ${d.swatch}, ${d.swatch}cc)`,
                    }}
                  />
                  {d.label} ({d.malay})
                </button>
              ))}
            </div>
          </div>

          {/* undertone */}
          <div>
            <p className="mb-2 text-xs font-semibold text-stone-600">Undertone</p>
            <div className="flex flex-wrap gap-2.5">
              {UNDERTONES.map((u) => (
                <div key={u.key} className="group relative">
                  <button
                    onClick={() =>
                      profile
                        ? update({ ...profile, undertone: u.key })
                        : update({ depth: "medium-tan", undertone: u.key })
                    }
                    aria-pressed={profile?.undertone === u.key}
                    className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium ring-1 transition ${
                      profile?.undertone === u.key
                        ? "bg-stone-900 text-white ring-stone-900"
                        : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"
                    }`}
                  >
                    {u.label}
                    <span
                      aria-hidden
                      className="flex h-4 w-4 items-center justify-center rounded-full bg-stone-200 text-[9px] font-bold text-stone-600"
                    >
                      ?
                    </span>
                  </button>
                  {/* vein / jewelry helper tooltip */}
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-52 -translate-x-1/2 rounded-lg bg-stone-900 p-2.5 text-[11px] leading-relaxed text-stone-100 opacity-0 shadow-xl transition group-hover:opacity-100 group-focus-within:opacity-100"
                  >
                    <p className="font-semibold">{u.veins}</p>
                    <p className="mt-1 text-stone-300">{u.jewelry}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => update(null)}
              className="rounded-full px-3.5 py-1.5 text-xs font-medium text-stone-500 ring-1 ring-stone-300 transition hover:ring-stone-500"
            >
              Clear profile
            </button>
            <button
              onClick={() => setOpen(false)}
              className="rounded-full bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-800"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
