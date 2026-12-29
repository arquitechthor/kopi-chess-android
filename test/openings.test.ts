import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { buildIndex, readIndex } from '../src/adapters/openings/openingBook';
import { openingOf } from '../src/application/reviewGames';
import { Game } from '../src/domain/game/game';
import { openingName } from '../src/ui/openingNames';

const files = ['a', 'b', 'c', 'd', 'e'].map((volume) =>
  readFileSync(new URL(`../data/openings/${volume}.tsv`, import.meta.url), 'utf8'));

test('public/openings.tsv is the dataset, position by position', async () => {
  const index = buildIndex(files);
  expect(index.split('\n')).toHaveLength(3_865 + 1); // every line reaches a different position
  await expect(index).toMatchFileSnapshot('../public/openings.tsv');
});

test('finds the opening, by transposition too, and where the book ends', () => {
  const book = readIndex(buildIndex(files));
  const opening = (...moves: string[]): ReturnType<typeof openingOf> =>
    openingOf(moves.reduce((game, uci) => game.play(uci, ''), Game.start('g', 'w', 'PAWN', '')).positions(), book);
  expect(opening('e2e4', 'e7e5', 'g1f3', 'd7d6')).toEqual({ opening: { eco: 'C41', name: 'Philidor Defense' }, bookPlies: 4 });
  expect(opening('g1f3', 'd7d6', 'e2e4', 'e7e5').opening?.name).toBe('Philidor Defense');
  expect(opening('e2e4', 'e7e5', 'g1f3', 'd7d6', 'a2a3', 'a7a6').bookPlies).toBe(4);
});

test('names in Spanish, part by part', () => {
  expect(openingName('Alekhine Defense', 'es')).toBe('Defensa Alekhine');
  expect(openingName('Alekhine Defense: Nobody Knows Variation', 'es')).toBe('Defensa Alekhine: Nobody Knows Variation');
  expect(openingName('Alekhine Defense', 'en')).toBe('Alekhine Defense');
});
