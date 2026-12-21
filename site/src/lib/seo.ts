// SEO helpers: derive meta descriptions from CMS richtext without a schema change.
// Content stays in Strapi; the site only strips markup and truncates.
export function plainText(content: string | null | undefined): string {
  if (!content) return '';
  const withoutNotes = content.replace(/~~[\s\S]*?~~/g, '');
  const withoutTags = withoutNotes.replace(/<[^>]*>/g, ' ');
  return withoutTags.replace(/\s+/g, ' ').trim();
}

export function excerptOf(content: string | null | undefined, max = 155): string | undefined {
  const text = plainText(content);
  if (!text) return undefined;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  // Prefer ending on a complete sentence over an ellipsis mid-thought.
  const sentenceEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (sentenceEnd > max * 0.6) return cut.slice(0, sentenceEnd + 1).trimEnd();
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max - 30 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
