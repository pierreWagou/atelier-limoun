import { describe, expect, it } from 'vitest';
import { alternatePath, localeOf, localePath, stringsFor, stripLocalePrefix } from './i18n';

describe('localeOf', () => {
  it('maps en to en and everything else to fr', () => {
    expect(localeOf('en')).toBe('en');
    expect(localeOf('fr')).toBe('fr');
    expect(localeOf(undefined)).toBe('fr');
    expect(localeOf(null)).toBe('fr');
  });
});

describe('stripLocalePrefix', () => {
  it('strips the /en prefix', () => {
    expect(stripLocalePrefix('/en/toiles')).toBe('/toiles');
    expect(stripLocalePrefix('/en/galerie/')).toBe('/galerie/');
    expect(stripLocalePrefix('/en')).toBe('/');
    expect(stripLocalePrefix('/en/')).toBe('/');
  });

  it('leaves French paths unchanged', () => {
    expect(stripLocalePrefix('/toiles')).toBe('/toiles');
    expect(stripLocalePrefix('/')).toBe('/');
    expect(stripLocalePrefix('/english')).toBe('/english');
  });
});

describe('localePath / alternatePath', () => {
  it('prefixes English paths and leaves French bare', () => {
    expect(localePath('en', '/toiles')).toBe('/en/toiles');
    expect(localePath('en', '/')).toBe('/en/');
    expect(localePath('fr', '/toiles')).toBe('/toiles');
  });

  it('computes the same page in the other locale', () => {
    expect(alternatePath('fr', '/toiles')).toBe('/en/paintings');
    expect(alternatePath('en', '/en/paintings')).toBe('/toiles');
    expect(alternatePath('fr', '/')).toBe('/en/');
    expect(alternatePath('en', '/en/')).toBe('/');
  });

  it('translates locale-specific slugs', () => {
    expect(alternatePath('en', '/paintings')).toBe('/toiles');
    expect(alternatePath('fr', '/toiles')).toBe('/en/paintings');
    expect(alternatePath('en', '/en/stationery')).toBe('/papeterie');
    expect(alternatePath('fr', '/a-propos')).toBe('/en/about');
    expect(alternatePath('en', '/en/legal-notice')).toBe('/mentions-legales');
    expect(alternatePath('fr', '/contact')).toBe('/en/contact');
    expect(alternatePath('en', '/en/galerie')).toBe('/galerie');
  });
});

describe('stringsFor', () => {
  it('returns the locale dictionary', () => {
    expect(stringsFor('en').navHome).toBe('Home');
    expect(stringsFor('fr').navHome).toBe('Accueil');
    expect(stringsFor(undefined).navHome).toBe('Accueil');
  });
});
