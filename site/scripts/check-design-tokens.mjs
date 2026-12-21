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

const allowed = new Set(hexOnLine(readFileSync(globalCss, 'utf8')).map(normalize));

const targets = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full);
    } else if (full.endsWith('.astro') || full.endsWith('.css')) {
      if (full !== globalCss) targets.push(full);
    }
  }
};
walk(srcDir);

let violations = 0;
for (const file of targets) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    for (const hex of hexOnLine(line)) {
      if (!allowed.has(normalize(hex))) {
        violations += 1;
        console.error(
          `${relative(root, file)}:${index + 1}: ${hex} not in src/styles/global.css allowlist`,
        );
      }
    }
  });
}

// The theme-color meta in Base.astro cannot read CSS vars, so it duplicates
// --color-cream by hand — assert the copy still equals the token.
const themeBlock = readFileSync(globalCss, 'utf8').match(/@theme\s*\{([\s\S]*?)^\}/m)?.[1];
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
    `\n${violations} hardcoded color(s) outside the token file. Reuse a token from src/styles/global.css (see site/DESIGN.md).`,
  );
  process.exit(1);
}

console.log(
  `Design tokens OK: no hardcoded hex outside src/styles/global.css (${targets.length} files scanned).`,
);
