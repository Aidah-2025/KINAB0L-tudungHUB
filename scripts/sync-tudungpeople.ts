/**
 * One-time TudungPeople catalog sync.
 *
 * Fetches https://tudungpeople.com/products.json?limit=50, filters for real
 * hijab products, enriches fabric/cut/pattern/hex_color via the ILMU API,
 * and writes the results permanently into src/data/hijabs.json (replacing
 * any older TudungPeople entries, keeping every other brand untouched).
 *
 * Usage:  node --env-file=.env.local scripts/sync-tudungpeople.mjs
 *         (or: npx tsx scripts/sync-tudungpeople.ts)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const STORE = "https://tudungpeople.com";
const JSON_PATH = resolve(process.cwd(), "src/data/hijabs.json");
const LIMIT = 50;

const HIJAB_KEYWORDS = ["shawl", "bawal", "instant", "tudung", "khimar", "hijab"];
const EXCLUDE_KEYWORDS = ["inner", "cap", "pin", "apparel", "top", "shirt", "dress", "bag", "sock", "brooch"];

interface ShopifyProduct {
  id?: number;
  title?: string;
  handle?: string;
  product_type?: string;
  tags?: string[] | string;
  body_html?: string;
  variants?: { price?: string | number }[];
  price?: number | string;
  images?: { src?: string }[] | string[];
  featured_image?: { url?: string } | string;
}

interface Hijab {
  id: string;
  brand: string;
  name: string;
  price_myr: number;
  fabric: string;
  cut: string;
  pattern: string;
  hex_color: string;
  image_url: string;
  redirect_url: string;
  buy_url?: string;
  isCustomBrand?: boolean;
}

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
  return n > 500 ? n / 100 : n; // cents heuristic
}

function extractImage(p: ShopifyProduct): string {
  let img: string | null = null;
  const images = Array.isArray(p.images) ? p.images : [];
  if (images.length > 0) {
    const first = images[0];
    img = typeof first === "string" ? first : (first?.src ?? null);
  }
  if (!img) {
    const fi = p.featured_image;
    img = typeof fi === "string" ? fi : (fi?.url ?? null);
  }
  if (!img) return "";
  if (img.startsWith("//")) img = `https:${img}`;
  return img.startsWith("http") ? img : "";
}

async function main() {
  const apiKey = process.env.ILMU_API_KEY;
  if (!apiKey) {
    console.error("ILMU_API_KEY missing — set it in .env.local");
    process.exit(1);
  }

  // ---------- 1. fetch live products ----------
  console.log(`Fetching ${STORE}/products.json?limit=${LIMIT} …`);
  const res = await fetch(`${STORE}/products.json?limit=${LIMIT}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    console.error(`Fetch failed: HTTP ${res.status} — store may be bot-protected.`);
    process.exit(1);
  }
  const data = await res.json();
  const products: ShopifyProduct[] = Array.isArray(data?.products) ? data.products : [];
  console.log(`Received ${products.length} products.`);

  const hijabs = products.filter(isHijabItem).slice(0, LIMIT);
  console.log(`${hijabs.length} after hijab filtering.`);
  if (hijabs.length === 0) {
    console.error("No hijab products found — aborting without changes.");
    process.exit(1);
  }

  // ---------- 2. ILMU enrichment ----------
  const baseUrl = (process.env.ILMU_BASE_URL || "https://api.ilmu.ai/v1")
    .trim()
    .replace(/\/+$/, "");
  const endpoint = baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : /\/v\d+$/.test(baseUrl)
      ? `${baseUrl}/chat/completions`
      : `${baseUrl}/v1/chat/completions`;
  const model = process.env.ILMU_MODEL || "ilmu-glm-5.3-flash";

  const listing = hijabs
    .map((p, i) => {
      const tags = Array.isArray(p.tags) ? p.tags.join(",") : (p.tags ?? "");
      const snippet = (p.body_html ?? "").replace(/<[^>]*>/g, " ").slice(0, 160);
      return `${i}: title="${p.title ?? ""}" | type=${p.product_type ?? ""} | tags=${tags} | snippet=${snippet}`;
    })
    .join("\n");

  const systemPrompt =
    "You are a Malaysian modest-fashion catalog classifier. Respond with ONLY valid JSON (no markdown fences): " +
    '{"items":[{"index":number,"fabric":string,"cut":string,"pattern":string,"hex_color":string}]}. ' +
    'fabric must be exactly one of: "Chiffon", "Satin Silk", "Cotton Voile", "Crepe", "Modal", "Jersey". ' +
    'cut must be exactly one of: "Shawl", "Bawal", "Instant". ' +
    'pattern must be "Printed" or "Plain" (inferred from title/tags like "printed", "floral", "motif"). ' +
    'hex_color must be an accurate 6-digit hex code matching the exact shade named in the product title/tags/variant. ' +
    'Shade examples: Soft Beige="#E5DEC9", Sand="#D8CCB8", Dark Brown="#5C4033", Pink="#E6B8C2", Admiral="#4A607A", Black="#1C1C1C", Sage="#9CAF88", Mocha="#967259", Maroon="#800000", Dusty Rose="#D8A7B1". ' +
    "If no shade is named, infer from any color words present; default to #A9825C.";

  console.log(`Enriching ${hijabs.length} items via ILMU (${model}) …`);
  let enriched: { fabric: string; cut: string; pattern: string; hex_color: string }[];
  try {
    const iRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `Classify these ${hijabs.length} hijab products:\n${listing}`,
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!iRes.ok) throw new Error(`HTTP ${iRes.status}: ${(await iRes.text()).slice(0, 200)}`);
    const iData = await iRes.json();
    const content: string = iData?.choices?.[0]?.message?.content ?? "";
    const parsed = JSON.parse(content.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    const byIndex: Record<number, Record<string, string>> = {};
    for (const it of parsed?.items ?? []) {
      if (typeof it?.index === "number") byIndex[it.index] = it;
    }
    const FABRICS = ["Chiffon", "Satin Silk", "Cotton Voile", "Crepe", "Modal", "Jersey"];
    const CUTS = ["Shawl", "Bawal", "Instant"];
    enriched = hijabs.map((_, i) => {
      const it = byIndex[i] ?? {};
      const fabric =
        FABRICS.find((f) => f.toLowerCase() === String(it.fabric ?? "").toLowerCase()) ?? "Chiffon";
      const cut = CUTS.find((c) => c.toLowerCase() === String(it.cut ?? "").toLowerCase()) ?? "Shawl";
      const pattern = /print/i.test(String(it.pattern)) ? "Printed" : "Plain";
      const hex = /^#[0-9a-fA-F]{6}$/.test(String(it.hex_color ?? ""))
        ? it.hex_color.toUpperCase()
        : "#A9825C";
      return { fabric, cut, pattern, hex_color: hex };
    });
    console.log("ILMU enrichment OK.");
  } catch (err) {
    console.error("ILMU enrichment failed:", err);
    console.error("Aborting without writing — fix ILMU access and re-run.");
    process.exit(1);
  }

  // ---------- 3. build catalog items ----------
  const items: Hijab[] = hijabs.map((p, i) => {
    const handle = p.handle ?? `product-${i}`;
    return {
      id: `tp-${handle}`,
      brand: "TudungPeople",
      name: p.title ?? `TudungPeople Product ${i + 1}`,
      price_myr: parsePrice(p),
      fabric: enriched[i].fabric,
      cut: enriched[i].cut,
      pattern: enriched[i].pattern,
      hex_color: enriched[i].hex_color,
      image_url: extractImage(p),
      redirect_url: `${STORE}/products/${handle}`,
      buy_url: `${STORE}/products/${handle}`,
      isCustomBrand: true,
    };
  });

  // ---------- 4. write into hijabs.json ----------
  const catalog: Hijab[] = JSON.parse(readFileSync(JSON_PATH, "utf8"));
  const others = catalog.filter((h) => h.brand !== "TudungPeople");
  const next = [...others, ...items];
  writeFileSync(JSON_PATH, JSON.stringify(next, null, 2) + "\n");
  console.log(
    `Wrote ${items.length} TudungPeople items into hijabs.json (${next.length} total, ${others.length} other brands kept).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
