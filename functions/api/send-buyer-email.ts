// Cloudflare Pages Function: POST /api/send-buyer-email
// Mengirimkan surat penawaran (Quotation), Proforma Invoice (DP), atau salinan digital dokumen (Scanned Copy)
// langsung ke email buyer melalui Resend API dengan lampiran PDF.

interface Env {
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}

interface AttachmentPayload {
  filename: string;
  contentBase64: string;
  contentType?: string;
}

interface RequestPayload {
  to?: string;
  cc?: string[];
  replyTo?: string;
  senderName?: string;
  subject?: string;
  bodyText?: string;
  reference?: string;
  categoryLabel?: string;
  nonPhysicalDisclaimer?: boolean;
  attachments?: AttachmentPayload[];
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildHtml(input: Required<Pick<RequestPayload, "subject" | "bodyText">> & RequestPayload): string {
  const safeSender = escapeHtml(input.senderName || "EksporFlow Exporter");
  const safeCategory = escapeHtml(input.categoryLabel || "Export Correspondence");
  const safeRef = input.reference ? escapeHtml(input.reference) : "";
  const safeBody = escapeHtml(input.bodyText).replace(/\n/g, "<br/>");
  const attachmentNames = (input.attachments || []).map((a) => escapeHtml(a.filename));

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${escapeHtml(input.subject)}</title></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:640px;background-color:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="padding:20px 28px;border-bottom:1px solid #e2e8f0;">
              <div style="font-size:15px;font-weight:700;color:#0f172a;">${safeSender}</div>
              <div style="font-size:12px;color:#64748b;margin-top:2px;">${safeCategory}${safeRef ? ` · Ref: ${safeRef}` : ""}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:14px;line-height:1.65;color:#1e293b;">${safeBody}</td>
          </tr>
          ${
            attachmentNames.length > 0
              ? `<tr><td style="padding:0 28px 20px;"><div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;"><div style="font-size:11.5px;font-weight:600;color:#475569;margin-bottom:6px;">Attached Digital Documents (${attachmentNames.length})</div><div style="font-size:12px;color:#0f172a;line-height:1.6;">${attachmentNames.map((n) => `• ${n}`).join("<br/>")}</div></div></td></tr>`
              : ""
          }
          ${
            input.nonPhysicalDisclaimer
              ? `<tr><td style="padding:0 28px 20px;"><div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:10px 14px;font-size:12px;line-height:1.5;color:#92400e;"><strong>Electronic Copy Notice:</strong> Attached files are non-negotiable electronic/scanned copies for review or T/T settlement. Original hard-copy shipping documents (Original B/L, COO, etc.) will be dispatched via courier or Telex Release upon settlement confirmation.</div></td></tr>`
              : ""
          }
          <tr>
            <td style="padding:14px 28px;border-top:1px solid #e2e8f0;background-color:#f8fafc;font-size:11.5px;color:#64748b;">
              Sent via EksporFlow Export Operations${input.replyTo ? ` · Reply directly to ${escapeHtml(input.replyTo)}` : ""}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const headers = { "Content-Type": "application/json" };
  try {
    const body = (await context.request.json()) as RequestPayload;
    const to = (body.to || "").trim();
    const subject = (body.subject || "").trim();
    const bodyText = body.bodyText || "";

    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return new Response(
        JSON.stringify({ delivered: false, error: "Alamat email buyer tidak valid." }),
        { status: 400, headers },
      );
    }
    if (!subject || !bodyText.trim()) {
      return new Response(
        JSON.stringify({ delivered: false, error: "Subjek dan isi email wajib diisi." }),
        { status: 400, headers },
      );
    }

    const resendApiKey = context.env.RESEND_API_KEY?.trim();
    if (!resendApiKey) {
      return new Response(
        JSON.stringify({
          delivered: false,
          provider: "console_simulation",
          fallbackRequired: true,
          error: "RESEND_API_KEY belum dikonfigurasi pada Cloudflare Pages.",
        }),
        { status: 200, headers },
      );
    }

    const baseFrom = context.env.EMAIL_FROM?.trim() || "EksporFlow <noreply@eksporflow.com>";
    const fromAddress = body.senderName
      ? `${body.senderName.replace(/[<>"]/g, "").trim()} <${baseFrom.match(/<([^>]+)>/)?.[1] || baseFrom}>`
      : baseFrom;

    const attachments = Array.isArray(body.attachments)
      ? body.attachments
          .filter((a) => a && a.filename && a.contentBase64 && a.contentBase64.length <= 16 * 1024 * 1024)
          .slice(0, 8)
          .map((a) => ({ filename: a.filename, content: a.contentBase64 }))
      : [];

    const cc = Array.isArray(body.cc)
      ? body.cc.filter((e) => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())).map((e) => e.trim())
      : undefined;

    const replyTo =
      body.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.replyTo.trim())
        ? body.replyTo.trim()
        : undefined;

    const payload: Record<string, unknown> = {
      from: fromAddress,
      to: [to],
      subject,
      html: buildHtml({ ...body, subject, bodyText }),
      text: bodyText,
    };
    if (cc && cc.length > 0) payload.cc = cc;
    if (replyTo) payload.reply_to = replyTo;
    if (attachments.length > 0) payload.attachments = attachments;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      const data = (await response.json()) as { id?: string };
      return new Response(
        JSON.stringify({ delivered: true, provider: "resend", messageId: data.id }),
        { status: 200, headers },
      );
    }

    const errText = await response.text();
    return new Response(
      JSON.stringify({
        delivered: false,
        provider: "resend",
        error: `Resend menolak pengiriman (${response.status}): ${errText.slice(0, 220)}`,
      }),
      { status: 502, headers },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ delivered: false, error: msg }), { status: 500, headers });
  }
}
