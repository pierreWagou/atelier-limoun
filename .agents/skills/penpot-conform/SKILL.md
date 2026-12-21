---
name: penpot-conform
description: Make the Astro site identical to the Penpot design (page structure, type sizes, colors, spacing, mobile layout). Load when the user asks to conform a page or the whole site to Penpot, replicate a design, or fix visual drift between Penpot and the site.
---

## Preconditions

Penpot is **read-only** — never create, update, or delete Penpot content. All reads go through the `penpot` MCP server (`execute_code` runs in the plugin context, `export_shape` for visuals). **That MCP server is not currently configured in this repo** (checked `~/.config/opencode/opencode.json` and repo `.opencode/opencode.json` — no `penpot` server entry): Pierre must configure it before this skill can run; do not assume a location for the config.

Before doing anything, verify the plugin link is alive:

```js
await tools.penpot.execute_code({code: `return penpotUtils.getPages().map(p => p.name);`})
```

`No Penpot instance connected for user token` means the user must reconnect the Penpot desktop app with the MCP plugin — a dead end for the agent, ask and wait. (A `ReferenceError: Unknown identifier 'penpotUtils'` means *you* called it in the wrong runtime: it only exists inside `tools.penpot.execute_code`, never in a generic code sandbox — that error never reaches the server, so nothing appears in its log.)

Reference boards are `Desktop 1440` and `Mobile 375` on each page.

## Recipe: extract the design

Work page by page. Run one page at a time; each call is self-contained:

```js
// 1. Boards and copy inventory (defensive: pg.root lives on the prototype,
//    shapeStructure/findShapes can throw on odd pages — isolate per page)
const pg = penpotUtils.getPageById(penpotUtils.getPages().find(p => p.name === "PAGE").id);
const desk = penpotUtils.findShapes(s => s.name === "Desktop 1440", pg.root)[0];
const struct = penpotUtils.shapeStructure(desk, 2);           // section boards
const texts = penpotUtils.findShapes(s => s && s.type === 'text', desk)
  .map(t => ({chars: String(t.characters||'').slice(0,110).split('\n').join(' / '),
    font: t.fontFamily, size: t.fontSize, weight: t.fontWeight,
    fill: (t.fills||[]).map(f=>f.fillColor).join(','), align: t.align}));
```

```js
// 2. Geometry + fills for a section (band colors, card sizes, radii)
const band = desk.children.find(c => c.name === "BAND NAME");
({w: band.width, fills: band.fills?.map(f=>f.fillColor),
  cards: band.children.filter(c=>c.type==='board').map(c=>({name:c.name,
    w:Math.round(c.width), fills:c.fills?.map(f=>f.fillColor), radius:c.borderRadius}))})
```

```js
// 3. Visual check — export the board, then read the PNG
await tools.penpot.export_shape({shapeId: "<Desktop|Mobile board id>", format: "png"});
```

```js
// 4. Tokens (usually already mirrored in global.css — confirm, don't duplicate)
penpotUtils.tokenOverview()
```

## Measurement rules (learned the hard way)

- **Compute text-to-text gaps from text bounds** (`t.x + t.width` → next `t.x`). Never trust a flex `columnGap` — nav items with 16px board padding + 8px gap read as 40px visual gaps.
- Coordinates are page-absolute: **subtract the board's `x`** for in-board positions.
- Fills are arrays of `{fillColor, fillOpacity, fillImage}`; `strokes` likewise. Empty fills array = transparent.
- Mobile type is always smaller — record both, implement mobile-first (`base` = mobile px, `md:` = desktop px).
- Text `characters` truncate at ~110 chars; `mixed` font/size means styled runs — read the export instead.

## Design → site mapping

| Penpot section | Site file |
|---|---|
| Header / nav / footer | `site/src/layouts/Base.astro` (+ `SocialLinks.astro`) — shared by every page, so chrome changes need full-route captures |
| Hero split / gold hero band | `site/src/pages/*.astro` + `ServicePage.astro` |
| Steps / offres (formules+détails) / livre d'or | `site/src/components/{Steps,Offres,LivreOr}.astro` |
| Gallery views | `site/src/components/{MuseumWall,ArtWall,Carousel}.astro` |
| CTA band | `site/src/components/CtaContact.astro` |
| Contact form + date picker | `contact.astro` + `DatePicker.astro` (JS-built cells styled in `global.css`) |
| Gallery mosaic | `galerie/index.astro` (no detail route) |
| Generic pages | `[slug].astro` |

## CMS contract (see the `cms` skill for the full model)

Copy is never hardcoded. A design slot with no CMS field means **adding** one, in one change: component schema → `site/src/lib/strapi.ts` interface → seed/backfill in `cms/src/index.ts` → populate in the query. Creating or reorganising CMS **entries** to fit the design is also allowed (new prestation/galerie entries, ordering, media placement) — structure, not copy: seed them with the design's text, keep the owner's published copy verbatim, publish what the site reads, delete what the site no longer renders. Populate pitfalls: never mix string form (`populate=x`) with object form (`populate[y][populate]=*`) in one query string (400 `Invalid key`); media fields need `populate[field]=true`, components need `populate[comp][populate]=*`. Writes go to `strapi-local` only; staging/prod are read-only.

## Responsive

Mobile-first utilities: unprefixed value = Mobile 375 spec, `md:` value = Desktop 1440 spec. Stacked sections on mobile (`.hero-split`, grids) instead of squeezing. Check intermediate widths by eye, not by rule.

## Gates (all must pass before finishing)

Per `site/AGENTS.md` and repo rules: `mise run lint`, `mise run lint:ansible`, `mise run check`, `mise run test`, `npm run check:design --prefix site`, `npm run test:e2e -- e2e/design.spec.ts` (no overflow, no overlap, h1 in viewport at 1440px and 375px). Then full-page captures at both widths for every touched route (at minimum `/`, `/toiles`, `/papeterie`, `/contact`, `/a-propos`, `/galerie`), `read` every PNG, and fix what the checklist flags. E2E specs assert plumbing against demo seed content — keep them independent of owner-edited copy (no hardcoded labels).

## Non-goals

- Never restyle Penpot to match the site, or route design feedback anywhere but to the user.
- Never invent editorial copy to fill a design slot — render conditionally and let the owner fill it. (Structural entries are fine per the CMS contract above; words are not.)
- Stale-looking Penpot pages (old chrome on one page while the rest moved on) are designer oversights: implement the shared chrome, follow the page's content layout, and flag it to the user.
