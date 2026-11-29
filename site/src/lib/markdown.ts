import { marked } from 'marked';

// The owner writes page content in markdown and leaves herself `~~editing
// notes~~`. Notes must never reach the public site, so strip them first,
// then render the remaining markdown to HTML.
export function renderCmsContent(content: string | null | undefined): string {
  if (!content) return '';
  const withoutNotes = content.replace(/~~[\s\S]*?~~/g, '');
  return marked.parse(withoutNotes, { async: false }) as string;
}
