import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import { getSiteData } from "./src/lib/content.ts";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

const MIME: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
};

/** Copies content-hashed data/ media & OG covers into dist/ at build time,
    serves them on the fly in dev, and mounts the unified server/ API in dev. */
function rptkPlugin() {
  return {
    name: "rptk-media-and-dev-api",
    configureServer(server: {
      ssrLoadModule: (url: string) => Promise<Record<string, unknown>>;
      middlewares: {
        use: (
          fn: (
            req: import("node:http").IncomingMessage,
            res: import("node:http").ServerResponse,
            next: () => void,
          ) => void,
        ) => void;
      };
    }) {
      let storePromise: Promise<import("./server/repoStore.ts").RepoStore> | undefined;

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || "/";
        const pathname = rawUrl.split("?")[0];

        // 1. Dev-time hashed data/ media & OG covers
        if (pathname.startsWith("/media/") || pathname.startsWith("/og/items/")) {
          const data = getSiteData();
          const rel = pathname.slice(1);
          const abs = data.mediaCopies.get(rel) ?? data.ogCopies.get(rel);
          if (abs && fs.existsSync(abs)) {
            const ext = path.extname(abs).toLowerCase();
            res.statusCode = 200;
            res.setHeader("content-type", MIME[ext] || "application/octet-stream");
            fs.createReadStream(abs).pipe(res);
            return;
          }
        }

        // 2. Unified local /api/* dev middleware via Vite SSR loader (zero duplicate cms-dev.mjs!)
        if (pathname.startsWith("/api/") || pathname.startsWith("/beta/") || pathname === "/claim") {
          const remote = req.socket?.remoteAddress || "";
          const isLoopback = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
          if (!isLoopback) {
            res.statusCode = 403;
            res.end("Local dev API is loopback-only.");
            return;
          }
          try {
            const workerMod = (await server.ssrLoadModule("/worker/index.ts")) as typeof import("./worker/index.ts");
            storePromise ??= server
              .ssrLoadModule("/server/repoStore.ts")
              .then((m) => (m as typeof import("./server/repoStore.ts")).createLocalFsStore(ROOT));
            const store = await storePromise;
            const chunks: Buffer[] = [];
            if (req.method !== "GET" && req.method !== "HEAD") {
              for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
            }
            const host = req.headers.host || "localhost:4321";
            const webReq = new Request(`http://${host}${rawUrl}`, {
              method: req.method,
              headers: req.headers as Record<string, string>,
              body: chunks.length ? Buffer.concat(chunks) : undefined,
            });
            const webRes = await workerMod.handleApiRequest(
              webReq,
              { CMS_ENV: "dev", NEWSLETTER_SECRET: "local-dev-secret" },
              store,
            );
            res.statusCode = webRes.status;
            webRes.headers.forEach((v, k) => res.setHeader(k, v));
            res.end(Buffer.from(await webRes.arrayBuffer()));
            return;
          } catch (err) {
            res.statusCode = 500;
            res.end(err instanceof Error ? err.message : String(err));
            return;
          }
        }

        next();
      });
    },
  };
}

export default defineConfig({
  site: "https://retroportingtoolkit.com",
  output: "static",
  trailingSlash: "never",
  build: {
    format: "directory",
  },
  integrations: [
    react(),
    {
      name: "rptk-copy-media",
      hooks: {
        "astro:build:done": ({ dir }) => {
          const outDir = fileURLToPath(dir);
          const data = getSiteData();
          let copied = 0;
          for (const [rel, abs] of [...data.mediaCopies, ...data.ogCopies]) {
            const dest = path.join(outDir, rel);
            fs.mkdirSync(path.dirname(dest), { recursive: true });
            fs.copyFileSync(abs, dest);
            copied++;
          }
          console.log(`[rptk-media] copied ${copied} hashed data/ media & OG files`);
        },
      },
    },
  ],
  vite: {
    resolve: {
      alias: {
        "@": path.join(ROOT, "src"),
        "@server": path.join(ROOT, "server"),
        "@data": path.join(ROOT, "data"),
      },
    },
    plugins: [rptkPlugin()],
  },
});
