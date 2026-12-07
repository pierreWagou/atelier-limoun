import { describe, expect, it } from 'vitest';

import { renderCmsContent } from './markdown';

describe('renderCmsContent', () => {
  it('returns an empty string for missing content', () => {
    expect(renderCmsContent(null)).toBe('');
    expect(renderCmsContent(undefined)).toBe('');
    expect(renderCmsContent('')).toBe('');
  });

  it('renders markdown headings and emphasis', () => {
    const html = renderCmsContent('# Bonjour\n\n**gras** et *italique*');
    expect(html).toContain('<h1>Bonjour</h1>');
    expect(html).toContain('<strong>gras</strong>');
  });

  it('strips ~~author notes~~ but keeps surrounding text', () => {
    const html = renderCmsContent('Visible ~~mettre une photo ici~~ suite');
    expect(html).toContain('Visible');
    expect(html).toContain('suite');
    expect(html).not.toContain('mettre une photo');
    expect(html).not.toContain('~~');
  });

  it('strips multi-line notes', () => {
    const html = renderCmsContent('Avant\n~~note\nsur deux lignes~~\nAprès');
    expect(html).toContain('Avant');
    expect(html).toContain('Après');
    expect(html).not.toContain('deux lignes');
  });

  it('renders existing HTML content untouched', () => {
    const html = renderCmsContent('<p>Page de démonstration.</p>');
    expect(html).toContain('<p>Page de démonstration.</p>');
  });
});
