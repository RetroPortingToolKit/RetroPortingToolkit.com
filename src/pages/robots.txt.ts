import type { APIRoute } from "astro";
import { renderRobotsTxt } from "@/lib/agentSurfaces";

export const GET: APIRoute = () =>
  new Response(renderRobotsTxt(), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
