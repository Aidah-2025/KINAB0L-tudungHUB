/**
 * Skin tone & undertone color theory engine.
 * Scores how well a hijab's hex color flatters a Malaysian skin depth +
 * undertone using client-side HSL rules.
 */

export type SkinDepth = "fair" | "light-medium" | "medium-tan" | "deep";
export type Undertone = "warm" | "cool" | "neutral";

export interface SkinProfile {
  depth: SkinDepth;
  undertone: Undertone;
}

export const SKIN_DEPTHS: {
  key: SkinDepth;
  label: string;
  malay: string;
  swatch: string;
}[] = [
  { key: "fair", label: "Fair", malay: "Cerah", swatch: "#F3DCc8" },
  { key: "light-medium", label: "Light-Medium", malay: "Kuning Langsat", swatch: "#EDCB9E" },
  { key: "medium-tan", label: "Medium-Tan", malay: "Sawo Matang", swatch: "#C99862" },
  { key: "deep", label: "Deep", malay: "Gelap Manis", swatch: "#7B4E2E" },
];

export const UNDERTONES: {
  key: Undertone;
  label: string;
  veins: string;
  jewelry: string;
}[] = [
  {
    key: "warm",
    label: "Warm",
    veins: "Veins look greenish outdoors; you tan easily",
    jewelry: "Gold jewelry flatters you most",
  },
  {
    key: "cool",
    label: "Cool",
    veins: "Veins look blue/purple; you burn before tanning",
    jewelry: "Silver & platinum flatter you most",
  },
  {
    key: "neutral",
    label: "Neutral",
    veins: "Veins look blue-green, hard to tell",
    jewelry: "Both gold and silver suit you",
  },
];

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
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

/** Warm-hue zones: terracotta/rust (0-40), olive/sage/mustard (55-95), warm maroon (345-360). */
function isWarmHue(h: number): boolean {
  return h < 40 || (h >= 55 && h < 95) || h >= 345;
}
/** Cool-hue zones: berry/plum/mauve (285-345), powder/navy/emerald blues (195-285). */
function isCoolHue(h: number): boolean {
  return (h >= 195 && h < 285) || (h >= 285 && h < 345);
}

/**
 * Score a hijab hex (0-100) for how flattering it is on the given profile.
 * 100 = exceptional glow; <50 = may wash the wearer out.
 */
export function colorTheoryScore(
  hex: string,
  profile: SkinProfile
): number {
  const { h, s, l } = hexToHsl(hex);
  const depthL = { fair: 0.86, "light-medium": 0.74, "medium-tan": 0.6, deep: 0.4 }[
    profile.depth
  ];

  let score = 62; // sane neutral baseline

  // ---------- undertone hue preferences ----------
  const warmBoost =
    (isWarmHue(h) && s >= 0.15) ||
    (s < 0.15 && l > 0.7 && l < 0.92); // cream/latte neutrals
  const coolBoost =
    (isCoolHue(h) && s >= 0.15) ||
    (s < 0.18 && l > 0.85); // crisp ivory

  if (profile.undertone === "warm") {
    if (warmBoost) score += 18;
    // icy grey-blue or stark neon penalty
    if ((h >= 200 && h < 260 && s > 0.3 && l > 0.6) || (s > 0.75 && l > 0.55 && h >= 40 && h < 130))
      score -= 20;
  } else if (profile.undertone === "cool") {
    if (coolBoost) score += 18;
    // harsh orange/yellow penalty
    if (h >= 25 && h < 75 && s > 0.45 && l > 0.4) score -= 20;
  } else {
    // neutral undertone: balanced boost across both palettes
    if (warmBoost) score += 9;
    if (coolBoost) score += 9;
  }

  // ---------- depth contrast ----------
  // flattering contrast = distance between hijab lightness and skin depth lightness
  const contrast = Math.abs(l - depthL);
  const idealContrast = 0.3;
  score += Math.round((1 - Math.abs(contrast - idealContrast) / 0.55) * 14);

  // too-close-to-skin shades wash out
  if (contrast < 0.1) score -= 16;

  // ---------- saturation sanity ----------
  if (s > 0.85) score -= 6; // neon overkill on every depth
  if (profile.depth === "deep" && s > 0.45 && l > 0.25 && l < 0.75) score += 6; // rich jewel tones glow
  if (profile.depth === "fair" && l < 0.3 && s > 0.3) score += 6; // rich shades frame fair skin
  if (profile.depth === "medium-tan" && h >= 20 && h < 70 && s >= 0.3 && s <= 0.6)
    score += 6; // earthy terracotta/latte harmony

  return Math.max(5, Math.min(100, score));
}

/** Short, human-readable verdict used in the comparison table and pills. */
export function colorTheoryVerdict(
  hex: string,
  profile: SkinProfile
): { label: string; glow: boolean } {
  const score = colorTheoryScore(hex, profile);
  const depth = SKIN_DEPTHS.find((d) => d.key === profile.depth)!;
  const { h, s } = hexToHsl(hex);
  const warmFamily = isWarmHue(h) && s >= 0.15;
  const coolFamily = isCoolHue(h) && s >= 0.15;

  if (score >= 72) {
    const verb =
      profile.undertone === "warm"
        ? "Brightens warm"
        : profile.undertone === "cool"
          ? "Complements cool"
          : "Balances";
    return { label: `${verb} ${depth.label} (${depth.malay})`, glow: true };
  }
  if (score >= 55) {
    return { label: `Lovely on ${depth.label} (${depth.malay})`, glow: true };
  }
  if (score < 45) {
    const reason =
      profile.undertone === "warm" && coolFamily
        ? "cool shade may wash out warm undertones"
        : profile.undertone === "cool" && warmFamily
          ? "warm shade may overpower cool undertones"
          : contrastWashReason(hex, profile);
    return { label: `May wash out ${depth.label} — ${reason}`, glow: false };
  }
  return { label: `Neutral on ${depth.label} (${depth.malay})`, glow: false };
}

function contrastWashReason(hex: string, profile: SkinProfile): string {
  const { l } = hexToHsl(hex);
  const depthL = { fair: 0.86, "light-medium": 0.74, "medium-tan": 0.6, deep: 0.4 }[
    profile.depth
  ];
  if (Math.abs(l - depthL) < 0.12)
    return "too close to your skin depth";
  return "lacks contrast for your depth";
}

export const STORAGE_KEY = "tudunghub.skinProfile";
