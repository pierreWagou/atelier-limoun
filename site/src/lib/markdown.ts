import { marked } from 'marked';

// ~~ ~~ are owner editing notes, never public; strip before rendering.
export function renderCmsContent(content: string | null | undefined): string {
  if (!content) return '';
  const withoutNotes = content.replace(/~~[\s\S]*?~~/g, '');
  return marked.parse(withoutNotes, { async: false }) as string;
}
