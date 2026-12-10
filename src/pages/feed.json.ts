import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { renderJsonFeed } from "@/lib/feeds";

export const GET: APIRoute = () =>
  new Response(renderJsonFeed(getSiteData()), {
    headers: { "content-type": "application/feed+json; charset=utf-8" },
  });
