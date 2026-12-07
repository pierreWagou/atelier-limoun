import { describe, expect, it } from 'vitest';
import { excerptOf, plainText } from './seo';

describe('plainText', () => {
  it('strips html tags and collapses whitespace', () => {
    expect(plainText('<p>Bonjour <strong>le monde</strong></p>')).toBe('Bonjour le monde');
  });

  it('strips owner ~~notes~~', () => {
    expect(plainText('Visible ~~à revoir~~ texte')).toBe('Visible texte');
  });

  it('returns empty string for missing content', () => {
    expect(plainText(null)).toBe('');
    expect(plainText(undefined)).toBe('');
  });
});

describe('excerptOf', () => {
  it('returns short text untouched', () => {
    expect(excerptOf('<p>Bonjour</p>')).toBe('Bonjour');
  });

  it('truncates long text with an ellipsis', () => {
    const long = `<p>${'mot '.repeat(50)}</p>`;
    const excerpt = excerptOf(long);
    expect(excerpt?.length).toBeLessThanOrEqual(156);
    expect(excerpt?.endsWith('…')).toBe(true);
  });

  it('returns undefined for missing content', () => {
    expect(excerptOf(null)).toBeUndefined();
    expect(excerptOf('')).toBeUndefined();
  });
});
