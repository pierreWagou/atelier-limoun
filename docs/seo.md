# SEO

How `atelierlimoun.fr` gets referenced (and stays referenced). The short version: static HTML, honest metadata derived from CMS fields, staging invisible. This page is the full picture — implementation pointers for devs, rules for the owner.

## How referencing works here

```mermaid
graph TD
    E[owner edits in Strapi] --> P[Publish]
    P --> R[site rebuild, content baked into HTML]
    R --> G[Googlebot crawls static pages]
    G --> I[indexed with title, description, image]
```

Three consequences of the static architecture:

1. **Google sees the final HTML.** No JavaScript rendering, no API calls at request time — every page is complete markup. That's the whole SEO advantage of this stack.
2. **Nothing is indexed until a rebuild finishes.** Editing in Strapi changes the CMS, not the site; publishing triggers the rebuild (see [Deployment](/deploy)). A change is SEO-live minutes after Publish, not seconds.
3. **Metadata comes from content fields, not an SEO plugin.** There are no `seoTitle`/`seoDescription` fields — titles, descriptions, and slugs are derived from the editorial fields the owner already fills. Less to maintain, but it means sloppy content *is* sloppy SEO.

## What's implemented

| Mechanism | Where | Code |
|---|---|---|
| One `<h1>` per page, semantic sections, `lang="fr"` | every route | `site/src/layouts/Base.astro`, pages |
| `<title>` (`page — Atelier Limoun`) + `<meta description>` | every route | `Base.astro` (falls back to the global tagline when a page has none) |
| Canonical URL per page | every route | `Base.astro` (`Astro.url` + `Astro.site`) |
| Open Graph (`fr_FR`, title, description, url, image) + Twitter cards | every route | `Base.astro` |
| `LocalBusiness` JSON-LD (name, url, email, phone, address, social `sameAs`) | every route | `Base.astro` |
| `sitemap-index.xml` with all routes | build output | `@astrojs/sitemap` in `site/astro.config.mjs` |
| `robots.txt` (crawlable everywhere, Sitemap pointer) | build output | `site/public/robots.txt` |
| IndexNow push on publish (Bing et al, prod only) | CMS publish subscriber | `cms/src/api/shared/indexnow.ts`, key file `site/public/<key>.txt` |
| `X-Robots-Tag: noindex, nofollow` on staging only | middleware, host-conditional (`/preview` always) | `site/src/middleware.ts`, `site/src/pages/preview.astro` |
| Description helpers (strip `~~notes~~` + markup, truncate ~155 chars) | build-time | `site/src/lib/seo.ts` (`plainText`, `excerptOf`) |

Guarded by `site/e2e/seo.spec.ts`: canonical/OG/JSON-LD presence, per-page descriptions, robots + sitemap serving.

## Strapi's role: field → output

| CMS field | Becomes |
|---|---|
| `title` (all types) | `<title>`, `<h1>`, nav label |
| `subtitle` (home), `excerpt` (prestation), `description` (galerie), `intro`/`content` (pages, contact) | `<meta description>`, OG description |
| `slug` | URL path and canonical |
| `heroImage` / `coverImage` (+ `alternativeText` in the media library) | OG image, `<img>` + `alt` |
| `siteName`, `tagline`, contact fields, `address`, `socialLinks` (global) | title suffix, description fallback, JSON-LD |

Every field documents itself in the admin in French — the hint under each input says where it appears and whether it feeds Google. That is the primary documentation; this page is the why behind it.

## Staging is invisible, prod is canonical

- Staging responses carry `X-Robots-Tag: noindex, nofollow` (mirrors what Vercel/Netlify do for previews). `robots.txt` deliberately stays crawlable so crawlers can read that header — a `Disallow` would hide it and leave URL-only entries in the index.
- Canonicals always point at the prod domain, even on staging, consolidating ranking signals.
- If a staging URL ever shows up in results, request removal in Search Console — the header prevents re-inclusion.

## Verification

```bash
# Staging sends noindex, prod sends nothing
curl -sI https://staging.atelierlimoun.fr/ | grep -i x-robots-tag
curl -sI https://atelierlimoun.fr/ | grep -i x-robots-tag  # expect no output

# Sitemap lists all routes (prod URLs, even on staging — intended)
curl -s https://atelierlimoun.fr/sitemap-0.xml | grep -o '<loc>[^<]*</loc>'
```

In Search Console: check coverage after launch, and inspect any URL whose snippet looks wrong — the snippet comes from the CMS description fields above.

## Owner rules

1. Fill in every description/intro field — it's the Google snippet.
2. Never rename a published `slug` — it breaks links and indexed URLs.
3. Set `alternativeText` on cover images in the media library.
4. Preview before announcing: open the published page via the admin Preview button.
5. Details in French: [Guide d'édition](/edit).
