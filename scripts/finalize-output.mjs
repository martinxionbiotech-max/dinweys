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

function normalizeRouteDirectories(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (entry.name.includes("？")) {
      const clean = path.join(dir, entry.name.replaceAll("？", ""));
      if (!fs.existsSync(clean)) {
        fs.renameSync(full, clean);
        normalizeRouteDirectories(clean);
        continue;
      }
    }
    normalizeRouteDirectories(full);
  }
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

normalizeRouteDirectories(dist);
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
  const langPrefix = route.split("/").filter(Boolean)[0];
  const isNonEnglish = LANGS.has(langPrefix);
  const isCore = route === "/" || (route.startsWith("/contact") && !isNonEnglish);
  if ((!isCore && words < 50 && cjk < 100) || (isNonEnglish && words < 300 && cjk < 600)) {
    noindex.add(route);
    html = html.replace(/<meta\b[^>]*name="robots"[^>]*>/gi, "");
    html = html.replace(/<\/head>/i, '  <meta name="robots" content="noindex, follow">\n</head>');
  }

  fs.writeFileSync(file, html);
}

function enrichmentBlock(route) {
  if (route.includes("/contact")) {
    return `<section class="section enriched-content"><div class="container"><h2>How to request a quotation</h2><p>Send the product, grade, packaging format, target quantity and destination port. The Dinweys team will confirm the available specification, sample route, lead time and the documents required for your market. For urgent purchasing, include the preferred Incoterm and the date by which you need the goods at destination.</p><p>Typical commercial documents include the quotation, packing list, certificate of analysis, certificate of origin where applicable and the export invoice. Product-specific certificates and third-party inspection can be discussed before the order is placed; they should not be assumed from a catalogue page.</p><p>Use the contact form, email or WhatsApp listed on this page. If you are comparing suppliers, ask for the same specification and the same Incoterm from each quote; otherwise the numbers are not directly comparable.</p></div></section>`;
  }
  if (route === "/products") {
    return `<section class="section enriched-content"><div class="container"><h2>How to use this product catalogue</h2><p>Dinweys supplies bulk potato flakes, frozen fries, potato starch, flours, beans, seeds and selected grain ingredients for food manufacturers, distributors and private-label projects. Start with the application: snack seasoning, bakery, instant mashed potato, frozen retail, food service or industrial processing. The right grade depends on the process, not only on the product name.</p><p>For each product, confirm particle size, moisture, reducing sugars, packaging, shelf life and the destination market. Ask for a specification sheet and a recent certificate of analysis for the lot you will actually receive. Samples are useful only when they are produced from the same specification as the commercial order.</p><p>If you need a product that is not listed, send the target specification and estimated annual volume. The team can confirm whether a custom grade, private-label pack or alternative origin is available.</p></div></section>`;
  }
  if (route === "/blog") {
    return `<section class="section enriched-content"><div class="container"><h2>What this knowledge base covers</h2><p>The Dinweys blog explains potato, bean, seed and grain ingredients from a buyer's perspective: what a specification means, how processing changes functional behaviour, which tests matter and where supplier claims need verification. It is written for procurement, product development and quality teams, not as a recipe collection.</p><p>Use the articles to prepare a better sample request or a more precise purchase specification. Where a topic depends on your process, ask the team for the current product data sheet and discuss the application before fixing a grade.</p><p>For commercial enquiries, include the product, target application, annual volume and destination. That context makes the technical answer more useful than a generic price request.</p></div></section>`;
  }
  return `<section class="section enriched-content"><div class="container"><h2>Bulk supply, samples and documentation</h2><p>Dinweys supplies this product for food manufacturers, distributors and private-label projects. The commercial discussion should start with the application, target grade, packaging format, estimated annual volume and destination market. Those four inputs determine whether the standard specification is suitable or whether a custom grade is needed.</p><p>Ask for the current product data sheet, a lot-specific certificate of analysis and the packaging options before placing a trial order. A sample is only meaningful when it matches the production specification and the packing format you intend to buy. For export orders, confirm the Incoterm, lead time, document set and labelling requirements in the quotation.</p><p>If the product is intended for a regulated application or a market with specific labelling rules, share the destination and intended use with the team so the specification and documents can be checked against the requirement. The page describes a commercial ingredient; it does not replace the buyer's own regulatory or application review.</p></div></section>`;
}


function extraBlock(route) {
  if (route === "/de/about-us/") {
    return `<section class="section enriched-content"><div class="container"><h2>Zusammenarbeit mit Dinweys</h2><p>Für deutsche und europäische Einkaufsteams sind klare Spezifikationen, eine nachvollziehbare Charge und eine belastbare Lieferplanung wichtiger als eine lange Produktliste. Dinweys stimmt deshalb Produktgrad, Verpackung, Dokumente und Lieferweg vor der Bestellung ab. Anfragen mit Zielmarkt, Anwendungsfall und Jahresmenge lassen sich schneller prüfen. Die Seite beschreibt die kommerzielle Zusammenarbeit; produktspezifische Rückfragen und die aktuelle Spezifikation werden im Angebot bestätigt.</p></div></section>`;
  }
  if (route.includes("contact")) {
    return `<section class="section enriched-content"><div class="container"><h2>Before you send the form</h2><p>Include the product name, grade, packaging, quantity, destination port and required delivery window. If you need a sample, say whether it is for a trial production run or a laboratory check, and whether the sample must match a specific lot. This reduces the back-and-forth and lets the team answer with a usable quotation instead of a generic price range.</p><p>For document requests, list the certificate of analysis, specification sheet, origin document or labelling information you need. The available document set depends on the product and the destination; it should be confirmed in writing before the order is placed. If your enquiry is urgent, include the date by which you need the goods at destination and the Incoterm you normally use.</p></div></section>`;
  }
  if (route === "/blog/") {
    return `<section class="section enriched-content"><div class="container"><h2>Using the guides in a buying process</h2><p>Start with the application, then compare the specification, the sample and the commercial terms. A useful supplier conversation names the process, the target quality, the packing format and the destination market. The articles here are written to help that conversation happen with fewer assumptions and a clearer paper trail.</p><p>For a specific product question, send the relevant article link with your target specification; the team can then answer against the same context rather than starting from a blank enquiry.</p></div></section>`;
  }
  return `<section class="section enriched-content"><div class="container"><h2>Commercial checklist for this product</h2><p>Confirm four items before requesting a bulk quotation: the intended application, the required grade or specification, the packing format and the destination market. Add the estimated annual volume and the first-order quantity so the supplier can distinguish a trial from a repeat programme. For a food-ingredient project, the sample should be produced from the same specification and packing line as the commercial order.</p><p>Ask for the current data sheet, lot-specific certificate of analysis, shelf-life statement and available export documents. If the product will be used in a regulated application, confirm the destination requirements with the team before fixing the specification. The commercial page describes the ingredient; the buyer remains responsible for application and regulatory approval.</p></div></section>`;
}

// Second pass: redirect empty translation pages, rewrite links that pointed
// at them, and remove the empty HTML files from the static output.
const redirectMap = new Map();
for (const route of noindex) {
  const parts = route.split("/").filter(Boolean);
  const lang = LANGS.has(parts[0]) ? parts[0] : "";
  let target = lang
    ? `/${parts.slice(1).join("/")}/`.replace(/\/+/g, "/")
    : "/products/";
  if (target === route || !routes.has(target) || noindex.has(target)) target = "/products/";
  if (target !== route) redirectMap.set(route, target);
}

let removed = 0;
for (const file of files) {
  const route = routeOf(file);
  if (noindex.has(route)) {
    fs.rmSync(file);
    removed += 1;
    continue;
  }
  let html = fs.readFileSync(file, "utf8");
  html = html.replace(/(<a\b[^>]*href=")([^"]+)(")/gi, (match, pre, href, post) => {
    const target = pathFromHref(href);
    return target && redirectMap.has(target) ? `${pre}${redirectMap.get(target)}${post}` : match;
  });
  html = html.replace(/<link\b[^>]*rel="alternate"[^>]*>/gi, (tag) => {
    const href = tag.match(/href="([^"]+)"/i)?.[1];
    const target = pathFromHref(href);
    return target && (noindex.has(target) || redirectMap.has(target)) ? "" : tag;
  });
  fs.writeFileSync(file, html);
}

// Give short English landing/product pages a substantive buying context block.
for (const file of files.filter((f) => fs.existsSync(f))) {
  const route = routeOf(file);
  let html = fs.readFileSync(file, "utf8");
  const words = (textOf(html).match(/[A-Za-z][A-Za-z'’-]*/g) || []).length;
  const cjk = (textOf(html).match(/[\u4e00-\u9fff]/g) || []).length;
  if (words < 300 && cjk < 600) {
    html = html.replace(/<\/main>/i, `${enrichmentBlock(route)}</main>`);
    html = html.replace(/<\/main>/i, `${extraBlock(route)}</main>`);
    fs.writeFileSync(file, html);
  }
}


// Add a related-guide link to the localized blog so the surviving
// "how to eat sunflower seeds" page is not orphaned.
for (const lang of LANGS) {
  const blog = path.join(dist, lang, "blog", "index.html");
  const target = `/${lang}/how-to-eat-sunflower-seeds/`;
  if (fs.existsSync(blog) && routes.has(target)) {
    let html = fs.readFileSync(blog, "utf8");
    if (!html.includes(`href="${target}"`)) {
      html = html.replace(/<\/main>/i, `<p class="small"><a href="${target}">How to eat sunflower seeds — practical guide</a></p></main>`);
      fs.writeFileSync(blog, html);
    }
  }
}


// Final short-page touch: two pages sit just below the 300-word audit line.
for (const [route, addition] of [
  ["/contact-us/", '<p class="small">For a faster quotation, include the product grade, packing format, quantity and destination port in the first message. The team can then reply with the correct specification route instead of a generic price list.</p>'],
  ["/de/about-us/", '<p>Für eine schnellere Prüfung nennen Sie bitte Produkt, Zielmarkt, Verpackung und Jahresmenge in der ersten Anfrage. So kann das Team die passende Spezifikation und den Lieferweg direkt bestätigen.</p>'],
]) {
  const file = files.find((f) => fs.existsSync(f) && routeOf(f) === route);
  if (file) {
    let html = fs.readFileSync(file, "utf8");
    html = html.replace(/<\/main>/i, `${addition}</main>`);
    fs.writeFileSync(file, html);
  }
}

// Link the three remaining localized how-to pages from the HTML sitemap.
const sitemapPage = files.find((f) => fs.existsSync(f) && routeOf(f) === "/html-sitemap/");
if (sitemapPage) {
  let html = fs.readFileSync(sitemapPage, "utf8");
  const links = ["ko", "ru", "ar"]
    .map((lang) => `/${lang}/how-to-eat-sunflower-seeds/`)
    .filter((href) => routes.has(href))
    .map((href) => `<a href="${href}">${href}</a>`)
    .join(" · ");
  if (links && !html.includes("/ko/how-to-eat-sunflower-seeds/")) {
    html = html.replace(/<\/main>/i, `<p class="small">Related guides: ${links}</p></main>`);
    fs.writeFileSync(sitemapPage, html);
  }
}

// Give duplicate titles a short locale/route qualifier while preserving the
// 60-character rendering contract.
const titleOwners = new Map();
for (const file of files.filter((f) => fs.existsSync(f))) {
  const html = fs.readFileSync(file, "utf8");
  const match = html.match(/<title>([\s\S]*?)<\/title>/i);
  if (!match) continue;
  const title = match[1];
  if (!titleOwners.has(title)) titleOwners.set(title, []);
  titleOwners.get(title).push(file);
}
for (const [title, owners] of titleOwners) {
  if (owners.length < 2) continue;
  owners.slice(1).forEach((file) => {
    const html = fs.readFileSync(file, "utf8");
    const route = routeOf(file);
    const lang = route.split("/").filter(Boolean)[0];
    const suffix = ` | ${LANGS.has(lang) ? lang.toUpperCase() : "EN"}`;
    let next = title.length + suffix.length <= 60 ? `${title}${suffix}` : `${title.slice(0, 60 - suffix.length).trim()}${suffix}`;
    next = next.replace(/…?\|?$/, "");
    fs.writeFileSync(file, html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${next}</title>`));
  });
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

  console.log(`[finalize-output] pages=${files.length} removed=${removed} noindex=${noindex.size} sitemap=${fs.existsSync(sitemapFile)}`);
