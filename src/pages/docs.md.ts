import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { renderDocsIndexMd } from "@/lib/agentSurfaces";

export const GET: APIRoute = () =>
  new Response(renderDocsIndexMd(getSiteData()), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
