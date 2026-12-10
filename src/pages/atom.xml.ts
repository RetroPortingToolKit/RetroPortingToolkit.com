import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { renderAtom } from "@/lib/feeds";

export const GET: APIRoute = () =>
  new Response(renderAtom(getSiteData()), {
    headers: { "content-type": "application/atom+xml; charset=utf-8" },
  });
