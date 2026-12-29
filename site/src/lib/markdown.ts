import { marked } from 'marked';

export function renderCmsContent(content: string | null | undefined): string {
  if (!content) return '';
  const withoutNotes = content.replace(/~~[\s\S]*?~~/g, '');
  return marked.parse(withoutNotes, { async: false }) as string;
}
