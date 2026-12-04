import { NextResponse } from "next/server";

/**
 * TudungPeople catalog loader.
 *
 * Fetches real hijab listings from TudungPeople's live Shopify JSON endpoints
 * at catalog-load time, classifies fabric/cut/pattern/color from title + tags
 * with keyword rules, and returns items in the main catalog schema with
 * buy_url pointing at the exact /products/<handle> page. Falls back to a
 * static curated list when the store is unreachable (bot protection/offline).
 */

const STORE = "https://tudungpeople.com";

interface ShopifyProduct {
  id?: number;
  title?: string;
  handle?: string;
  product_type?: string;
  tags?: string[] | string;
  body_html?: string;
  variants?: { price?: string | number }[];
  price?: number | string;
  featured_image?: { url?: string } | string;
  images?: { src?: string }[] | string[];
  url?: string;
}

interface CatalogItem {
  id: string;
  name: string;
  brand: "TudungPeople";
  price_myr: number;
  fabric: string;
  cut: string;
  pattern: string;
  hex_color: string;
  image_url: string;
  redirect_url: string;
  buy_url: string;
  isCustomBrand: true;
}

const HIJAB_KEYWORDS = ["shawl", "bawal", "instant", "tudung", "khimar", "hijab"];
const EXCLUDE_KEYWORDS = ["inner", "cap", "apparel", "top", "shirt", "dress", "bag", "sock"];

function isHijabItem(p: ShopifyProduct): boolean {
  const haystack = [
    p.title ?? "",
    p.product_type ?? "",
    Array.isArray(p.tags) ? p.tags.join(" ") : (p.tags ?? ""),
    (p.body_html ?? "").replace(/<[^>]*>/g, " ").slice(0, 300),
  ]
    .join(" ")
    .toLowerCase();
  return (
    HIJAB_KEYWORDS.some((k) => haystack.includes(k)) &&
    !EXCLUDE_KEYWORDS.some((k) => haystack.includes(k))
  );
}

function parsePrice(p: ShopifyProduct): number {
  const raw = p.variants?.[0]?.price ?? p.price;
  const n = typeof raw === "number" ? raw : parseFloat(String(raw ?? ""));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n > 500 ? n / 100 : n; // cents heuristic for search/suggest payloads
}

function extractImage(p: ShopifyProduct): string {
  const fi = p.featured_image;
  let img: string | null =
    typeof fi === "string" ? fi : (fi?.url ?? null);
  if (!img && Array.isArray(p.images) && p.images.length > 0) {
    const first = p.images[0];
    img = typeof first === "string" ? first : (first?.src ?? null);
  }
  if (!img) return "";
  if (img.startsWith("//")) img = `https:${img}`;
  return img.startsWith("http") ? img : "";
}

function productUrl(p: ShopifyProduct): string {
  if (p.url) {
    return p.url.startsWith("http")
      ? p.url.split("?")[0]
      : `${STORE}${p.url.split("?")[0]}`;
  }
  return `${STORE}/products/${p.handle}`;
}

// ---------- keyword-based fabric / cut / pattern / color classification ----------

const FABRIC_RULES: { keys: string[]; fabric: string }[] = [
  { keys: ["satin silk", "satin"], fabric: "Satin Silk" },
  { keys: ["cotton voile", "voile"], fabric: "Cotton Voile" },
  { keys: ["crepe"], fabric: "Crepe" },
  { keys: ["modal"], fabric: "Modal" },
  { keys: ["jersey"], fabric: "Jersey" },
  { keys: ["chiffon"], fabric: "Chiffon" },
  { keys: ["cotton"], fabric: "Cotton Voile" },
];

const CUT_RULES: { keys: string[]; cut: string }[] = [
  { keys: ["bawal", "square"], cut: "Bawal" },
  { keys: ["instant", "instant tudung", "telekung"], cut: "Instant" },
  { keys: ["shawl"], cut: "Shawl" },
];

const COLOR_RULES: { keys: string[]; hex: string }[] = [
  { keys: ["sage", "olive"], hex: "#9CAF88" },
  { keys: ["mocha"], hex: "#967259" },
  { keys: ["dusty rose", "dusty"], hex: "#D8A7B1" },
  { keys: ["maroon"], hex: "#800000" },
  { keys: ["navy", "midnight"], hex: "#1F3A5F" },
  { keys: ["black", "charcoal", "onyx"], hex: "#1A1A1A" },
  { keys: ["white", "pearl", "ivory", "cream"], hex: "#F5F0E6" },
  { keys: ["blush", "pink", "rose"], hex: "#E8B7C8" },
  { keys: ["mauve"], hex: "#B78A9B" },
  { keys: ["mustard", "yellow"], hex: "#D9A648" },
  { keys: ["emerald", "forest", "green"], hex: "#2E4B45" },
  { keys: ["teal"], hex: "#3E7C8C" },
  { keys: ["lavender", "lilac"], hex: "#C2A5D0" },
  { keys: ["plum", "berry"], hex: "#6E3B52" },
  { keys: ["brown", "chocolate", "coffee", "latte", "mocha"], hex: "#6B4A38" },
  { keys: ["grey", "gray", "ash"], hex: "#8E8E8E" },
  { keys: ["blue", "denim", "powder"], hex: "#5B7BA8" },
  { keys: ["beige", "sand", "khaki", " champagne"], hex: "#D6C7B0" },
  { keys: ["rust", "terracotta", "brick"], hex: "#B4583C" },
  { keys: ["peach", "apricot"], hex: "#F4C6AD" },
];

function classify(title: string, tags: string): {
  fabric: string;
  cut: string;
  pattern: string;
  hex_color: string;
} {
  const hay = `${title} ${tags}`.toLowerCase();

  const fabric =
    FABRIC_RULES.find((r) => r.keys.some((k) => hay.includes(k)))?.fabric ?? "Chiffon";
  const cut =
    CUT_RULES.find((r) => r.keys.some((k) => hay.includes(k)))?.cut ?? "Shawl";
  const pattern = /print|floral|motif|patterned|zebra|batik/i.test(hay)
    ? "Printed"
    : "Plain";

  let hex_color = "#A9825C"; // neutral tan default
  for (const rule of COLOR_RULES) {
    if (rule.keys.some((k) => hay.includes(k))) {
      hex_color = rule.hex;
      break;
    }
  }

  return { fabric, cut, pattern, hex_color };
}

// ---------- static fallback for offline / bot-protected fetches ----------

const FALLBACK: CatalogItem[] = [
  {
    id: "tp-fb-1",
    name: "Chiffon Shawl in Dusty Rose",
    brand: "TudungPeople",
    price_myr: 32.0,
    fabric: "Chiffon",
    cut: "Shawl",
    pattern: "Plain",
    hex_color: "#D8A7B1",
    image_url: "https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?w=800&q=80",
    redirect_url: `${STORE}/products/chiffon-shawl`,
    buy_url: `${STORE}/products/chiffon-shawl`,
    isCustomBrand: true,
  },
  {
    id: "tp-fb-2",
    name: "Premium Cotton Bawal — Sage",
    brand: "TudungPeople",
    price_myr: 26.0,
    fabric: "Cotton Voile",
    cut: "Bawal",
    pattern: "Plain",
    hex_color: "#9CAF88",
    image_url: "https://images.unsplash.com/photo-1509631179647-0177331693ae?w=800&q=80",
    redirect_url: `${STORE}/products/cotton-bawal-sage`,
    buy_url: `${STORE}/products/cotton-bawal-sage`,
    isCustomBrand: true,
  },
  {
    id: "tp-fb-3",
    name: "Instant Tudung in Mocha",
    brand: "TudungPeople",
    price_myr: 38.0,
    fabric: "Modal",
    cut: "Instant",
    pattern: "Plain",
    hex_color: "#967259",
    image_url: "https://images.unsplash.com/photo-1608096299210-db7e38487075?w=800&q=80",
    redirect_url: `${STORE}/products/instant-tudung-mocha`,
    buy_url: `${STORE}/products/instant-tudung-mocha`,
    isCustomBrand: true,
  },
  {
    id: "tp-fb-4",
    name: "Printed Georgette Shawl — Lestari",
    brand: "TudungPeople",
    price_myr: 45.0,
    fabric: "Crepe",
    cut: "Shawl",
    pattern: "Printed",
    hex_color: "#6E3B52",
    image_url: "https://images.unsplash.com/photo-1571513722275-4b41940f54b8?w=800&q=80",
    redirect_url: `${STORE}/products/georgette-shawl-lestari`,
    buy_url: `${STORE}/products/georgette-shawl-lestari`,
    isCustomBrand: true,
  },
];

// ---------- live fetch ----------

async function fetchLive(): Promise<CatalogItem[]> {
  // 1. predictive search endpoint
  const suggestUrl = `${STORE}/search/suggest.json?q=hijab&resources[type]=product&resources[limit]=16`;
  // 2. fallbacks
  const fallbackUrls = [
    `${STORE}/collections/all/products.json?limit=24`,
    `${STORE}/products.json?limit=24`,
  ];

  let products: ShopifyProduct[] = [];

  for (const url of [suggestUrl, ...fallbackUrls]) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const list: ShopifyProduct[] =
        Array.isArray(data?.resources?.results?.products)
          ? data.resources.results.products
          : Array.isArray(data?.products)
            ? data.products
            : [];
      if (list.length > 0) {
        products = list;
        break;
      }
    } catch {
      // try next endpoint
    }
  }

  const hijabs = products.filter(isHijabItem).slice(0, 16);
  if (hijabs.length === 0) return [];

  return hijabs.map((p, i) => {
    const title = p.title ?? `TudungPeople Product ${i + 1}`;
    const tags = Array.isArray(p.tags) ? p.tags.join(" ") : (p.tags ?? "");
    const cls = classify(title, tags);
    const url = productUrl(p);
    return {
      id: `tp-${(p.id ?? p.handle ?? i).toString().slice(0, 20)}`,
      name: title,
      brand: "TudungPeople" as const,
      price_myr: parsePrice(p),
      fabric: cls.fabric,
      cut: cls.cut,
      pattern: cls.pattern,
      hex_color: cls.hex_color,
      image_url: extractImage(p),
      redirect_url: url,
      buy_url: url,
      isCustomBrand: true as const,
    };
  });
}

export async function GET() {
  let items: CatalogItem[] = [];
  let source: "live" | "fallback" = "fallback";

  try {
    items = await fetchLive();
    if (items.length > 0) source = "live";
  } catch (err) {
    console.error("[tudungpeople] live fetch failed:", err);
  }

  if (items.length === 0) items = FALLBACK;

  return NextResponse.json({ items, source, count: items.length });
}
