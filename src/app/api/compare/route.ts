import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

interface CompareHijab {
  brand?: string;
  name?: string;
  fabric?: string;
  cut?: string;
  pattern?: string;
  hex_color?: string;
  price_myr?: number;
}

interface CompareRequestBody {
  hijabA?: CompareHijab;
  hijabB?: CompareHijab;
  occasion?: string;
  skinProfile?: { depth?: string; undertone?: string };
}

export async function POST(request: NextRequest) {
  const body: CompareRequestBody = await request.json().catch(() => ({}));
  const { hijabA, hijabB, occasion, skinProfile } = body;

  if (!hijabA?.name || !hijabB?.name) {
    return NextResponse.json(
      { error: "Two hijabs are required for comparison." },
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

  // Same URL normalization as in match-baju: trim, strip trailing slashes,
  // ensure /v1, and append /chat/completions unless already a full endpoint.
  const rawBase = process.env.ILMU_BASE_URL || "https://api.ilmu.ai/v1";
  const trimmed = rawBase.trim().replace(/\/+$/, "");
  const endpoint = trimmed.endsWith("/chat/completions")
    ? trimmed
    : /\/v\d+$/.test(trimmed)
      ? `${trimmed}/chat/completions`
      : `${trimmed}/v1/chat/completions`;
  const model = process.env.ILMU_MODEL || "ilmu-glm-5.3-flash";

  const systemPrompt =
    "You are ILMU, an expert Malaysian modest-fashion stylist specialising in tudung/hijab styling. " +
    "Always respond with ONLY a valid JSON object (no markdown fences) matching this schema: " +
    '{"winnerName": string (the name of the hijab that better suits the stated occasion/preference — use the exact product name of A or B), ' +
    '"reasonSummary": string (2-4 sentences explaining the verdict, considering Malaysian climate comfort, fabric behaviour, and styling practicality), ' +
    '"bestForHijabA": string (the scenario or occasion where hijab A is the better choice, 1-2 sentences), ' +
    '"bestForHijabB": string (the scenario or occasion where hijab B is the better choice, 1-2 sentences), ' +
    '"stylingTip": string (one practical draping or pairing tip for the winner in the stated context, 1-2 sentences)}.';

  const skinContext =
    skinProfile?.depth && skinProfile?.undertone
      ? `\nThe customer's skin tone is ${skinProfile.depth} depth with ${skinProfile.undertone} undertone. Factor color theory into the verdict: recommend hues that flatter this undertone (warm undertones glow in terracotta/olive/sage/mustard/rust/warm maroon/cream; cool undertones in dusty rose/mauve/plum/berry/emerald/powder blue/navy/crisp ivory) and flag any hijab that may wash out their skin depth.`
      : "";

  const userPrompt =
    `Hijab A: ${hijabA.brand} "${hijabA.name}" — fabric: ${hijabA.fabric}, cut: ${hijabA.cut}, ` +
    `pattern: ${hijabA.pattern}, color: ${hijabA.hex_color}, price: RM${hijabA.price_myr}.\n` +
    `Hijab B: ${hijabB.brand} "${hijabB.name}" — fabric: ${hijabB.fabric}, cut: ${hijabB.cut}, ` +
    `pattern: ${hijabB.pattern}, color: ${hijabB.hex_color}, price: RM${hijabB.price_myr}.\n` +
    `Occasion / preference: ${occasion || "general everyday modest wear in Malaysia"}.${skinContext} ` +
    "Provide the head-to-head verdict JSON.";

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
        `[compare] ILMU API request failed — URL: ${endpoint}, status: ${upstream.status}, body: ${detail.slice(0, 500)}`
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

    // Guard: the winner must be one of the two compared products.
    const aName = hijabA.name!;
    const bName = hijabB.name!;
    let winner = String(parsed.winnerName ?? "");
    if (winner !== aName && winner !== bName) {
      const matchesA = winner.toLowerCase().includes(aName.toLowerCase()) || aName.toLowerCase().includes(winner.toLowerCase());
      const matchesB = winner.toLowerCase().includes(bName.toLowerCase()) || bName.toLowerCase().includes(winner.toLowerCase());
      winner = matchesA ? aName : matchesB ? bName : aName;
    }

    return NextResponse.json({
      winnerName: winner,
      reasonSummary: String(parsed.reasonSummary ?? ""),
      bestForHijabA: String(parsed.bestForHijabA ?? ""),
      bestForHijabB: String(parsed.bestForHijabB ?? ""),
      stylingTip: String(parsed.stylingTip ?? ""),
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    console.error(
      `[compare] ILMU API request ${isTimeout ? "timed out" : "failed"} — URL: ${endpoint}`,
      err
    );
    const message = isTimeout
      ? "ILMU API request timed out."
      : "Failed to reach the ILMU API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
