# Dinweys Product Content Analysis — Pillar + Cluster Plan

Date: 2026-12-05  
Repo: `/root/.openclaw/workspace/repos/dinweys`  
Scope: product-led content expansion for SEO, AIO and buyer journeys.

## 1. Product inventory

The catalogue contains 17 product records in four commercial families:

| Family | Products | Current content strength |
|---|---:|---|
| Potato ingredients | 5 | Potato flakes, potato flour, sweet potato flakes, 1/4 fries, crinkle-cut fries |
| Beans & pulses | 2 | Red kidney beans, fava/broad beans |
| Seeds & kernels | 7 | Sunflower kernels, black sesame, brown flaxseed, hulled flaxseed, flax hulls, flax meal, flax gum, milk thistle |
| Grains & millets | 3 | Quinoa, buckwheat, Hebei millet |

The product pages are transaction-oriented: specifications, applications, packing and CTA. The article library is strong in explainers and comparisons, but until this batch it had no product-family pillar pages that organize those articles into a buying path.

## 2. Pillar pages created

| Pillar | URL | Products covered | Existing clusters linked |
|---|---|---|---|
| Potato Ingredients | `/potato-ingredients/` | 5 | 7+ articles |
| Beans & Pulses | `/beans-pulses/` | 2 | 6 articles |
| Seeds & Kernels | `/seeds-kernels/` | 8 | 10+ articles |
| Grains & Millets | `/grains-millets/` | 3 | 6+ articles |

Each pillar includes:

- answer-first introduction;
- product-family table;
- specification/decision guidance;
- product links;
- cluster links;
- visible FAQ;
- `CollectionPage` + `FAQPage` + `BreadcrumbList` schema.

## 3. Cluster map

### Potato

```text
Pillar: /potato-ingredients/
Clusters:
  /what-is-potato-flakes-what-are-the-uses/
  /potato-flakes-and-granules/
  /how-to-make-dehydrated-potato-flakes/
  /potato-deep-processing/
  /functional-benefits-of-potato-ingredients/
  /instant-mashed-potatoes-nutrition-something-you-must-know-now/
  /french-fries-hs-code-20041000-more-useful-information-for-importers/
```

Gaps for next cluster batch:

```text
potato flakes vs potato flour vs potato starch
frozen fry cut specification guide
potato flake applications by snack type
potato ingredient defects and COA checks
```

### Beans & pulses

```text
Pillar: /beans-pulses/
Clusters:
  /what-are-red-kidney-beans/
  /are-kidney-beans-good-for-you/
  /red-beans-vs-kidney-beans/
  /broad-beans-vs-kidney-beans-what-are-the-differences/
  /fava-beans-nutrition-facts-a-suppliers-insight-into-protein-fiber-and-functional-value/
  /where-to-buy-fava-beans-a-guide-to-sourcing-from-hebei-china/
```

Gaps:

```text
red kidney bean size grades
fava bean split and processing specification
bean lot acceptance checklist
```

### Seeds & kernels

```text
Pillar: /seeds-kernels/
Clusters:
  /what-are-sunflower-seeds/
  /sunflower-seeds-for-planting-vs-consumption/
  /do-sunflower-seeds-go-bad-an-in-depth-guide-on-spoilage-types-causes-and-safe-storage/
  /what-is-black-sesame-how-much-do-you-know-about-it/
  /black-sesame-vs-white-sesame-what-are-the-differences-and-uses/
  /is-flaxseed-gluten-free-the-details-you-must-know/
  /flaxseeds-kernel-vs-hull-what-are-the-differences-in-use/
  /flaxseed-hulls-benefits-nutrition-applications-and-market-insights/
  /milk-thistle-seed-best-price-in-china-whole-sale/
```

Gaps:

```text
flaxseed kernel vs hull vs meal vs gum — decision guide
black sesame grade and cleaning specification
sunflower kernel size and defect specification
milk thistle botanical identity and documentation
```

### Grains & millets

```text
Pillar: /grains-millets/
Clusters:
  /is-quinoa-and-korralu-same/
  /can-quinoa-expire/
  /is-quinoa-chametz/
  /is-buckwheat-a-grain-or-a-seed-you-must-guess-wrong/
  /is-buckwheat-chametz/
  /where-to-buy-quinoa-in-bulk-and-why-purchase-from-china/
```

Gaps:

```text
quinoa colour types and saponin treatment
buckwheat raw vs roasted vs flour
millet grade and cleaning standard
gluten-free claim evidence for grains
```

## 4. Internal linking model

```text
/products/
  ├─ /potato-ingredients/
  │   ├─ 5 product pages
  │   └─ 7+ potato articles
  ├─ /beans-pulses/
  │   ├─ 2 product pages
  │   └─ 6 bean articles
  ├─ /seeds-kernels/
  │   ├─ 8 product pages
  │   └─ 10+ seed articles
  └─ /grains-millets/
      ├─ 3 product pages
      └─ 6+ grain articles
```

Every pillar links down to products and clusters, sideways to the other three pillars, and back to `/products/`. Product pages already link to related products; the next batch should add reciprocal links from the strongest articles back to their family pillar.

## 5. AIO structure

Every pillar uses:

```text
H1
short answer paragraph
product-family table
selection/specification sections
FAQ (3 visible Q&A)
related-pillar links
CollectionPage + FAQPage + BreadcrumbList
```

The build also generates:

```text
llms.txt
llms-full.txt
Markdown mirror for every retained page
```

## 6. Expansion order

### P0 — now complete

```text
4 product-family pillars
products page category cards
cluster links in each pillar
schema + AIO output
```

### P1 — next 8 cluster pages

```text
1. potato flakes vs potato flour vs starch
2. frozen fry cut specification guide
3. red kidney bean size grades
4. fava bean processing specification
5. flaxseed kernel vs hull vs meal vs gum
6. black sesame grade/cleaning guide
7. quinoa types and saponin treatment
8. buckwheat raw vs roasted vs flour
```

### P2 — commercial decision content

```text
COA and lot acceptance guide
private-label packing guide for potato and seeds
Incoterm and export document guide
seasonal availability and crop-year guide
```

## 7. Success criteria

```text
Pillar pages: 500+ words, 6+ H2 sections, FAQ, 8–12 internal links
Cluster pages: 600–1,200 words, one decision table, 3 FAQ
Each pillar: at least 3 product links and 6 cluster links
Each new page: title ≤60, description ≤160, one H1
Build: no broken links, no orphans, sitemap and AIO files regenerate
```

## 8. Current result

```text
New pillar pages: 4
New product-family cards: 4
Product records covered: 17
Existing cluster articles linked: 25+
Build pages: 558
Sitemap URLs: 558
```

The site now has a product-led pillar layer. The next content step is to write the eight P1 cluster pages rather than add more category-level pages.
