/**
 * EksporFlow Transactional Email Service
 * Mengirimkan email kode verifikasi OTP, notifikasi shipment, dan alert ekspor.
 * Mendukung Resend API (standar industri SaaS), custom webhook, atau log aman di server console.
 */

export interface SendVerificationEmailInput {
  email: string;
  code: string;
  expiresInMinutes: number;
}

export interface EmailSendResult {
  delivered: boolean;
  provider: "resend" | "smtp" | "console_simulation";
  messageId?: string;
  error?: string;
  fallbackRequired?: boolean;
}

export interface EmailAttachmentInput {
  filename: string;
  contentBase64: string;
  contentType?: string;
}

export interface SendBuyerDocumentEmailInput {
  to: string;
  cc?: string[];
  replyTo?: string;
  senderName?: string;
  subject: string;
  bodyText: string;
  reference?: string;
  categoryLabel?: string;
  nonPhysicalDisclaimer?: boolean;
  attachments?: EmailAttachmentInput[];
}

/**
 * Template HTML email verifikasi resmi EksporFlow
 */
function buildVerificationEmailHtml(code: string, expiresInMinutes: number): string {
  const digits = code.split("").join(" ");
  return `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Kode Verifikasi EksporFlow</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 36px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.08); border: 1px solid #e2e8f0;">
          
          <!-- Header Maritim EksporFlow -->
          <tr>
            <td style="background: linear-gradient(135deg, #0b192c 0%, #0f2942 60%, #143758 100%); padding: 32px 36px; text-align: left;">
              <div style="font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">
                🚢 Ekspor<span style="color: #f59e0b;">Flow</span>
              </div>
              <div style="font-size: 13px; color: #94a3b8; margin-top: 4px;">
                Platform Manajemen & Eksekusi Ekspor Terpadu
              </div>
            </td>
          </tr>

          <!-- Konten Utama -->
          <tr>
            <td style="padding: 36px 36px 24px 36px;">
              <h1 style="font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 14px 0;">
                Verifikasi Alamat Email Anda
              </h1>
              <p style="font-size: 14.5px; line-height: 1.6; color: #475569; margin: 0 0 24px 0;">
                Gunakan 6 digit kode OTP berikut untuk memverifikasi akun Anda dan mengaktifkan workspace EksporFlow:
              </p>

              <!-- Kotak Kode OTP -->
              <div style="background: #f8fafc; border: 2px dashed #0284c7; border-radius: 10px; padding: 22px; text-align: center; margin-bottom: 24px;">
                <div style="font-size: 34px; font-weight: 800; letter-spacing: 12px; color: #0b192c; font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;">
                  ${digits}
                </div>
                <div style="font-size: 12px; color: #64748b; margin-top: 8px;">
                  Berlaku selama <strong>${expiresInMinutes} menit</strong>
                </div>
              </div>

              <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 14px; border-radius: 4px; margin-bottom: 24px;">
                <p style="font-size: 12.5px; color: #92400e; margin: 0; line-height: 1.5;">
                  <strong>Penting:</strong> Jangan pernah memberikan kode ini kepada siapa pun, termasuk pihak yang mengatasnamakan EksporFlow.
                </p>
              </div>

              <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin: 0;">
                Jika Anda tidak merasa melakukan pendaftaran atau login di EksporFlow, abaikan email ini dengan aman.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 36px; border-top: 1px solid #e2e8f0; text-align: center;">
              <div style="font-size: 12px; color: #94a3b8;">
                © ${new Date().getFullYear()} EksporFlow Indonesia. Hak Cipta Dilindungi.
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Mengirimkan email kode verifikasi OTP ke alamat email penerima.
 */
export async function sendVerificationOtpEmail(
  input: SendVerificationEmailInput,
): Promise<EmailSendResult> {
  const { email, code, expiresInMinutes } = input;
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim() || "EksporFlow <noreply@eksporflow.com>";
  const htmlContent = buildVerificationEmailHtml(code, expiresInMinutes);

  // 1. Jika RESEND_API_KEY tersedia di .env, kirimkan email nyata melalui Resend API
  if (resendApiKey) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [email],
          subject: `Kode Verifikasi EksporFlow: ${code}`,
          html: htmlContent,
          text: `Kode verifikasi EksporFlow Anda adalah: ${code}. Berlaku selama ${expiresInMinutes} menit.`,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as { id?: string };
        console.info(
          `[EmailService] Berhasil mengirim email OTP via Resend ke ${email} (ID: ${data.id || "ok"})`,
        );
        return {
          delivered: true,
          provider: "resend",
          messageId: data.id,
        };
      }

      const errText = await response.text();
      console.warn(`[EmailService] Resend API error: ${errText}`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Network error";
      console.error(`[EmailService] Gagal menghubungi Resend: ${msg}`);
    }
  }

  // 2. Fallback Aman untuk Lingkungan Lokal / Staging jika belum ada API Key
  // Kode OTP hanya dicatat di terminal server backend dan TIDAK dibocorkan ke browser client!
  console.info(`
================================================================================
[EksporFlow EMAIL OUTBOX] Kode Verifikasi OTP Terbit
Penerima : ${email}
Subjek   : Kode Verifikasi EksporFlow: ${code}
Kode OTP : [ ${code} ] (Berlaku ${expiresInMinutes} menit)
Status   : Dicatat di terminal backend secara aman (tidak dikirim ke browser client).
Info     : Untuk mengirim ke inbox email asli, tambahkan RESEND_API_KEY di file .env.
================================================================================
  `.trim());

  return {
    delivered: true,
    provider: "console_simulation",
  };
}

function escapeEmailHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildBuyerEmailHtml(input: SendBuyerDocumentEmailInput): string {
  const safeSender = escapeEmailHtml(input.senderName || "EksporFlow Exporter");
  const safeCategory = escapeEmailHtml(input.categoryLabel || "Export Correspondence");
  const safeRef = input.reference ? escapeEmailHtml(input.reference) : "";
  const safeBody = escapeEmailHtml(input.bodyText).replace(/\n/g, "<br/>");
  const attachmentNames = (input.attachments || []).map((a) => escapeEmailHtml(a.filename));

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeEmailHtml(input.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:640px;background-color:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="padding:20px 28px;border-bottom:1px solid #e2e8f0;background-color:#ffffff;">
              <div style="font-size:15px;font-weight:700;color:#0f172a;">${safeSender}</div>
              <div style="font-size:12px;color:#64748b;margin-top:2px;">${safeCategory}${safeRef ? ` · Ref: ${safeRef}` : ""}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:14px;line-height:1.65;color:#1e293b;">
              ${safeBody}
            </td>
          </tr>
          ${
            attachmentNames.length > 0
              ? `<tr>
            <td style="padding:0 28px 20px;">
              <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;">
                <div style="font-size:11.5px;font-weight:600;color:#475569;margin-bottom:6px;">Attached Digital Documents (${attachmentNames.length})</div>
                <div style="font-size:12px;color:#0f172a;line-height:1.6;">${attachmentNames.map((n) => `• ${n}`).join("<br/>")}</div>
              </div>
            </td>
          </tr>`
              : ""
          }
          ${
            input.nonPhysicalDisclaimer
              ? `<tr>
            <td style="padding:0 28px 20px;">
              <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:10px 14px;font-size:12px;line-height:1.5;color:#92400e;">
                <strong>Electronic Copy Notice:</strong> Attached documents are non-negotiable electronic/scanned copies for review or T/T payment settlement. Original hard-copy shipping documents (Original B/L, Certificate of Origin, etc.) will be dispatched via international courier or Telex Release upon settlement confirmation.
              </div>
            </td>
          </tr>`
              : ""
          }
          <tr>
            <td style="padding:14px 28px;border-top:1px solid #e2e8f0;background-color:#f8fafc;font-size:11.5px;color:#64748b;">
              Sent via EksporFlow Export Operations${input.replyTo ? ` · Reply directly to ${escapeEmailHtml(input.replyTo)}` : ""}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Mengirimkan surat penawaran (Quotation), Proforma Invoice (tagihan DP),
 * atau salinan digital dokumen (Scanned Copy CI/PL/BL) langsung ke email buyer via Resend API.
 */
export async function sendBuyerDocumentEmail(
  input: SendBuyerDocumentEmailInput,
): Promise<EmailSendResult> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const baseFrom = process.env.EMAIL_FROM?.trim() || "EksporFlow <noreply@eksporflow.com>";
  const fromAddress = input.senderName
    ? `${input.senderName.replace(/[<>"]/g, "").trim()} <${baseFrom.match(/<([^>]+)>/)?.[1] || baseFrom}>`
    : baseFrom;

  if (!resendApiKey) {
    return {
      delivered: false,
      provider: "console_simulation",
      fallbackRequired: true,
      error: "RESEND_API_KEY belum dikonfigurasi pada server.",
    };
  }

  const htmlContent = buildBuyerEmailHtml(input);
  const resendAttachments = (input.attachments || []).map((att) => ({
    filename: att.filename,
    content: att.contentBase64,
  }));

  try {
    const payload: Record<string, unknown> = {
      from: fromAddress,
      to: [input.to.trim()],
      subject: input.subject.trim(),
      html: htmlContent,
      text: input.bodyText,
    };
    if (input.cc && input.cc.length > 0) {
      payload.cc = input.cc.filter(Boolean);
    }
    if (input.replyTo && input.replyTo.trim()) {
      payload.reply_to = input.replyTo.trim();
    }
    if (resendAttachments.length > 0) {
      payload.attachments = resendAttachments;
    }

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
      return {
        delivered: true,
        provider: "resend",
        messageId: data.id,
      };
    }

    const errText = await response.text();
    return {
      delivered: false,
      provider: "resend",
      error: `Resend menolak pengiriman (${response.status}): ${errText.slice(0, 220)}`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Network error";
    return {
      delivered: false,
      provider: "resend",
      error: `Gagal menghubungi server email: ${msg}`,
    };
  }
}
