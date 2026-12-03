import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

interface TryOnRequestBody {
  hijab?: {
    brand?: string;
    name?: string;
    fabric?: string;
    cut?: string;
    pattern?: string;
    hex_color?: string;
    price_myr?: number;
    image_url?: string;
  };
  outfit?: string;
}

export async function POST(request: NextRequest) {
  const body: TryOnRequestBody = await request.json().catch(() => ({}));
  const { hijab, outfit } = body;

  if (!hijab?.name) {
    return NextResponse.json(
      { error: "Missing hijab details in request body." },
      { status: 400 }
    );
  }

  const apiKey = process.env.ILMU_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ILMU_API_KEY is not configured on the server." },
      { status: 500 }
    );
  }

  const baseUrl = process.env.ILMU_BASE_URL || "https://api.ilmu.ai/v1";
  const model = process.env.ILMU_MODEL || "ilmu-glm-5.3-flash";

  // Normalize the base URL: trim whitespace and trailing slashes, ensure the
  // /v1 version segment, and append /chat/completions if the caller passed a
  // bare base (or a base already ending in /v1) rather than a full endpoint.
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  const withVersion = trimmed.endsWith("/chat/completions")
    ? trimmed
    : /\/v\d+$/.test(trimmed)
      ? `${trimmed}/chat/completions`
      : `${trimmed}/v1/chat/completions`;
  const endpoint = withVersion;

  const systemPrompt =
    "You are ILMU, an expert Malaysian modest-fashion stylist specialising in tudung/hijab styling. " +
    "Always respond with ONLY a valid JSON object (no markdown fences) matching this schema: " +
    '{"styleMatchScore": number (1-100), ' +
    '"drapingGuide": string[] (4-6 ordered steps with pinning and draping tips tailored to the hijab\'s fabric and cut, referencing Malaysian modest-fashion practice such as bawal square folding or shawl side-pinning), ' +
    '"colorHarmonyNote": string (why the hijab\'s hex color complements the described outfit, 1-3 sentences), ' +
    '"completeLookSummary": string (accessory, inner neck, and handbag pairing advice, 2-3 sentences), ' +
    '"visualImagePrompt": string (a single concise photorealistic editorial lookbook photography prompt describing a Southeast Asian / Malaysian modest-fashion woman wearing the EXACT headscarf/tudung from the provided reference image — preserving its exact color, pattern, print, border, and beading — draped neatly with full chest coverage in tudung labuh style, fully covering hair, neck and chest, paired with an opaque high-neck inner and a loose, non-revealing, full-length modest outfit matching the customer\'s description, in soft studio editorial lighting, head-and-shoulders portrait, no text in the image)}. ' +
    "The visualImagePrompt must mention the hijab's exact hex color and that the styling is strictly modest (no revealing, tight, sheer, or short-sleeved elements). " +
    'Also return "topItem" and "bottomItem" objects: ' +
    '{"topItem": {"label": string (e.g. "Champagne Satin Baju Kurung Top"), "searchQuery": string (2-4 clean English keywords for finding a garment photo on the open web, e.g. "cream silk blouse"), "colorHex": string}, ' +
    '"bottomItem": {"label": string (e.g. "Pleated Satin Kain Skirt"), "searchQuery": string (2-4 clean English keywords, e.g. "long satin maxi skirt" or "denim maxi skirt"), "colorHex": string}}. ' +
    "The garment items must match the customer's selected outfit and remain strictly modest (long sleeves, full-length, opaque).";

/**
 * Fetch a real garment photo URL from the open web for the flat-lay board.
 * Primary: Openverse (CC-licensed images, no key required). Fallback:
 * Wikimedia Commons image search. Returns null when both fail — the client
 * then renders its vector garment silhouette instead.
 */
async function fetchGarmentImage(
  searchQuery: string
): Promise<string | null> {
  const query = searchQuery.trim().slice(0, 120);
  if (!query) return null;

  try {
    const ovRes = await fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=5`,
      { signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } }
    );
    if (ovRes.ok) {
      const data = await ovRes.json();
      const results = Array.isArray(data?.results) ? data.results : [];
      const url = results.find((r: { url?: string }) => !!r.url)?.url;
      if (url) return url;
    }
  } catch {
    // fall through to Wikimedia
  }

  try {
    const wmRes = await fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        query
      )}&gsrnamespace=6&prop=imageinfo&iiprop=url&iiurlwidth=600&format=json&origin=*`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (wmRes.ok) {
      const data = await wmRes.json();
      const pages = data?.query?.pages;
      if (pages && typeof pages === "object") {
        for (const page of Object.values(pages as Record<string, { imageinfo?: { thumburl?: string; url?: string }[] }>)) {
          const info = page.imageinfo?.[0];
          const url = info?.thumburl || info?.url;
          if (url && /\.(jpe?g|png|webp)$/i.test(url)) return url;
        }
      }
    }
  } catch {
    // both sources unavailable
  }

  return null;
}

  const userPrompt =
    `Hijab: ${hijab.brand} "${hijab.name}" — fabric: ${hijab.fabric}, cut: ${hijab.cut}, ` +
    `pattern: ${hijab.pattern}, color: ${hijab.hex_color}, price: RM${hijab.price_myr}.` +
    `${hijab.image_url ? ` Reference product photo of the exact hijab: ${hijab.image_url}` : ""} ` +
    `The customer's outfit: ${outfit || "an unspecified modest outfit"}. ` +
    "Provide the styling analysis JSON.";

  // Resolve the catalog photo to a full public HTTPS URL so the image
  // generator can reference the exact hijab. Local /images/ paths can't be
  // dereferenced by external services until deployed, so they're passed as-is
  // and the client falls back to prompt-only generation.
  let referenceImageUrl: string | null = null;
  if (hijab.image_url && /^https?:\/\//i.test(hijab.image_url)) {
    referenceImageUrl = hijab.image_url;
  }

  try {
    const upstream = await fetch(`${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
        temperature: 0.7,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      console.error(
        `[try-on] ILMU API request failed — URL: ${endpoint}, status: ${upstream.status}, body: ${detail.slice(0, 500)}`
      );
      return NextResponse.json(
        { error: `ILMU API error (${upstream.status}): ${detail.slice(0, 300)}` },
        { status: 502 }
      );
    }

    const data = await upstream.json();
    const content: string | undefined = data?.choices?.[0]?.message?.content;
    if (!content) {
      return NextResponse.json(
        { error: "ILMU API returned an empty response." },
        { status: 502 }
      );
    }

    let parsed;
    try {
      parsed = JSON.parse(content.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch {
      return NextResponse.json(
        { error: "Could not parse ILMU API response as JSON." },
        { status: 502 }
      );
    }

    // Resolve real garment photos for the flat-lay board from the AI's
    // search queries. Fetches run in parallel and tolerate failure — the
    // client falls back to vector garment silhouettes when null.
    interface GarmentItem {
      label?: string;
      searchQuery?: string;
      colorHex?: string;
    }
    const topAi = parsed.topItem as GarmentItem | undefined;
    const bottomAi = parsed.bottomItem as GarmentItem | undefined;

    const [topImageUrl, bottomImageUrl] = await Promise.all([
      topAi?.searchQuery ? fetchGarmentImage(topAi.searchQuery) : Promise.resolve(null),
      bottomAi?.searchQuery ? fetchGarmentImage(bottomAi.searchQuery) : Promise.resolve(null),
    ]);

    return NextResponse.json({
      styleMatchScore: Number(parsed.styleMatchScore) || 0,
      drapingGuide: Array.isArray(parsed.drapingGuide) ? parsed.drapingGuide : [],
      colorHarmonyNote: String(parsed.colorHarmonyNote ?? ""),
      completeLookSummary: String(parsed.completeLookSummary ?? ""),
      visualImagePrompt: String(parsed.visualImagePrompt ?? ""),
      referenceImageUrl,
      topItem: topAi
        ? { ...topAi, imageUrl: topImageUrl }
        : null,
      bottomItem: bottomAi
        ? { ...bottomAi, imageUrl: bottomImageUrl }
        : null,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    console.error(
      `[try-on] ILMU API request ${isTimeout ? "timed out" : "failed"} — URL: ${endpoint}`,
      err
    );
    const message = isTimeout
      ? "ILMU API request timed out."
      : "Failed to reach the ILMU API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
