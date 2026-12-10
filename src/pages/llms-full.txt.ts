import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { renderLlmsFullTxt } from "@/lib/agentSurfaces";

export const GET: APIRoute = () =>
  new Response(renderLlmsFullTxt(getSiteData()), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
