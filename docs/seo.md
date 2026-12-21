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
3. **Metadata comes from CMS fields, not an SEO plugin.** Home, Service, Page, and Contact carry dedicated `seoTitle` / `seoDescription` / `seoImage` / `seoNoIndex` fields (plus `gallerySeoTitle` / `gallerySeoDescription` and `defaultSeoImage` on Global); when a page leaves them empty, `Base.astro` falls back to the editorial title/tagline. Sloppy content *is* sloppy SEO either way — fill the SEO fields (or the editorial ones they fall back to) deliberately.

## What's implemented

| Mechanism | Where | Code |
|---|---|---|
| One `<h1>` per page, semantic sections, locale-aware `lang` (`fr`/`en`) | every route | `site/src/layouts/Base.astro`, pages |
| `<title>` (`page — Atelier Limoun`) + `<meta description>` | every route | `Base.astro` (`seoTitle`/`seoDescription` when set, else editorial fields, else the global tagline) |
| Canonical URL per page + `hreflang` alternates (`fr`, `en`, `x-default` → French) | every route | `Base.astro` (`Astro.url` + `Astro.site`) |
| Open Graph (`fr_FR`/`en_US` by locale, `og:locale:alternate` for the other, title, description, url, image) + Twitter cards | every route | `Base.astro` |
| `LocalBusiness` JSON-LD (name, url, email, phone, address, social `sameAs`) | every route | `Base.astro` |
| `sitemap-index.xml` with all routes except `/preview`, legal notices (both locales), and 404s | build output | `@astrojs/sitemap` filter in `site/astro.config.mjs` |
| `robots.txt` (crawlable everywhere, Sitemap pointer) | build output | `site/public/robots.txt` |
| IndexNow push on publish (Bing et al, prod only) | CMS publish subscriber | `cms/src/api/shared/indexnow.ts`, key file `site/public/<key>.txt` |
| `X-Robots-Tag: noindex, nofollow` on staging only | `staging-noindex` Cloudflare Worker (`/preview` additionally always) | Cloudflare Worker (see [Deployment](/deploy) §2); `site/src/middleware.ts` stays as defense in depth for SSR routes, `site/src/pages/preview.astro` sets its own |
| Description helpers (strip `~~notes~~` + markup, truncate ~155 chars) | build-time | `site/src/lib/seo.ts` (`plainText`, `excerptOf`) |

Guarded by `site/e2e/seo.spec.ts`: canonical/OG/JSON-LD presence, per-page descriptions, robots + sitemap serving.

## Strapi's role: field → output

| CMS field | Becomes |
|---|---|
| `title` (all types) | `<title>`, `<h1>`, nav label |
| `subtitle` (home), `excerpt` (Service), `description` (galerie), `intro`/`content` (pages) | `<meta description>`, OG description (fallback when the SEO fields are empty) |
| `seoTitle` / `seoDescription` / `seoImage` / `seoNoIndex` (home, Service, Page, Contact); `gallerySeoTitle` / `gallerySeoDescription` / `defaultSeoImage` (Global) | `<title>`, meta description, OG image, noindex flag (consumed in `Base.astro`) |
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
