import { readFileSync, readdirSync } from 'node:fs';
import { hiddenWords, showUnprompted } from './unprompted.js';

test('every hidden word is spelled as in the data', () => {
  const folder = 'public/data/words';
  const known = new Set(
    readdirSync(folder).flatMap((file) => Object.keys(JSON.parse(readFileSync(`${folder}/${file}`, 'utf8')))),
  );
  expect(hiddenWords.filter((word) => !known.has(word))).toEqual([]);
});

test('clinical, anatomical and identity words are shown', () => {
  for (const word of ['penis', 'vagina', 'orgasm', 'lesbian', 'gay', 'queer', 'transsexual', 'deaf', 'assemble']) {
    expect(showUnprompted(word)).toBe(true);
  }
  expect(showUnprompted('asshole')).toBe(false);
});
