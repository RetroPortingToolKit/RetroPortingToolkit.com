import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { renderLlmsTxt } from "@/lib/agentSurfaces";

export const GET: APIRoute = () =>
  new Response(renderLlmsTxt(getSiteData()), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
