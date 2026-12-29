import type { Lang } from './i18n';
import spanishNames from './openings_es.tsv?raw';

const SPANISH = new Map(spanishNames.split('\n')
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => line.trimEnd().split('\t') as [string, string]));

/**
 * The dataset only has English names, as `Family: Variation, Line`. When the
 * whole name has no translation each part is looked up on its own, and the
 * ones without any stay in English.
 */
export function openingName(english: string, lang: Lang): string {
  if (lang !== 'es') return english;
  const translate = (names: string): string => names.split(', ').map((name) => SPANISH.get(name) ?? name).join(', ');
  return SPANISH.get(english) ?? english.split(': ').map(translate).join(': ');
}
