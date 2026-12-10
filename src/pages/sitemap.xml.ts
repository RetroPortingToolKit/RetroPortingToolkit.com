import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { renderSitemapXml } from "@/lib/agentSurfaces";

export const GET: APIRoute = () =>
  new Response(renderSitemapXml(getSiteData()), {
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
