import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { buildSearchIndex } from "@/lib/search";

export const GET: APIRoute = () =>
  new Response(JSON.stringify(buildSearchIndex(getSiteData())), {
    headers: { "content-type": "application/json; charset=utf-8" },
  });
