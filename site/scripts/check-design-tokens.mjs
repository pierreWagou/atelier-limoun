import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const srcDir = join(root, 'src');
const globalCss = join(srcDir, 'styles', 'global.css');

const normalize = (hex) => {
  let h = hex.toLowerCase();
  if (h.length === 4) h = `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
  return h;
};

const hexOnLine = (line) => line.match(/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g) ?? [];

// Blank out comments so hex-like text in prose never counts (or allowlists):
// block and HTML comments first (newlines kept, so line numbers survive),
// then `//` line comments — a `//` after whitespace/`;`/line start, so
// `https://` URLs inside strings are left alone.
const stripComments = (text) => {
  const blank = (match) => match.replace(/[^\n]/g, ' ');
  return text
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .split('\n')
    .map((line) => line.replace(/(^|[\s;])\/\/.*$/, '$1'))
    .join('\n');
};

// Token blocks only: `@theme { ... }` and `@plugin ".../theme" { ... }` in
// global.css. Hexes elsewhere in that file (pinned dark daisy contents,
// livre d'or paper) must not self-certify template usage. Brace counting
// walks nesting (@keyframes inside @theme).
const themeBlocks = (css) => {
  const blocks = [];
  let cursor = 0;
  for (const match of css.matchAll(/@(theme|plugin)\b[^{]*\{/g)) {
    // A header inside an already-consumed block is not a token block.
    if (match.index < cursor) continue;
    let depth = 0;
    let end = match.index + match[0].length - 1;
    for (; end < css.length; end += 1) {
      if (css[end] === '{') depth += 1;
      else if (css[end] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    blocks.push({
      header: match[0],
      theme: match[1] === 'theme',
      body: css.slice(match.index + match[0].length, end),
    });
    cursor = end + 1;
  }
  return blocks;
};

const css = readFileSync(globalCss, 'utf8');
const blocks = themeBlocks(css);
const allowed = new Set(
  blocks.flatMap((block) => hexOnLine(stripComments(block.body))).map(normalize),
);
if (allowed.size === 0) {
  console.error('No hex tokens found in any @theme/@plugin block in src/styles/global.css.');
  process.exit(1);
}

const targets = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full);
    } else if (full.endsWith('.astro') || full.endsWith('.css') || full.endsWith('.ts')) {
      if (full !== globalCss) targets.push(full);
    }
  }
};
walk(srcDir);

let violations = 0;
for (const file of targets) {
  const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
  lines.forEach((line, index) => {
    for (const hex of hexOnLine(line)) {
      if (!allowed.has(normalize(hex))) {
        violations += 1;
        console.error(
          `${relative(root, file)}:${index + 1}: ${hex} not in a @theme/@plugin token block in src/styles/global.css`,
        );
      }
    }
  });
}

// The theme-color meta in Base.astro cannot read CSS vars, so it duplicates
// --color-cream by hand — assert the copy still equals the token.
const themeBlock = blocks.find((block) => block.theme)?.body;
const creamToken = themeBlock?.match(/--color-cream:\s*(#[0-9a-fA-F]{3,6})\b/)?.[1];
const themeMeta = readFileSync(join(srcDir, 'layouts', 'Base.astro'), 'utf8').match(
  /<meta name="theme-color" content="(#[0-9a-fA-F]{3,6})"\s*\/?>/,
)?.[1];
if (!creamToken || !themeMeta || normalize(creamToken) !== normalize(themeMeta)) {
  console.error(
    `theme-color meta (${themeMeta ?? 'missing'}) must equal --color-cream (${creamToken ?? 'missing'}) in src/styles/global.css.`,
  );
  process.exit(1);
}

if (violations > 0) {
  console.error(
    `\n${violations} hardcoded color(s) outside the token blocks. Reuse a token from src/styles/global.css (see site/DESIGN.md).`,
  );
  process.exit(1);
}

console.log(
  `Design tokens OK: no hardcoded hex outside the @theme/@plugin token blocks in src/styles/global.css (${targets.length} files scanned).`,
);
