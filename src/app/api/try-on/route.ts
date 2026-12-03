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

  const systemPrompt =
    "You are ILMU, an expert Malaysian modest-fashion stylist specialising in tudung/hijab styling. " +
    "Always respond with ONLY a valid JSON object (no markdown fences) matching this schema: " +
    '{"styleMatchScore": number (1-100), ' +
    '"drapingGuide": string[] (4-6 ordered steps with pinning and draping tips tailored to the hijab\'s fabric and cut, referencing Malaysian modest-fashion practice such as bawal square folding or shawl side-pinning), ' +
    '"colorHarmonyNote": string (why the hijab\'s hex color complements the described outfit, 1-3 sentences), ' +
    '"completeLookSummary": string (accessory, inner neck, and handbag pairing advice, 2-3 sentences)}.';

  const userPrompt =
    `Hijab: ${hijab.brand} "${hijab.name}" — fabric: ${hijab.fabric}, cut: ${hijab.cut}, ` +
    `pattern: ${hijab.pattern}, color: ${hijab.hex_color}, price: RM${hijab.price_myr}. ` +
    `The customer's outfit: ${outfit || "an unspecified modest outfit"}. ` +
    "Provide the styling analysis JSON.";

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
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

    return NextResponse.json({
      styleMatchScore: Number(parsed.styleMatchScore) || 0,
      drapingGuide: Array.isArray(parsed.drapingGuide) ? parsed.drapingGuide : [],
      colorHarmonyNote: String(parsed.colorHarmonyNote ?? ""),
      completeLookSummary: String(parsed.completeLookSummary ?? ""),
    });
  } catch (err) {
    const message =
      err instanceof Error && err.name === "TimeoutError"
        ? "ILMU API request timed out."
        : "Failed to reach the ILMU API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
