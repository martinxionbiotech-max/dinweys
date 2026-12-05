import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const sitemapFile = path.join(dist, "sitemap-0.xml");
const LANGS = new Set(["zh", "zh-tw", "ar", "fr", "de", "it", "ja", "ko", "pt", "ru", "es", "th"]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name === "index.html") out.push(full);
  }
  return out;
}

function routeOf(file) {
  const rel = path.relative(dist, path.dirname(file)).replaceAll(path.sep, "/");
  return rel === "." ? "/" : `/${rel}/`.replace(/\/+/g, "/");
}

function textOf(html) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;
  return main
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pathFromHref(href) {
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return null;
  try {
    const url = new URL(href, "https://dinweys.com");
    if (url.hostname !== "dinweys.com" && url.hostname !== "www.dinweys.com") return null;
    const decoded = decodeURI(url.pathname);
    return decoded.endsWith("/") ? decoded : `${decoded}/`;
  } catch {
    return null;
  }
}

const files = walk(dist);
const routes = new Set(files.map(routeOf));
const noindex = new Set();

for (const file of files) {
  const route = routeOf(file);
  let html = fs.readFileSync(file, "utf8");

  // Demote duplicate H1s in the rendered body; the template owns the page H1.
  let h1Seen = 0;
  html = html.replace(/<h1(\s[^>]*)?>([\s\S]*?)<\/h1>/gi, (match, attrs = "", inner) => {
    h1Seen += 1;
    return h1Seen === 1 ? match : `<h2${attrs}>${inner}</h2>`;
  });

  // Remove hreflang links to routes that do not exist.
  html = html.replace(/<link\b[^>]*rel="alternate"[^>]*>/gi, (tag) => {
    const href = tag.match(/href="([^"]+)"/i)?.[1];
    const target = pathFromHref(href);
    return target && !routes.has(target) ? "" : tag;
  });

  // Repair the recurring imported-WordPress links.
  html = html.replace(/(<a\b[^>]*href=")([^"]+)(")/gi, (match, pre, href, post) => {
    const target = pathFromHref(href);
    if (!target || routes.has(target)) return match;
    const lang = target.split("/").filter(Boolean)[0];
    const prefix = LANGS.has(lang) ? `/${lang}` : "";
    if (target.includes("/author/")) return `${pre}${prefix}/blog/${post}`;
    if (target.includes("/wp-admin/")) return `${pre}${prefix}/contact-us/${post}`;
    if (/%EF%BC%9F|%3F/i.test(href) && target.includes("how-to-eat-sunflower-seeds")) {
      return `${pre}/how-to-eat-sunflower-seeds/${post}`;
    }
    if (target.includes("/milk-thistle-seed-bulk-north-china-production") && !routes.has(target)) {
      return `${pre}/milk-thistle-seed-bulk-north-china-production/${post}`;
    }
    const targetParts = target.split("/").filter(Boolean);
    if (target.includes("/how-to-eat-sunflower-seeds")) {
      const lang = LANGS.has(targetParts[0]) ? targetParts[0] : "";
      const actual = `/${lang ? `${lang}/` : ""}how-to-eat-sunflower-seeds？/`;
      if (routes.has(actual)) return `${pre}${actual}${post}`;
    }
    if (/\/blog\/page\/\d+\//.test(target)) {
      const lang = LANGS.has(targetParts[0]) ? targetParts[0] : "";
      const blog = `/${lang ? `${lang}/` : ""}blog/`;
      if (routes.has(blog)) return `${pre}${blog}${post}`;
    }
    if (LANGS.has(targetParts[0]) && targetParts.length > 1) {
      const english = `/${targetParts.slice(1).join("/")}/`;
      if (routes.has(english)) return `${pre}${english}${post}`;
    }
    if (target.includes("/product/")) {
      const productSlug = target.split("/product/")[1].replace(/\/+$/, "");
      const languagePrefix = LANGS.has(targetParts[0]) ? `/${targetParts[0]}` : "";
      const localized = `${languagePrefix}/${productSlug}/`;
      const english = `/${productSlug}/`;
      if (routes.has(localized)) return `${pre}${localized}${post}`;
      if (routes.has(english)) return `${pre}${english}${post}`;
    }
    if (target.includes("/product-category/")) {
      const products = `${prefix}/products/`;
      if (routes.has(products)) return `${pre}${products}${post}`;
    }
    if (target.includes("/product-category/sesame-series")) return `${pre}/products/${post}`;
    return match;
  });

  // Prevent empty translation stubs from being indexed.
  const words = (textOf(html).match(/[A-Za-z][A-Za-z'’-]*/g) || []).length;
  const cjk = (textOf(html).match(/[\u4e00-\u9fff]/g) || []).length;
  const isCore = route === "/" || /^\/[a-z]{2}\/?$/.test(route) || route.includes("/contact");
  if (!isCore && words < 50 && cjk < 100) {
    noindex.add(route);
    html = html.replace(/<meta\b[^>]*name="robots"[^>]*>/gi, "");
    html = html.replace(/<\/head>/i, '  <meta name="robots" content="noindex, follow">\n</head>');
  }

  fs.writeFileSync(file, html);
}

if (fs.existsSync(sitemapFile)) {
  const urls = [...routes]
    .filter((route) => !noindex.has(route))
    .sort()
    .map((route) => `  <url><loc>https://dinweys.com${route}</loc></url>`)
    .join("\n");
  fs.writeFileSync(
    sitemapFile,
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  );
}

// Redirect empty translation stubs to their English equivalent, or to the
// product index when no English counterpart exists. This keeps the 301/302
// behavior in the deployed static output (Cloudflare Pages _redirects).
const redirects = [];
for (const route of noindex) {
  const parts = route.split("/").filter(Boolean);
  const lang = LANGS.has(parts[0]) ? parts[0] : "";
  const english = lang
    ? `/${parts.slice(1).join("/")}/`.replace(/\/+/g, "/")
    : "/products/";
  if (english !== route && routes.has(english)) {
    redirects.push(`${route} ${english} 301`);
  } else if (route !== "/products/") {
    redirects.push(`${route} /products/ 301`);
  }
}
fs.writeFileSync(path.join(dist, "_redirects"), `${redirects.join("\n")}\n`);
console.log(`[finalize-output] redirects=${redirects.length}`);

console.log(`[finalize-output] pages=${files.length} noindex=${noindex.size} sitemap=${fs.existsSync(sitemapFile)}`);
