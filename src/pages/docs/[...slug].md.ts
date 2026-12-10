import type { APIRoute } from "astro";
import { getSiteData } from "@/lib/content";
import { renderDocsPageMd } from "@/lib/agentSurfaces";

export function getStaticPaths() {
  const data = getSiteData();
  const slugs = new Set(data.docs.map((d) => d.slug));
  return data.docs.map((item) => ({
    params: { slug: item.slug },
    props: { md: renderDocsPageMd(item, slugs) },
  }));
}

export const GET: APIRoute = ({ props }) =>
  new Response((props as { md: string }).md, {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
