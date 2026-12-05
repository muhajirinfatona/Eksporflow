// Cloudflare Pages Function: POST /api/draft-buyer-email
// Membuat draf email korespondensi buyer (inquiry, penawaran, negosiasi, tagihan, dsb.)
// sekali klik menggunakan Gemini API. Aktif bila GEMINI_API_KEY diset di Cloudflare Pages.

import {
  buildBuyerEmailSystemPrompt,
  buildBuyerEmailUserPrompt,
  parseBuyerEmailDraft,
  sanitizeDraftRequest,
} from "../../shared/buyerEmailPrompt";

interface Env {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  try {
    const draftReq = sanitizeDraftRequest(await context.request.json());
    if (!draftReq) return json({ error: "Permintaan generate tidak valid." }, 400);

    const apiKey = context.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return json({ error: "GEMINI_API_KEY belum dikonfigurasi pada Cloudflare Pages." }, 503);
    }

    const model = context.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildBuyerEmailSystemPrompt(draftReq.lang) }] },
          contents: [{ role: "user", parts: [{ text: buildBuyerEmailUserPrompt(draftReq) }] }],
          generationConfig: { temperature: 0.6, maxOutputTokens: 1200, responseMimeType: "application/json" },
        }),
      },
    );

    if (!response.ok) {
      const errText = await response.text();
      return json({ error: `Gemini menolak permintaan (${response.status}): ${errText.slice(0, 200)}` }, 502);
    }

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    const draft = parseBuyerEmailDraft(raw);
    if (!draft) return json({ error: "AI tidak menghasilkan draf yang valid." }, 502);
    return json({ ...draft, provider: "gemini" });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Unexpected error" }, 500);
  }
}
