# Dinweys.com — Full Content Audit

Date: 2026-12-05  
Site: https://dinweys.com  
Repo: `/root/.openclaw/workspace/repos/dinweys`  
Mode: read-only content audit; no page content changed.

## 1. Scope and inventory

Source pages: 797  
Built pages: 602  
301 redirects: 195  
Sitemap URLs: 602  
Languages: 13

| Language | Pages |
|---|---:|
| English | 76 |
| Portuguese | 53 |
| Spanish | 53 |
| French | 53 |
| Italian | 53 |
| German | 53 |
| Chinese | 52 |
| Traditional Chinese | 52 |
| Japanese | 45 |
| Russian | 36 |
| Thai | 28 |
| Korean | 25 |
| Arabic | 23 |

The 195 missing source pages are not silently deleted: they are emitted as 301 redirects and removed from the sitemap.

## 2. Technical content integrity

```text
Title >60: 0
Description >160: 0
Missing title/description/canonical: 0
H1 != 1: 0
Duplicate titles: 0
Broken internal links: 0
Orphan pages: 0
Hreflang missing targets: 0
Sitemap/page mismatch: 0
JSON-LD parse errors: 0
```

Schema inventory:

```text
Organization: 602
WebSite: 602
BreadcrumbList: 602
Article: 505
FAQPage: 108
Product: 17
```

However, technical cleanliness does not prove content completeness.

## 3. Content depth

Rendered page distribution:

```text
300–800 words: 141
800–1,500 words: 244
1,500+ words: 146
under 300 words: 0 (site-scan metric)
```

By language, English pages average about 889 words; Portuguese 1,299; Spanish 1,320; French 1,414; Italian 1,172; German 1,155.

Chinese/Traditional Chinese custom CJK check:

```text
102 pages
CJK characters: 40–2,782
Mean: 896
Median: 614
Pages under 300 CJK chars: 20
```

The site-scan language classifier reports 71 CJK pages, while a direct zh/zh-tw scan finds 102. The difference is a classifier disagreement; the direct CJK check is the more conservative content signal.

## 4. Redirect integrity

```text
301 rules: 195
Unique sources: 195
Bad destinations: 12
```

All 12 bad destinations point to the removed `/beans/` route:

```text
/ar/beans/ → /beans/
/de/beans/ → /beans/
/es/beans/ → /beans/
/fr/beans/ → /beans/
/it/beans/ → /beans/
/ja/beans/ → /beans/
/ko/beans/ → /beans/
/pt/beans/ → /beans/
/ru/beans/ → /beans/
/th/beans/ → /beans/
/zh/beans/ → /beans/
/zh-tw/beans/ → /beans/
```

This is a P0 redirect defect: those URLs will redirect to a missing page.

## 5. Duplication

English pages:

```text
Pairs ≥0.50 Jaccard: 15
Maximum: 0.74
```

Top pairs:

```text
0.740  /contact-us ↔ /contact-form
0.673  /ko ↔ /it
0.637  /selected-black-sesame ↔ /bulk-sunflower-kernels
0.633  /2024-2025-new-potato-flour... ↔ /dinweys-potato-flour...
0.615  /bulk-millet... ↔ /bulk-sunflower-kernels
0.587  /selected-black-sesame ↔ /bulk-millet...
```

Repeated long sentences:

```text
714 repeated long-sentence instances
Maximum repetition: 16 pages for a single sentence
```

The repeated "commercial checklist" enrichment block is the main cause. It improves word count but creates near-duplicate content across product pages.

## 6. AI / mechanical texture

English corpus counts:

```text
comprehensive: 82
However: 48
Moreover: 18
Furthermore: 7
In conclusion: 4
It is important to: 9
professional manufacturer / leading manufacturer / trusted supplier: 12
```

This is no longer a low-AI-signal corpus. The repeated enrichment copy and the high `comprehensive`/`However` counts are P1/P2 editorial issues.

## 7. Citation and source quality

Average external links per page:

```text
English: 0.5
Portuguese: 0.4
Spanish: 0.5
French: 0.6
Italian: 0.5
German: 0.5
Chinese: 0.5
Japanese: 0.3
Russian: 0.3
Thai: 0.5
Korean: 0.4
Arabic: 0.6
```

This is very low for technical and commercial content. Most pages describe specifications, applications or purchasing claims without a linked source. The content is useful but not evidence-dense.

## 8. Authorship and dates

Named author metadata is present on the article pages, predominantly `Martin.Wang`; dates are present on the main article set. Static product and legal pages do not consistently carry an editorial byline, which is expected for catalogue pages but should be considered when judging E-E-A-T.

## 9. AIO / machine-readable layer

```text
llms.txt: exists, 1,448 bytes, 9 URLs
llms-full.txt: absent
Markdown mirrors: absent from the build output
```

The AIO layer is partial. `llms.txt` exists but is too small to represent 602 pages, and there is no full Markdown corpus.

## 10. Priority findings

### P0

1. 12 redirects point to the removed `/beans/` route.
2. The site cannot be called "content complete" while those redirects are broken.

### P1

1. 15 English pages have ≥0.50 duplicate similarity.
2. 20 Chinese pages are below 300 CJK characters.
3. The repeated commercial-checklist block is visible on up to 16 pages.
4. External citation density is below one link per page.

### P2

1. High mechanical-word counts: `comprehensive` 82, `However` 48.
2. `llms-full.txt` and Markdown mirrors are missing.
3. The EN 76-page set is much smaller than the 53-page translation sets; content ownership across languages needs an explicit policy.

## 11. Verdict

The site now has a clean technical shell:

```text
0 broken links
0 orphans
0 missing metadata
0 H1/title/description violations
602/602 sitemap pages
```

But content is not fully complete:

```text
12 broken redirect destinations
15 duplicate English pairs
20 short Chinese pages
16 repeated commercial blocks
low citation density
partial AIO layer
```

Final assessment: **technical content integrity is strong; editorial uniqueness, Chinese depth, redirect targets and evidence density are not yet complete.**
