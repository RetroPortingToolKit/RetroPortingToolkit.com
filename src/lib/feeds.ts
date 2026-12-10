import { SITE } from "./site";
import { renderMarkdown } from "./markdown";
import type { Item } from "./types";
import type { SiteData } from "./content";

const FEED_TITLE = `${SITE.title} · Blog`;
const BLOG_URL = `${SITE.url}/blog`;

function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escAttr(s: string): string {
  return escXml(s).replace(/"/g, "&quot;");
}
function cdata(s: string): string {
  return `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

function isoDate(item: Item): string {
  if (item.date && /^\d{4}-\d{2}-\d{2}$/.test(item.date)) return `${item.date}T00:00:00Z`;
  if (item.year && /^\d{4}$/.test(item.year)) return `${item.year}-01-01T00:00:00Z`;
  return new Date(0).toISOString();
}

function rfc822(iso: string): string {
  return new Date(iso).toUTCString();
}

function postAuthors(item: Item): string[] {
  if (item.authors?.length) return item.authors;
  if (item.author) return [item.author];
  return [SITE.author];
}

function feedPosts(data: SiteData) {
  return data.blogs
    .filter((b) => !b.draft && (b.date || b.year))
    .map((item) => {
      const iso = isoDate(item);
      const url = `${SITE.url}/blog/${item.slug}`;
      const html = renderMarkdown(item.body, { baseUrl: SITE.url }).html;
      const image = item.ogImage
        ? `${SITE.url}${item.ogImage}`
        : item.cover?.startsWith("/")
          ? `${SITE.url}${item.cover}`
          : undefined;
      return { item, iso, url, html, image, authors: postAuthors(item) };
    });
}

export function renderRss(data: SiteData): string {
  const posts = feedPosts(data);
  const updated = posts[0]?.iso ?? new Date().toISOString();
  const editor = SITE.email ? `${SITE.email} (${SITE.author})` : "";
  const items = posts
    .map(({ item, iso, url, html, authors }) => {
      const cats = item.tags.map((t) => `      <category>${escXml(t)}</category>`).join("\n");
      const authorLine = SITE.email
        ? `      <author>${escXml(`${SITE.email} (${authors.join(", ")})`)}</author>`
        : `      <dc:creator>${escXml(authors.join(", "))}</dc:creator>`;
      return `    <item>
      <title>${escXml(item.title)}</title>
      <link>${escXml(url)}</link>
      <guid isPermaLink="true">${escXml(url)}</guid>
      <pubDate>${escXml(rfc822(iso))}</pubDate>
${authorLine}
      <description>${escXml(item.desc || item.title)}</description>
      <content:encoded>${cdata(html)}</content:encoded>
${cats}
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escXml(FEED_TITLE)}</title>
    <link>${escXml(BLOG_URL)}</link>
    <description>${escXml(SITE.description)}</description>
    <language>en</language>
    <lastBuildDate>${escXml(rfc822(updated))}</lastBuildDate>
    <atom:link href="${escAttr(`${SITE.url}/rss.xml`)}" rel="self" type="application/rss+xml" />
${editor ? `    <managingEditor>${escXml(editor)}</managingEditor>\n    <webMaster>${escXml(editor)}</webMaster>` : ""}
${items}
  </channel>
</rss>
`;
}

export function renderAtom(data: SiteData): string {
  const posts = feedPosts(data);
  const updated = posts[0]?.iso ?? new Date().toISOString();
  const entries = posts
    .map(({ item, iso, url, html, authors }) => {
      const authorXml = authors
        .map(
          (name) =>
            `    <author><name>${escXml(name)}</name>${SITE.email ? `<email>${escXml(SITE.email)}</email>` : ""}</author>`,
        )
        .join("\n");
      const cats = item.tags.map((t) => `    <category term="${escAttr(t)}" />`).join("\n");
      return `  <entry>
    <title>${escXml(item.title)}</title>
    <link href="${escAttr(url)}" />
    <id>${escXml(url)}</id>
    <updated>${escXml(iso)}</updated>
    <published>${escXml(iso)}</published>
${authorXml}
    <summary>${escXml(item.desc || item.title)}</summary>
    <content type="html">${escXml(html)}</content>
${cats}
  </entry>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escXml(FEED_TITLE)}</title>
  <subtitle>${escXml(SITE.description)}</subtitle>
  <link href="${escAttr(`${SITE.url}/atom.xml`)}" rel="self" type="application/atom+xml" />
  <link href="${escAttr(BLOG_URL)}" />
  <id>${escXml(`${BLOG_URL}/`)}</id>
  <updated>${escXml(updated)}</updated>
${entries}
</feed>
`;
}

export function renderJsonFeed(data: SiteData): string {
  const posts = feedPosts(data);
  return JSON.stringify(
    {
      version: "https://jsonfeed.org/version/1.1",
      title: FEED_TITLE,
      home_page_url: BLOG_URL,
      feed_url: `${SITE.url}/feed.json`,
      description: SITE.description,
      authors: [{ name: SITE.author, url: SITE.url }],
      items: posts.map(({ item, iso, url, html, image, authors }) => ({
        id: url,
        url,
        title: item.title,
        summary: item.desc || undefined,
        content_html: html,
        image,
        date_published: iso,
        authors: authors.map((name) => ({ name })),
        tags: item.tags.length ? item.tags : undefined,
      })),
    },
    null,
    2,
  );
}
