import "dotenv/config";
process.env.NODE_ENV ??= "development";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerDevAuthRoutes } from "../devAuth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";
import { sendBuyerDocumentEmail } from "../emailService";
import { invokeLLM } from "./llm";
import {
  buildBuyerEmailSystemPrompt,
  buildBuyerEmailUserPrompt,
  parseBuyerEmailDraft,
  sanitizeDraftRequest,
} from "@shared/buyerEmailPrompt";

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.get("/api/session", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      res.json({ authenticated: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    } catch {
      res.json({ authenticated: false, user: null });
    }
  });
  app.post("/api/session/logout", (req, res) => {
    const cookieOptions = getSessionCookieOptions(req);
    res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    res.json({ success: true });
  });
  app.post("/api/draft-buyer-email", async (req, res) => {
    const draftReq = sanitizeDraftRequest(req.body);
    if (!draftReq) {
      res.status(400).json({ error: "Permintaan generate tidak valid." });
      return;
    }
    try {
      const result = await invokeLLM({
        model: "gpt-5-mini",
        maxTokens: 900,
        messages: [
          { role: "system", content: buildBuyerEmailSystemPrompt(draftReq.lang) },
          { role: "user", content: buildBuyerEmailUserPrompt(draftReq) },
        ],
      });
      const raw = result.choices?.[0]?.message?.content;
      const draft = typeof raw === "string" ? parseBuyerEmailDraft(raw) : null;
      if (!draft) {
        res.status(502).json({ error: "AI tidak menghasilkan draf yang valid." });
        return;
      }
      res.json({ ...draft, provider: "server_llm" });
    } catch (error) {
      console.error("draft-buyer-email failed", error);
      res.status(503).json({ error: "AI belum tersedia di server ini." });
    }
  });
  app.post("/api/send-buyer-email", async (req, res) => {
    try {
      const body = req.body || {};
      const to = typeof body.to === "string" ? body.to.trim() : "";
      const subject = typeof body.subject === "string" ? body.subject.trim() : "";
      const bodyText = typeof body.bodyText === "string" ? body.bodyText : "";
      if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        res.status(400).json({ delivered: false, error: "Alamat email buyer tidak valid." });
        return;
      }
      if (!subject || !bodyText.trim()) {
        res.status(400).json({ delivered: false, error: "Subjek dan isi email wajib diisi." });
        return;
      }
      const attachments = Array.isArray(body.attachments)
        ? body.attachments
            .filter(
              (a: any) =>
                a &&
                typeof a.filename === "string" &&
                typeof a.contentBase64 === "string" &&
                a.contentBase64.length > 0 &&
                a.contentBase64.length <= 16 * 1024 * 1024,
            )
            .slice(0, 8)
        : [];
      const cc = Array.isArray(body.cc)
        ? body.cc
            .filter((e: unknown): e is string => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()))
            .map((e: string) => e.trim())
        : undefined;
      const replyTo =
        typeof body.replyTo === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.replyTo.trim())
          ? body.replyTo.trim()
          : undefined;

      const result = await sendBuyerDocumentEmail({
        to,
        cc,
        replyTo,
        senderName: typeof body.senderName === "string" ? body.senderName : undefined,
        subject,
        bodyText,
        reference: typeof body.reference === "string" ? body.reference : undefined,
        categoryLabel: typeof body.categoryLabel === "string" ? body.categoryLabel : undefined,
        nonPhysicalDisclaimer: Boolean(body.nonPhysicalDisclaimer),
        attachments,
      });

      res.status(result.delivered ? 200 : result.fallbackRequired ? 200 : 502).json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unexpected error";
      res.status(500).json({ delivered: false, error: msg });
    }
  });
  registerOAuthRoutes(app);
  registerDevAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
