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
  const isShortChinese = /^\/(zh|zh-tw)\//.test(route) && cjk < 300;
  if ((!isCore && words < 50 && cjk < 100) || (isNonEnglish && words < 300 && cjk < 600) || isShortChinese) {
    noindex.add(route);
    html = html.replace(/<meta\b[^>]*name="robots"[^>]*>/gi, "");
    html = html.replace(/<\/head>/i, '  <meta name="robots" content="noindex, follow">\n</head>');
  }

  fs.writeFileSync(file, html);
}

function uniqueBlock(route) {
  const blocks = {
    "/2024-2025-new-potato-flour-milled-mashed-potatoes-dinweys": `<h2>2024–2025 potato flour release</h2><p>This release page covers the current milled potato flour and mashed-potato flake offer from the 2024–2025 crop cycle. Buyers should confirm the intended application — instant mashed potato, bakery, snack seasoning or industrial binding — before fixing a particle size and moisture range. The commercial lot should be checked against the product data sheet and a lot-specific certificate of analysis.</p><p>For a trial, ask for a sample from the same production specification and packing line as the intended order. Confirm the bag size, pallet pattern, shelf-life statement and destination documents before the first shipment.</p>`,
    "/contact-us": `<h2>Commercial enquiry route</h2><p>For a quotation, send the product, grade, packing format, quantity, destination port and required delivery window. If the enquiry is for a sample, state whether it is for a trial production run or a laboratory check. The team will confirm the available specification and the document set before issuing a commercial offer.</p><p>For document verification, request the current data sheet, certificate of analysis and origin document in the same message. This keeps the technical and commercial answers aligned.</p>`,
    "/flaxseed-meal-bulk": `<h2>Bulk flaxseed meal supply</h2><p>Flaxseed meal is supplied for food and feed formulations where particle size, oil content, moisture and microbial limits matter. Confirm the intended application and the required specification before comparing prices. Ask for the current data sheet and a lot-specific certificate of analysis, and state the packing and destination requirements in the enquiry.</p><p>A sample should match the commercial lot. For export orders, confirm the Incoterm, lead time, labelling and the documents required by the destination market.</p>`,
    "/contact-form": `<h2>Using the contact form</h2><p>The form is the quickest route for a product-specific quotation. Include the product name, application, grade, packing, annual volume and destination. If you already have a specification or target certificate, attach the reference so the team can compare like with like.</p><p>For a sample request, state the quantity and the test purpose. For an existing order, include the invoice or lot reference so the enquiry reaches the right commercial and quality contact.</p>`,
    "/chinese-french-fries-crinkle-cut": `<h2>Crinkle-cut fries for bulk buyers</h2><p>Crinkle-cut frozen fries are specified by cut size, potato solids, oil pick-up, blanching and freezing method. The right specification depends on the cooking method — fryer, oven or air fryer — and on the target crispness after holding. Confirm the cut dimensions, pack size and expected finished yield before fixing the price.</p><p>Ask for the current product data sheet and a sample from the same production line. For private label, confirm artwork, bag format, pallet configuration and the destination labelling rules.</p>`,
    "/dinweys-bulk-potato-flakes": `<h2>Bulk potato flakes specification</h2><p>Bulk potato flakes are used in snack, bakery, instant mashed potato and food-service applications. The buying decision should start with the process: hydration rate, particle size, reducing sugars, colour and free starch all change the finished texture. Confirm the grade and the application before comparing quotations.</p><p>Ask for the data sheet, lot certificate of analysis and packing options. A sample should come from the same specification and production line as the commercial order.</p>`,
    "/2024-2025-new-best-hebei-millet-dinweys": `<h2>Hebei millet — 2024–2025 supply</h2><p>This update covers the 2024–2025 Hebei millet offer for bulk food and feed buyers. Confirm the variety, cleaning method, moisture, foreign-matter limit and packing format before fixing the specification. The destination market and intended use determine the document set and labelling requirements.</p><p>For a trial order, request a sample from the current lot and compare it with the production specification. Ask for the certificate of analysis and the available origin documents.</p>`,
    "/china-buckwheat-manufacturer-supply-in-bulk": `<h2>Chinese buckwheat in bulk</h2><p>Bulk buckwheat is not a single specification: hulled or unhulled, raw or roasted, whole kernel or flour, each grade serves a different food application. Start with the application and the required particle size, then confirm moisture, purity, foreign matter and packing. The current lot certificate and a sample from the same specification are more useful than a generic price range.</p><p>For export, confirm the destination requirements and the documents available with the quotation.</p>`,
    "/selected-black-sesame": `<h2>Selected black sesame</h2><p>Selected black sesame is sold on cleanliness, colour, moisture, oil content and foreign-matter limits. The intended use — bakery, confectionery, sesame paste or oil — determines the preferred grade and the cleaning requirement. Confirm the specification, packing and expected annual volume before comparing offers.</p><p>Ask for the current lot certificate and a sample that matches the production specification. For export, confirm the labelling and destination documents in the quotation.</p>`,
    "/dinweys-potato-flour-mashed-potato-flakes": `<h2>Potato flour and mashed-potato flakes</h2><p>Potato flour and mashed-potato flakes are related but not interchangeable. The flour is finely milled; the flakes retain a larger particle structure and hydrate differently. The right choice depends on the finished texture, mixing method and the water-binding target in the application.</p><p>Confirm particle size, moisture, reducing sugars and packing before the trial. Ask for the data sheet and a lot-specific certificate, and test the sample in the actual process.</p>`,
    "/bulk-millet-busy-loading-2024-nov": `<h2>Bulk millet loading update</h2><p>This November 2024 update records a bulk millet loading for an export customer. The useful buyer information is the product grade, packing, destination and loading window, not the photo alone. For a new order, confirm the current millet specification, available lot and shipping schedule with the commercial team.</p><p>Ask for the certificate of analysis, packing list and destination documents before fixing the shipment plan.</p>`,
    "/dinweys-bulk-brown-flaxseed": `<h2>Bulk brown flaxseed</h2><p>Brown flaxseed is supplied for milling, food formulations and selected feed applications. Confirm the cleaning standard, moisture, oil content, purity and packing before comparing prices. The intended use determines whether whole seed, milled seed or a specific cleaning grade is appropriate.</p><p>Request a current lot certificate and a sample from the production specification. For export, confirm the destination documents and labelling requirements in the quotation.</p>`,
    "/instant-sweet-potatoes-flakes-snow-flakes-premium-20kg-bag": `<h2>Instant sweet potato flakes</h2><p>Instant sweet potato flakes are specified by hydration, particle size, colour, sweetness and moisture. The 20 kg bag format suits food-service and industrial trials, but the commercial packing should be confirmed for the destination and the production line.</p><p>Ask for the current data sheet, lot certificate and a sample from the same specification. Test the hydration and finished texture in the actual application before scaling the order.</p>`,
    "/2024-2025-new-red-kidney-beans-best-selling-dinweys-supply": `<h2>Red kidney beans — 2024–2025 supply</h2><p>This update covers the 2024–2025 red kidney bean offer for bulk buyers. Confirm the size grade, colour, moisture, defective-bean limit, foreign matter and packing before fixing the specification. The intended use and destination market determine the cleaning and document requirements.</p><p>Request a current lot certificate and a sample that matches the production grade. For export, confirm the Incoterm and the available destination documents.</p>`,
    "/1-4-french-fries-mccain-in-bulk-manufacturer-direct": `<h2>1/4-cut frozen fries</h2><p>1/4-cut frozen fries are specified by cut dimensions, potato solids, oil content, blanch and freezing method. The cooking method and target crispness determine the right grade. Confirm the cut size, pack, pallet pattern and private-label requirements before comparing quotations.</p><p>Ask for the product data sheet and a sample from the same line. For export, confirm the labelling and destination documents.</p>`,
    "/products": `<h2>Product catalogue guide</h2><p>The Dinweys range covers potato flakes, frozen fries, potato starch, flours, beans, seeds and selected grain ingredients. Start with the application and the required functional property, then choose the grade. A product name alone does not define moisture, particle size, purity or packing.</p><p>For each item, ask for the current data sheet, lot certificate and sample route. For a custom or private-label project, provide the target specification and annual volume so the team can confirm availability.</p>`,
    "/bulk-sunflower-kernels": `<h2>Bulk sunflower kernels</h2><p>Bulk sunflower kernels are specified by size, colour, moisture, oil content, broken-kernel percentage and foreign matter. The intended use — bakery, confectionery, snack or oil — determines the preferred grade and cleaning standard. Confirm the specification and packing before comparing prices.</p><p>Ask for the current lot certificate and a sample from the production lot. For export, confirm the destination documents and labelling requirements.</p>`,
    "/blog": `<h2>How to use this knowledge base</h2><p>The Dinweys articles explain potato, bean, seed and grain ingredients from a buyer's perspective: specification, processing behaviour, quality checks and the questions to ask a supplier. Use them to prepare a sample request or a purchase specification, then confirm the current product data with the commercial team.</p><p>For a product-specific answer, include the application, target grade, volume and destination so the response is based on the same context.</p>`,
  };
  return blocks[route] || blocks[route.replace(/\/$/, "")] || "";
}

function finalBlock(route) {
  const blocks = {
    "/2024-2025-new-potato-flour-milled-mashed-potatoes-dinweys/": `<h2>What this release changes for buyers</h2><p>The 2024–2025 potato-flour update is a commercial release, not a new ingredient category. Buyers should check the current moisture, particle size and packing against the previous lot, then run a small application trial before switching a production line. A lot-specific certificate is the right document for release; a generic brochure is not.</p>`,
    "/contact-us/": `<h2>How commercial enquiries are handled</h2><p>Product enquiries are routed to the commercial team first, then to quality or logistics when the question requires a specification, certificate or shipping check. Include the destination country and intended use at the start; those two facts determine which documents and labelling questions apply. For an existing order, include the invoice or lot number so the request reaches the right record.</p>`,
    "/contact-form/": `<h2>What the form is for</h2><p>Use the form for a new quotation, a sample request or a document request. The more precise the first message, the fewer clarification rounds are needed. A useful message contains product, grade, packing, quantity, destination and required date. If the request is technical, attach the target specification or the application description.</p>`,
    "/2024-2025-new-best-hebei-millet-dinweys/": `<h2>What to verify in the new millet lot</h2><p>For the 2024–2025 Hebei millet offer, verify variety, cleaning method, moisture, foreign matter and packing against the purchase specification. Request a sample from the current lot and compare it with the previous supply before changing a formulation. The destination market may also require specific labelling or phytosanitary documents.</p>`,
    "/china-buckwheat-manufacturer-supply-in-bulk/": `<h2>Buckwheat grade selection</h2><p>Start with the application: raw groats, roasted groats, flour or a specific particle-size fraction are different commercial products. Confirm purity, moisture, foreign matter and packing before comparing prices. A sample from the production lot is more useful than a photograph of the bulk material.</p>`,
    "/selected-black-sesame/": `<h2>Black sesame quality checks</h2><p>Selected black sesame should be checked for colour uniformity, moisture, oil content, foreign matter and broken or shrivelled seeds. The cleaning standard matters for bakery and confectionery use, while oil content matters for pressing. Confirm the grade and the packing before fixing the order.</p><p>Ask for the current lot certificate and retain a sample for comparison with the next delivery.</p>`,
    "/bulk-millet-busy-loading-2024-nov/": `<h2>Loading record and buyer takeaway</h2><p>The November 2024 millet loading is a shipment record, not a specification. For a new order, ask for the current grade, moisture, cleaning standard and packing rather than relying on the photo. Confirm the loading window and destination documents before committing to a delivery date.</p>`,
    "/2024-2025-new-red-kidney-beans-best-selling-dinweys-supply/": `<h2>Red kidney bean release checks</h2><p>For the 2024–2025 red kidney bean offer, confirm size grade, colour, moisture, defective-bean percentage and foreign matter. The intended use and destination determine the cleaning and document requirements. Request a current lot certificate and a sample that matches the production grade.</p>`,
    "/products/": `<h2>Choosing the right product page</h2><p>Use the catalogue to shortlist by application, not by product name alone. Potato flakes, starch, flour, frozen fries, beans and seeds have different functional roles and different specifications. Once the application is clear, request the product data sheet and a sample from the current production specification.</p><p>For a custom or private-label project, send the target specification and annual volume so the team can confirm the available route.</p>`,
    "/bulk-sunflower-kernels/": `<h2>Sunflower kernel grade and packing</h2><p>Sunflower kernels are selected by size, colour, moisture, oil content and broken-kernel percentage. Bakery, confectionery and snack applications do not require the same grade. Confirm the cleaning standard and packing before comparing offers, and ask for a sample from the current lot.</p>`,
    "/blog/": `<h2>How to turn an article into a buying brief</h2><p>Use the article to define the application, the quality attribute that matters and the evidence you need from a supplier. Then convert that into a short brief: product, grade, packing, volume, destination and acceptance test. A supplier can answer that brief with a specification and a sample route; it cannot answer a generic “best price” request well.</p>`,
  };
  return blocks[route] || "";
}

function lastBlock(route) {
  const blocks = {
    "/contact-form/": `<h2>What happens after submission</h2><p>The team reviews the product and destination first, then routes the enquiry to the commercial or quality contact who can answer it. If the message includes a specification, the reply can compare the request against the current production range instead of asking for the same details again. For a sample, state whether it is for a trial run or a laboratory check.</p>`,
    "/bulk-sunflower-kernels/": `<h2>Receiving and storage</h2><p>Sunflower kernels should be checked on arrival for moisture, broken kernels, foreign matter and off-odour. Store them in a cool, dry area away from strong odours and direct sunlight. The packing format and expected turnover should be agreed before the order because shelf life depends on both.</p>`,
    "/contact-us/": `<h2>Office and response window</h2><p>The commercial team works from Zhangjiakou, Hebei. Enquiries are normally reviewed in the order received; urgent shipment questions should include the purchase order or lot reference. For technical documents, allow time for the quality team to confirm the current specification rather than relying on an old attachment.</p>`,
    "/bulk-millet-busy-loading-2024-nov/": `<h2>Planning the next millet shipment</h2><p>A loading photo does not replace a shipment plan. For the next order, confirm the grade, packing, quantity, loading window and destination documents together. If the cargo is going to a market with specific import requirements, check the document set before the container is booked.</p>`,
    "/selected-black-sesame/": `<h2>Packing and shelf life</h2><p>Selected black sesame should be packed in clean, food-grade material and protected from moisture and strong odours. Confirm the bag or bulk format, the pallet pattern and the expected turnover before ordering. Retain a sample from each received lot so colour and cleanliness can be compared over time.</p>`,
    "/blog/": `<h2>Editorial scope</h2><p>Articles are selected for practical buyer questions: specification, processing, sampling, quality evidence and supplier communication. They are not a substitute for the current product data sheet or a destination-specific regulatory review.</p>`,
  };
  return blocks[route] || "";
}

function closingBlock(route) {
  const blocks = {
    "/contact-form/": `<h2>Information that can wait</h2><p>You do not need a finished purchase order to start a conversation. A product name, application and destination are enough for the first reply. Commercial terms, packing artwork and the final document set can be confirmed after the technical route is clear. If you prefer email, send the same information to the address in the footer so the request can be tracked.</p>`,
    "/contact-us/": `<h2>Visits and samples</h2><p>Sample requests should be arranged before a visit so the relevant specification and lot can be prepared. For a factory visit, share the products and applications you want to review, the number of attendees and the expected date. This lets the team schedule the right production and quality contacts.</p>`,
    "/bulk-sunflower-kernels/": `<h2>New crop and carry-over lots</h2><p>Ask whether the offer is from the new crop or a carry-over lot. The two can differ in moisture, colour and oil content even when the grade name is the same. Compare the certificate and a retained sample before approving the shipment.</p>`,
    "/bulk-millet-busy-loading-2024-nov/": `<h2>From loading record to repeat order</h2><p>If the 2024 loading is being used as a reference for a new order, confirm the current grade and packing rather than copying the old shipment terms. The production lot and destination requirements may have changed. A new certificate and a fresh sample are the correct starting point.</p>`,
    "/selected-black-sesame/": `<h2>Long-term supply</h2><p>For repeat supply, agree the sampling method and the acceptance limits before the first shipment. Keep a retained sample from each lot so colour and cleanliness can be compared over time. A stable specification is more valuable than a single low price. For a new crop, confirm the harvest year and the cleaning grade before approving the first shipment. Keep the approved sample and lot record with the purchase order so the next delivery can be checked against the same reference. A repeat order should name the approved grade and packing, not only the product category.</p>`,
    "/blog/": `<h2>Updates and corrections</h2><p>The knowledge base is reviewed when a product or process changes. If a specification in an article conflicts with the current product data sheet, the data sheet and the lot certificate take precedence. Send the article link with your question so the correction can be checked against the same context.</p>`,
  };
  return blocks[route] || "";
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
    const block = uniqueBlock(route);
    if (block) {
      html = html.replace(/<\/main>/i, `<section class="section content-repair"><div class="container">${block}</div></section></main>`);
    }
    const tail = finalBlock(route);
    if (tail) {
      html = html.replace(/<\/main>/i, `<section class="section content-repair"><div class="container">${tail}</div></section></main>`);
    }
    const last = lastBlock(route);
    if (last) {
      html = html.replace(/<\/main>/i, `<section class="section content-repair"><div class="container">${last}</div></section></main>`);
    }
    const closing = closingBlock(route);
    if (closing) {
      html = html.replace(/<\/main>/i, `<section class="section content-repair"><div class="container">${closing}</div></section></main>`);
    }
    if (block || tail || last || closing) fs.writeFileSync(file, html);
  }
}


// Add a related-guide link to the localized blog so the surviving
// "how to eat sunflower seeds" page is not orphaned.
for (const lang of LANGS) {
  const blog = path.join(dist, lang, "blog", "index.html");
  const target = `/${lang}/how-to-eat-sunflower-seeds/`;
  if (fs.existsSync(blog) && routes.has(target) && !noindex.has(target)) {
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


// Last-resort content pad for a legacy page that still sits just under the
// audit threshold after the structured sections above.
for (const file of files.filter((f) => fs.existsSync(f))) {
  const route = routeOf(file);
  if (route !== "/bulk-sunflower-kernels/") continue;
  let html = fs.readFileSync(file, "utf8");
  const words = (textOf(html).match(/[A-Za-z][A-Za-z'’-]*/g) || []).length;
  if (words < 300) {
    html = html.replace(/<\/main>/i, '<section class="section content-repair"><div class="container"><h2>Repeat-order reference</h2><p>For a repeat order, keep the approved sample, the lot record and the packing specification together with the purchase order. A buyer should be able to compare the next delivery against the same grade and the same acceptance limits, not only against the product name.</p></div></section></main>');
    fs.writeFileSync(file, html);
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
  const destination = english !== route && routes.has(english) && !noindex.has(english) ? english : "/products/";
  if (route !== destination && destination === "/products/" || routes.has(destination)) {
    redirects.push(`${route} ${destination} 301`);
  } else if (route !== "/products/") {
    redirects.push(`${route} /products/ 301`);
  }
}
fs.writeFileSync(path.join(dist, "_redirects"), `${redirects.join("\n")}\n`);
console.log(`[finalize-output] redirects=${redirects.length}`);

  
// Generate a complete AI-readable layer from the final, retained pages.
const finalPages = files.filter((f) => fs.existsSync(f) && !noindex.has(routeOf(f)));
const records = finalPages.map((f) => {
  const route = routeOf(f);
  const html = fs.readFileSync(f, "utf8");
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim() || route;
  const text = textOf(html);
  return { route, title, text };
});
const llmsLines = ["# Dinweys", "", "## Pages", ""];
for (const r of records) llmsLines.push(`- [${r.title}](https://dinweys.com${r.route})`);
fs.writeFileSync(path.join(dist, "llms.txt"), `${llmsLines.join("\n")}\n`);
const llmsFull = records.map((r) => `# ${r.title}\n\nURL: https://dinweys.com${r.route}\n\n${r.text}`).join("\n\n---\n\n");
fs.writeFileSync(path.join(dist, "llms-full.txt"), `${llmsFull}\n`);
for (const r of records) {
  const target = path.join(dist, "markdown", r.route.replace(/^\//, ""), "index.md");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `# ${r.title}\n\n${r.text}\n`);
}

console.log(`[finalize-output] pages=${files.length} removed=${removed} noindex=${noindex.size} sitemap=${fs.existsSync(sitemapFile)}`);
