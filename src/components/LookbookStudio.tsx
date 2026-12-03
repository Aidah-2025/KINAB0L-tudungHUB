"use client";

import type { Hijab } from "@/lib/types";
import { useMemo, useState } from "react";

export const OUTFIT_PRESETS = [
  { label: "Champagne Satin Baju Kurung", hex: "#E7D8C0", silhouette: "kurung" },
  { label: "Sage Green Kebaya Moden", hex: "#9CAF88", silhouette: "kebaya" },
  { label: "Casual Cream Linen Set", hex: "#F1EADD", silhouette: "linen" },
  { label: "Navy Office Blazer & Palazzo", hex: "#2B3A55", silhouette: "blazer" },
] as const;

export type Silhouette = (typeof OUTFIT_PRESETS)[number]["silhouette"];

export interface GarmentItem {
  label?: string;
  searchQuery?: string;
  colorHex?: string;
  imageUrl?: string | null;
}

export interface StyleResponse {
  styleMatchScore: number;
  drapingGuide: string[];
  colorHarmonyNote: string;
  completeLookSummary: string;
  topItem?: GarmentItem | null;
  bottomItem?: GarmentItem | null;
}

/** Parse "#RRGGBB" into 0-1 floats for HSL conversion. */
function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace("#", "");
  const num = parseInt(
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean,
    16
  );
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

function shade(hex: string, lDelta: number, sScale = 1): string {
  const { h, s, l } = hexToHsl(hex);
  const newS = Math.min(1, s * sScale);
  const newL = Math.min(1, Math.max(0, l + lDelta));
  return `hsl(${h.toFixed(1)} ${(newS * 100).toFixed(1)}% ${(newL * 100).toFixed(1)}%)`;
}

function silhouetteFromLabel(label: string, fallback: Silhouette): Silhouette {
  const s = label.toLowerCase();
  if (s.includes("kurung")) return "kurung";
  if (s.includes("kebaya")) return "kebaya";
  if (s.includes("linen") || s.includes("co-ord") || s.includes("casual")) return "linen";
  if (s.includes("blazer") || s.includes("office") || s.includes("palazzo")) return "blazer";
  return fallback;
}

/** Fabric texture metadata per outfit family. */
const OUTFIT_TEXTURES: Record<Silhouette, { name: string; texture: "satin" | "linen" | "crepe" | "wool" }> = {
  kurung: { name: "Baju Kurung", texture: "satin" },
  kebaya: { name: "Kebaya Moden", texture: "crepe" },
  linen: { name: "Linen Set", texture: "linen" },
  blazer: { name: "Blazer & Palazzo", texture: "wool" },
};

/** Parse keywords from ILMU's completeLookSummary to pick featured accessories. */
function accessoryHints(summary: string) {
  const s = summary.toLowerCase();
  return {
    bangles: s.includes("bangle") || s.includes("bracelet") || s.includes("gold"),
    earrings: s.includes("earring") || s.includes("stud") || s.includes("pearl"),
    mules: s.includes("mule") || s.includes("flat") || s.includes("heel") || s.includes("shoe"),
  };
}

function BagShape({ tone, toneDeep }: { tone: string; toneDeep: string }) {
  return (
    <>
      <path d="M40 88 Q58 62 96 62 Q134 62 152 88 L158 132 Q158 146 144 146 L48 146 Q34 146 34 132 Z" fill={tone} />
      <path d="M40 88 Q58 62 96 62 Q134 62 152 88" fill="none" stroke={toneDeep} strokeWidth="4" />
      <path d="M72 62 Q96 34 120 62" fill="none" stroke={toneDeep} strokeWidth="5" strokeLinecap="round" />
      <path d="M48 96 L144 96 L144 118 Q96 126 48 118 Z" fill={toneDeep} opacity="0.5" />
      <rect x="88" y="112" width="16" height="10" rx="2" fill="#C9A227" />
      <path d="M40 134 L152 134" stroke={toneDeep} strokeWidth="2" opacity="0.4" />
    </>
  );
}

function Bangles({ gold, goldDeep }: { gold: string; goldDeep: string }) {
  return (
    <>
      <ellipse cx="60" cy="60" rx="30" ry="12" fill="none" stroke={gold} strokeWidth="7" />
      <ellipse cx="60" cy="60" rx="30" ry="12" fill="none" stroke={goldDeep} strokeWidth="1.5" opacity="0.6" />
      <ellipse cx="60" cy="84" rx="26" ry="10" fill="none" stroke={goldDeep} strokeWidth="6" />
      <ellipse cx="60" cy="84" rx="26" ry="10" fill="none" stroke={gold} strokeWidth="1.5" opacity="0.7" />
    </>
  );
}

function Earrings({ gold, pearl }: { gold: string; pearl: string }) {
  return (
    <>
      <circle cx="44" cy="46" r="7" fill="none" stroke={gold} strokeWidth="2.5" />
      <circle cx="44" cy="60" r="4.5" fill={pearl} stroke={gold} strokeWidth="1" />
      <circle cx="76" cy="46" r="7" fill="none" stroke={gold} strokeWidth="2.5" />
      <circle cx="76" cy="60" r="4.5" fill={pearl} stroke={gold} strokeWidth="1" />
    </>
  );
}

function Mules({ tone, toneDeep }: { tone: string; toneDeep: string }) {
  return (
    <>
      <g>
        <path d="M22 66 Q24 52 40 52 L52 52 Q58 52 58 60 L58 70 L22 70 Z" fill={tone} />
        <path d="M22 70 L58 70 L60 78 Q40 82 20 78 Z" fill={toneDeep} />
        <path d="M40 52 L40 44 Q48 44 48 50" fill="none" stroke={toneDeep} strokeWidth="3" />
      </g>
      <g transform="translate(46 8) scale(-0.92 0.92)">
        <path d="M22 66 Q24 52 40 52 L52 52 Q58 52 58 60 L58 70 L22 70 Z" fill={tone} />
        <path d="M22 70 L58 70 L60 78 Q40 82 20 78 Z" fill={toneDeep} />
      </g>
    </>
  );
}

/**
 * Faceless ghost-mannequin hijab drape cutout: a sculpted tudung shape with an
 * empty face opening, soft fabric folds, and a distinct silhouette per cut —
 * crisp folded triangle for Bawal, flowing side-drape for Shawl. Zero face,
 * zero skin, zero photo tiling: filled only with the hijab's exact hex_color
 * and a satin/chiffon sheen.
 */
function HijabDrape({ hijab }: { hijab: Hijab }) {
  const c = hijab.hex_color;
  const light = shade(c, 0.14, 0.8);
  const deep = shade(c, -0.13);
  const deeper = shade(c, -0.24);
  const isBawal = hijab.cut === "Bawal";

  return (
    <g filter="url(#pieceShadow)">
      {isBawal ? (
        /* Bawal: sculpted head wrap falling into a crisp folded triangle front */
        <>
          {/* head dome */}
          <path d="M300 96 C 258 96 246 138 252 172 C 256 196 264 206 264 218 L336 218 C 336 206 344 196 348 172 C 354 138 342 96 300 96 Z" fill={`url(#hijabDrapeGrad)`} />
          {/* crisp folded triangle front panel hanging below the chin line */}
          <path d="M264 214 L300 296 L336 214 Z" fill={c} />
          <path d="M264 214 L300 296 L336 214" fill="none" stroke={deep} strokeWidth="2.4" />
          {/* second fold crease */}
          <path d="M276 212 L300 272 L324 212" fill="none" stroke={deeper} strokeWidth="1.6" opacity="0.7" />
          {/* side panels sweeping down, fully covering neck/chest area of the cutout */}
          <path d="M264 210 C 250 232 242 258 240 284 L282 268 C 278 246 276 228 276 214 Z" fill={deep} />
          <path d="M336 210 C 350 232 358 258 360 284 L318 268 C 322 246 324 228 324 214 Z" fill={deep} />
          {/* fabric folds */}
          <path d="M286 116 C 278 140 278 166 286 192" stroke={deeper} strokeWidth="1.8" fill="none" opacity="0.55" />
          <path d="M314 116 C 322 140 322 166 314 192" stroke={deeper} strokeWidth="1.8" fill="none" opacity="0.55" />
          {/* satin sheen */}
          <path d="M290 106 C 282 128 282 154 290 178" stroke={light} strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.85" />
        </>
      ) : (
        /* Shawl: head wrap with long flowing side-drape panels */
        <>
          <path d="M300 96 C 258 96 246 138 252 172 C 256 196 264 206 264 218 L336 218 C 336 206 344 196 348 172 C 354 138 342 96 300 96 Z" fill={`url(#hijabDrapeGrad)`} />
          {/* long left drape sweeping down over the chest */}
          <path d="M264 212 C 244 240 232 282 230 324 C 229 344 236 356 248 358 L296 330 C 282 310 274 282 274 250 L274 216 Z" fill={deep} />
          {/* long right drape, layered over the left */}
          <path d="M336 212 C 356 240 368 286 370 330 C 371 352 362 364 348 364 L296 332 C 312 312 320 284 318 250 L318 216 Z" fill={c} />
          {/* flowing fold lines */}
          <path d="M280 224 C 268 258 264 296 268 336" stroke={deeper} strokeWidth="1.8" fill="none" opacity="0.6" />
          <path d="M322 224 C 336 260 342 300 340 340" stroke={deeper} strokeWidth="1.8" fill="none" opacity="0.6" />
          <path d="M300 228 C 296 268 296 308 302 344" stroke={light} strokeWidth="1.4" fill="none" opacity="0.5" />
          {/* chiffon sheen */}
          <path d="M290 106 C 282 128 282 154 290 178" stroke={light} strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.85" />
          {/* loose pin */}
          <circle cx="322" cy="262" r="2.6" fill="#C9A227" />
          <path d="M322 262 L332 272" stroke="#C9A227" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {/* subtle warm studio shadow along the inner drape edge */}
      <path d="M264 218 C 280 232 320 232 336 218" stroke={deeper} strokeWidth="3" fill="none" opacity="0.35" />
    </g>
  );
}

/**
 * Polyvore-style white-bordered studio cutout card showing a real garment
 * photo (from ILMU + Openverse/Wikimedia) with its label underneath.
 * Falls back to a tailored vector silhouette when the photo fails to load.
 */
function GarmentCard({
  x,
  y,
  w,
  h,
  imageUrl,
  label,
  colorHex,
  fallback,
  rotation,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  imageUrl?: string | null;
  label: string;
  colorHex: string;
  fallback: React.ReactNode;
  rotation: number;
}) {
  const [failed, setFailed] = useState(false);
  const showPhoto = imageUrl && !failed;
  const pad = 10;

  return (
    <g filter="url(#pieceShadow)" transform={`rotate(${rotation} ${x + w / 2} ${y + h / 2})`}>
      <rect x={x} y={y} width={w} height={h} rx="12" fill="#ffffff" />
      {/* photo region */}
      <g clipPath={`url(#clip-${x}-${y})`}>
        <clipPath id={`clip-${x}-${y}`}>
          <rect x={x + pad} y={y + pad} width={w - pad * 2} height={h - pad * 2} rx="8" />
        </clipPath>
        {showPhoto && (
          <image
            href={imageUrl}
            x={x + pad}
            y={y + pad}
            width={w - pad * 2}
            height={h - pad * 2}
            preserveAspectRatio="xMidYMid slice"
            onError={() => setFailed(true)}
          />
        )}
        {!showPhoto && (
          <g transform={`translate(${x + pad} ${y + pad})`}>
            <rect width={w - pad * 2} height={h - pad * 2} rx="8" fill={shade(colorHex, 0.24, 0.55)} />
            {fallback}
          </g>
        )}
      </g>
      {/* label strip inside the card, below the photo */}
      <text x={x + w / 2} y={y + h - 10} textAnchor="middle" fontSize="13" fontWeight="700" fill="#57534e" fontFamily="system-ui">
        {label.length > 30 ? label.slice(0, 28) + "…" : label}
      </text>
    </g>
  );
}

/** Vector fallback: tailored long-sleeved high-neck blouse silhouette. */
function VectorTopFallback({ colorHex, silhouette }: { colorHex: string; silhouette: Silhouette }) {
  const deep = shade(colorHex, -0.14);
  return (
    <g transform="translate(8 4)">
      <path d="M60 34 L92 24 L110 34 L128 24 L160 34 L156 96 Q110 106 64 96 Z" fill={colorHex} />
      <path d="M60 34 L46 40 L38 96 L56 92 L64 58 Z" fill={deep} />
      <path d="M160 34 L174 40 L182 96 L164 92 L156 58 Z" fill={deep} />
      <path d="M92 24 L110 34 L128 24 L126 30 L110 42 L94 30 Z" fill={deep} />
      {silhouette === "blazer" ? (
        <path d="M110 34 L98 38 L106 94 L114 94 Z M110 34 L122 38 L114 94 L106 94 Z" fill={deep} opacity="0.8" />
      ) : (
        <>
          <circle cx="110" cy="48" r="2.4" fill={deep} />
          <circle cx="110" cy="64" r="2.4" fill={deep} />
          <circle cx="110" cy="80" r="2.4" fill={deep} />
        </>
      )}
    </g>
  );
}

/** Vector fallback: maxi skirt or palazzo trousers silhouette. */
function VectorBottomFallback({ colorHex, silhouette }: { colorHex: string; silhouette: Silhouette }) {
  const deep = shade(colorHex, -0.14);
  if (silhouette === "blazer") {
    return (
      <g transform="translate(8 4)">
        <path d="M80 30 L140 30 L148 148 L116 148 L112 78 L108 148 L72 148 Z" fill={colorHex} />
        <path d="M80 30 L140 30 L139 44 L81 44 Z" fill={deep} />
        <path d="M112 78 L114 148 L116 148 L114 78 Z" fill="#00000030" />
      </g>
    );
  }
  return (
    <g transform="translate(8 4)">
      <path d="M86 30 L134 30 L152 148 L68 148 Z" fill={colorHex} />
      <path d="M86 30 L134 30 L135 44 L85 44 Z" fill={deep} />
      <path d="M100 44 L94 148 M120 44 L126 148" stroke={deep} strokeWidth="1.8" opacity="0.5" fill="none" />
    </g>
  );
}

/**
 * Pinterest / Polyvore-style modest outfit flat-lay collage on a light-grey
 * studio canvas: exact catalog hijab (faceless drape, top-right) with its
 * thumbnail card, real web-fetched garment photos (top + bottom), structured
 * bag (center), and accessories reflecting ILMU's advice.
 */
function FlatLayBoard({
  hijab,
  silhouette,
  outfitHex,
  style,
}: {
  hijab: Hijab;
  silhouette: Silhouette;
  outfitHex: string;
  style: StyleResponse | null;
}) {
  const hints = useMemo(
    () => accessoryHints(style?.completeLookSummary ?? ""),
    [style?.completeLookSummary]
  );

  const c = hijab.hex_color;
  const hijabLight = shade(c, 0.14, 0.8);
  const hijabDeep = shade(c, -0.13);
  const outfitDeep = shade(outfitHex, -0.12);
  const outfitLight = shade(outfitHex, 0.1, 0.9);
  const bagTone = shade(outfitHex, -0.22, 0.85);
  const bagDeep = shade(outfitHex, -0.34, 0.8);
  const gold = "#C9A227";
  const goldDeep = "#8f6f14";
  const pearl = "#F4EDE1";

  const isPrinted = hijab.pattern === "Printed";
  const texture = OUTFIT_TEXTURES[silhouette].texture;

  const topItem = style?.topItem;
  const bottomItem = style?.bottomItem;
  const topLabel = topItem?.label || `${OUTFIT_TEXTURES[silhouette].name} — Top`;
  const bottomLabel =
    bottomItem?.label ||
    (silhouette === "blazer" ? "Wide-Leg Palazzo" : silhouette === "kurung" ? "Kain Baju Kurung" : "Full-Length Maxi");
  const topHex = /^#[0-9a-f]{6}$/i.test(topItem?.colorHex ?? "") ? topItem!.colorHex! : outfitHex;
  const bottomHex = /^#[0-9a-f]{6}$/i.test(bottomItem?.colorHex ?? "") ? bottomItem!.colorHex! : outfitHex;

  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-[#EFEFEF] ring-1 ring-stone-200">
      <svg
        viewBox="0 0 600 800"
        className="h-full w-full"
        role="img"
        aria-label="Modest outfit flat-lay moodboard"
      >
        <defs>
          <filter id="pieceShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="7" stdDeviation="9" floodColor="#5a5044" floodOpacity="0.28" />
          </filter>
          <filter id="softShadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#5a5044" floodOpacity="0.22" />
          </filter>

          <linearGradient id="satinSheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.5" />
            <stop offset="0.35" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="0.6" stopColor="#000000" stopOpacity="0.06" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.28" />
          </linearGradient>
          <pattern id="linenWeave" width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill="none" />
            <path d="M0 5 H10 M5 0 V10" stroke="#00000012" strokeWidth="1.6" />
          </pattern>
          <pattern id="woolTwill" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="12" height="12" fill="none" />
            <rect width="6" height="12" fill="#ffffff14" />
          </pattern>
          <pattern id="crepeGrain" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="none" />
            <circle cx="2" cy="3" r="0.7" fill="#00000010" />
            <circle cx="6" cy="6" r="0.7" fill="#ffffff18" />
          </pattern>

          <linearGradient id="hijabDrapeGrad" x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor={hijabLight} />
            <stop offset="0.55" stopColor={c} />
            <stop offset="1" stopColor={hijabDeep} />
          </linearGradient>
        </defs>

        {/* ===== canvas ===== */}
        <rect width="600" height="800" fill="#EFEFEF" />
        <rect width="600" height="800" fill="#ffffff" opacity="0.25" />

        {/* ===== header strip: caption left, on its own line ===== */}
        <text x="26" y="42" fontSize="17" fontWeight="700" letterSpacing="3" fill="#78716c" fontFamily="system-ui">
          MODEST OUTFIT FLAT-LAY
        </text>
        <text x="26" y="62" fontSize="12" fill="#a8a29e" fontFamily="system-ui">
          {hijab.brand} · {hijab.name}
        </text>

        {/* ===== TOP-LEFT: garment top card (real photo or vector fallback) ===== */}
        <GarmentCard
          x={40}
          y={96}
          w={230}
          h={210}
          imageUrl={topItem?.imageUrl}
          label={topLabel}
          colorHex={topHex}
          fallback={<VectorTopFallback colorHex={topHex} silhouette={silhouette} />}
          rotation={-3}
        />

        {/* ===== TOP-RIGHT: faceless hijab drape + Exact Catalog Hijab card ===== */}
        <g transform="translate(158 44)">
          <HijabDrape hijab={hijab} />
          {isPrinted && (
            <g fill="none" stroke={hijabLight} strokeWidth="1.6" opacity="0.9">
              <circle cx="278" cy="136" r="5" fill={hijabLight} stroke="none" />
              <circle cx="322" cy="160" r="4" fill={hijabLight} stroke="none" />
              <path d="M296 246 q6 -7 12 0 q-6 7 -12 0" />
              <circle cx="330" cy="286" r="4.5" fill={hijabLight} stroke="none" />
            </g>
          )}
        </g>

        {/* single "Exact Catalog Hijab" thumbnail card tucked below the drape */}
        <g filter="url(#softShadow)">
          <rect x="404" y="368" width="164" height="76" rx="10" fill="#ffffff" />
          <image
            href={hijab.image_url}
            x="414"
            y="378"
            width="56"
            height="56"
            preserveAspectRatio="xMidYMid slice"
          />
          <rect x="414" y="378" width="56" height="56" rx="8" fill="none" stroke={c} strokeWidth="3" />
          <text x="480" y="402" fontSize="12" fontWeight="700" fill="#57534e" fontFamily="system-ui">Exact Catalog</text>
          <text x="480" y="418" fontSize="12" fontWeight="700" fill="#57534e" fontFamily="system-ui">Hijab</text>
          <text x="480" y="434" fontSize="10" fill="#a8a29e" fontFamily="system-ui">{hijab.brand} · {c.toUpperCase()}</text>
        </g>

        {/* ===== BOTTOM-LEFT: gold bangles ===== */}
        {hints.bangles && (
          <g filter="url(#softShadow)" transform="rotate(6 130 480)">
            <g transform="translate(66 428)">
              <Bangles gold={gold} goldDeep={goldDeep} />
            </g>
            <text x="130" y="546" textAnchor="middle" fontSize="13" fontWeight="600" fill="#8a8177" fontFamily="system-ui">Gold Bangles</text>
          </g>
        )}

        {/* ===== MIDDLE-LEFT: minimalist earrings ===== */}
        {hints.earrings && (
          <g filter="url(#softShadow)" transform="rotate(-5 140 360)">
            <g transform="translate(80 316)">
              <Earrings gold={gold} pearl={pearl} />
            </g>
            <text x="140" y="408" textAnchor="middle" fontSize="13" fontWeight="600" fill="#8a8177" fontFamily="system-ui">Earrings</text>
          </g>
        )}

        {/* ===== CENTER: structured handbag in complementary tone ===== */}
        <g filter="url(#pieceShadow)" transform="rotate(-2 300 520)">
          <g transform="translate(212 428) scale(1.12)">
            <BagShape tone={bagTone} toneDeep={bagDeep} />
            {texture === "satin" && <path d="M40 88 Q58 62 96 62 Q134 62 152 88 L158 132 Q158 146 144 146 L48 146 Q34 146 34 132 Z" fill="url(#satinSheen)" opacity="0.6" />}
            {texture === "linen" && <path d="M40 88 Q58 62 96 62 Q134 62 152 88 L158 132 Q158 146 144 146 L48 146 Q34 146 34 132 Z" fill="url(#linenWeave)" opacity="0.7" />}
          </g>
        </g>
        {/* bag label on its own layer, guaranteed above everything */}
        <text x="300" y="624" textAnchor="middle" fontSize="14" fontWeight="600" fill="#8a8177" fontFamily="system-ui" paintOrder="stroke" stroke="#EFEFEF" strokeWidth="6">
          Structured Bag — Complementary Tone
        </text>

        {/* ===== BOTTOM-RIGHT: garment bottom card (real photo or vector fallback) ===== */}
        <GarmentCard
          x={330}
          y={620}
          w={230}
          h={148}
          imageUrl={bottomItem?.imageUrl}
          label={bottomLabel}
          colorHex={bottomHex}
          fallback={<VectorBottomFallback colorHex={bottomHex} silhouette={silhouette} />}
          rotation={2}
        />

        {/* ===== LOWER-LEFT: modest flat mules ===== */}
        {hints.mules && (
          <g filter="url(#softShadow)" transform="rotate(-4 140 700)">
            <g transform="translate(70 636) scale(1.1)">
              <Mules tone={bagTone} toneDeep={bagDeep} />
            </g>
            <text x="140" y="756" textAnchor="middle" fontSize="13" fontWeight="600" fill="#8a8177" fontFamily="system-ui">Modest Mules</text>
          </g>
        )}
      </svg>

      {/* "Editorial Studio Preview" pill — opposite end from the caption */}
      <span className="absolute right-2 top-2 z-20 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold text-white">
        ✨ Editorial Studio Preview
      </span>
    </div>
  );
}

export default function LookbookStudio({
  hijab,
  outfitLabel,
  style,
}: {
  hijab: Hijab;
  outfitLabel: string;
  style: StyleResponse | null;
}) {
  const preset = OUTFIT_PRESETS.find((p) => p.label === outfitLabel);
  const silhouette = preset
    ? preset.silhouette
    : silhouetteFromLabel(outfitLabel, "linen");
  const outfitHex = preset?.hex ?? "#C9B8A8";

  return (
    <div className="relative space-y-3">
      <FlatLayBoard
        hijab={hijab}
        silhouette={silhouette}
        outfitHex={outfitHex}
        style={style}
      />
    </div>
  );
}
