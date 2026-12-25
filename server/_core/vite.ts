import express, { type Express, type Response } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function setStaticCacheHeaders(
  res: Pick<Response, "setHeader">,
  filePath: string
) {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const fileName = path.posix.basename(normalizedPath);
  const isHashedAsset =
    normalizedPath.includes("/assets/") &&
    /[-.][a-z0-9_-]{8,}\.[a-z0-9]+$/i.test(fileName);

  if (isHashedAsset) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  } else if (fileName === "index.html") {
    res.setHeader("Cache-Control", "no-cache");
  }
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  app.use(express.static(distPath, { setHeaders: setStaticCacheHeaders }));

  app.use(express.static(distPath, { setHeaders: setStaticCacheHeaders }));
  // Runde 1 V6: alte indexierte Adressen dauerhaft weiterleiten
  app.get(/^\/plant\/\d+\/?$/, (_req, res) => {
    res.redirect(301, "/knowledge");
  });
  // fall through to index.html if the file doesn't exist
  // Runde 1 V6: bekannte Seiten = 200, unbekannte = echtes 404 mit noindex
  // Wichtig: ohne Pfad-Muster registrieren – app.use("*") setzt req.path auf "/"
  app.use((req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    const requestPath = (req.originalUrl || req.url || "/").split("?")[0];
    const hasFileExtension = /\.[a-z0-9]{2,8}$/i.test(
      path.posix.basename(requestPath)
    );
    const isAssetOrApiRequest =
      requestPath.startsWith("/assets/") ||
      requestPath.startsWith("/api/") ||
      hasFileExtension;
    if (isAssetOrApiRequest) {
      res.setHeader("Cache-Control", "no-store");
      res.status(404).end();
      return;
    }
    if (isKnownSpaRoute(requestPath)) {
      res.sendFile(path.resolve(distPath, "index.html"));
    } else {
      res.status(404).setHeader("X-Robots-Tag", "noindex");
      res.sendFile(path.resolve(distPath, "index.html"));
    }
  });
}
/**
 * Oeffentliche Client-Routen aus client/src/App.tsx (Runde 1 V6).
 * Unbekannte Pfade bekommen HTTP 404 statt 200, damit Suchmaschinen sie fallen lassen.
 */
export const KNOWN_SPA_PATTERNS: RegExp[] = [
  /^\/$/,
  /^\/explore\/?$/,
  /^\/map\/?$/,
  /^\/community\/?$/,
  /^\/assistant(\/identify)?\/?$/,
  /^\/profile(\/settings|\/backup)?\/?$/,
  /^\/knowledge(\/species\/[^/]+)?\/?$/,
  /^\/marketplace(\/product\/[^/]+)?\/?$/,
  /^\/flow\/(live|foto|beitrag)\/?$/,
  /^\/world\/(botany|aquarium|terrarium)\/?$/,
  /^\/admin(\/[a-z0-9-]+)?\/?$/,
  /^\/(login|register|forgot-password|verify-email|reset-password)\/?$/,
  // alte Adressen leiten im Client weiter (App.tsx LegacyRedirect)
  /^\/(account|legal|plant|aquarium|terrarium|botanik|aquaristik|terraristik|support)\/?$/,
  /^\/(impressum|datenschutz)\/?$/,
  /^\/404\/?$/,
];
export function isKnownSpaRoute(requestPath: string): boolean {
  return KNOWN_SPA_PATTERNS.some(pattern => pattern.test(requestPath));
}
