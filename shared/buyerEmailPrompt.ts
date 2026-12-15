// Prompt bersama untuk fitur "Generate AI" pada menu Korespondensi.
// Dipakai oleh server Node (server/_core/index.ts) dan Cloudflare Pages Function
// (functions/api/draft-buyer-email.ts) agar hasilnya konsisten.

export interface BuyerEmailDraftRequest {
  purpose: string;
  lang: "en" | "id";
  context: string;
  extraNote?: string;
}

export interface BuyerEmailDraftResult {
  subject: string;
  body: string;
}

export const BANK_DETAILS_PLACEHOLDER = "{{BANK_DETAILS}}";

export function sanitizeDraftRequest(raw: unknown): BuyerEmailDraftRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const purpose = typeof r.purpose === "string" ? r.purpose.trim().slice(0, 120) : "";
  const lang = r.lang === "id" ? "id" : r.lang === "en" ? "en" : null;
  const context = typeof r.context === "string" ? r.context.slice(0, 6000) : "";
  const extraNote = typeof r.extraNote === "string" ? r.extraNote.trim().slice(0, 600) : undefined;
  if (!purpose || !lang || !context) return null;
  return { purpose, lang, context, extraNote: extraNote || undefined };
}

export function buildBuyerEmailSystemPrompt(lang: "en" | "id"): string {
  const language = lang === "id" ? "Bahasa Indonesia formal" : "professional business English";
  return [
    `You write concise, classic international trade correspondence on behalf of an Indonesian exporter to an overseas buyer. Write in ${language}.`,
    "Use ONLY the facts in the transaction JSON; never invent prices, quantities, dates, certificates, or bank numbers.",
    "Follow traditional diplomatic export-letter etiquette: courteous salutation (Dear Sir/Madam or buyer PIC), clear structured paragraphs, Price/Packing/Shipment/Payment details for offersheets, diplomatic firmness on quality for price negotiation replies, and 'Yours faithfully,' / 'Hormat kami,' sign-off.",
    `When bank remittance details are relevant, write the exact placeholder ${BANK_DETAILS_PLACEHOLDER} on its own line instead of any bank data.`,
    "Keep the subject short, direct, and under 55 characters with no filler words.",
    "Keep the email body under 220 words, plain text only (no markdown, no asterisks), short paragraphs, '•' bullets when listing breakdown figures, and close with the signatory name and company.",
    'Respond ONLY with JSON: {"subject": string, "body": string}.',
  ].join(" ");
}

export function buildBuyerEmailUserPrompt(req: BuyerEmailDraftRequest): string {
  return `Email purpose: ${req.purpose}\n${req.extraNote ? `Extra instruction: ${req.extraNote}\n` : ""}Transaction JSON:\n${req.context}`;
}

export function parseBuyerEmailDraft(raw: string): BuyerEmailDraftResult | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1)) as { subject?: unknown; body?: unknown };
    if (typeof parsed.subject !== "string" || typeof parsed.body !== "string") return null;
    const subject = parsed.subject.trim();
    const body = parsed.body.replace(/\*\*/g, "").trim();
    if (!subject || !body) return null;
    return { subject, body };
  } catch {
    return null;
  }
}
