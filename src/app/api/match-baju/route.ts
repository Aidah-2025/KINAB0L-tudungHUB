import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

interface MatchBajuRequestBody {
  dominantHex?: string;
  accentHex?: string;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export async function POST(request: NextRequest) {
  const body: MatchBajuRequestBody = await request.json().catch(() => ({}));
  const { dominantHex, accentHex } = body;

  if (!dominantHex || !HEX_RE.test(dominantHex)) {
    return NextResponse.json(
      { error: "A valid dominantHex (#RRGGBB) is required." },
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

  // Same base-URL normalization as /api/try-on and /api/compare.
  const rawBase = process.env.ILMU_BASE_URL || "https://api.ilmu.ai/v1";
  const trimmed = rawBase.trim().replace(/\/+$/, "");
  const endpoint = trimmed.endsWith("/chat/completions")
    ? trimmed
    : /\/v\d+$/.test(trimmed)
      ? `${trimmed}/chat/completions`
      : `${trimmed}/v1/chat/completions`;
  const model = process.env.ILMU_MODEL || "ilmu-glm-5.3-flash";

  const accentLine = accentHex && HEX_RE.test(accentHex)
    ? `The baju also has an accent color ${accentHex}.`
    : "";

  const systemPrompt =
    "You are ILMU, an expert Malaysian modest-fashion stylist specialising in tudung/hijab pairing. " +
    "Always respond with ONLY a valid JSON object (no markdown fences) matching this schema: " +
    '{"outfitColorName": string (a short evocative Malaysian-friendly name for the baju\'s dominant color, e.g. "Dusty Sage" or "Warm Champagne", max 4 words), ' +
    '"pairingAdvice": string (1-2 sentences on whether tonal or contrasting hijab shades look best with this baju color, referencing Malaysian modest-fashion practice), ' +
    '"recommendedContrastHex": string (a complementary hijab shade as #RRGGBB that flatters the baju, suitable for a tudung)}.';

  const userPrompt =
    `A customer's baju is dominantly ${dominantHex}. ${accentLine} ` +
    "Recommend the best hijab shade pairing.";

  try {
    const upstream = await fetch(endpoint, {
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
        `[match-baju] ILMU API request failed — URL: ${endpoint}, status: ${upstream.status}, body: ${detail.slice(0, 500)}`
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

    let parsed: {
      outfitColorName?: string;
      pairingAdvice?: string;
      recommendedContrastHex?: string;
    };
    try {
      parsed = JSON.parse(content.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch {
      return NextResponse.json(
        { error: "Could not parse ILMU API response as JSON." },
        { status: 502 }
      );
    }

    // Validate the contrast hex; fall back to a deterministic complementary
    // shade (hue rotation computed client-independently, simple 180° shift).
    let contrast = String(parsed.recommendedContrastHex ?? "");
    if (!HEX_RE.test(contrast)) {
      const num = parseInt(dominantHex.slice(1), 16);
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      contrast =
        "#" +
        [255 - r, 255 - g, 255 - b]
          .map((v) => v.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase();
    }

    return NextResponse.json({
      outfitColorName: String(parsed.outfitColorName ?? "Your Baju"),
      pairingAdvice: String(parsed.pairingAdvice ?? ""),
      recommendedContrastHex: contrast.toUpperCase(),
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    console.error(
      `[match-baju] ILMU API request ${isTimeout ? "timed out" : "failed"} — URL: ${endpoint}`,
      err
    );
    const message = isTimeout
      ? "ILMU API request timed out."
      : "Failed to reach the ILMU API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
