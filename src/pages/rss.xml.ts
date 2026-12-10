import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { renderRss } from "@/lib/feeds";

export const GET: APIRoute = () =>
  new Response(renderRss(getSiteData()), {
    headers: { "content-type": "application/rss+xml; charset=utf-8" },
  });
