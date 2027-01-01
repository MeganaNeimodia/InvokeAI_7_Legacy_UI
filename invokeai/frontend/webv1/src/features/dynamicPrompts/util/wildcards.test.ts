import { describe, expect, it } from 'vitest';

import { getShouldProcessPrompt } from './getShouldProcessPrompt';
import { getWildcardNameError, getWildcardReferences, parseWildcardValues } from './wildcards';

describe('getWildcardReferences', () => {
  it.each([
    ['a photo of __animals/dogs__, __color__', ['animals/dogs', 'color']],
    ['__color__ and __color__', ['color']],
    ['__animals/*__', ['animals/*']],
    ['__~color__ __@color__ __color(x=1)__', ['color']],
    ['{__a__|__b__}', ['a', 'b']],
    ['a__b c__d__', ['d']],
    ['snake_case and __ alone', []],
    ['____', []],
    ['__unclosed', []],
  ])('reads %s', (prompt, expected) => {
    expect(getWildcardReferences(prompt)).toEqual(expected);
  });
});

describe('getShouldProcessPrompt', () => {
  it.each([
    ['a {red|blue} ball', true],
    ['a __color__ ball', true],
    ['a red ball', false],
  ])('%s', (prompt, expected) => {
    expect(getShouldProcessPrompt(prompt)).toBe(expected);
  });
});

describe('getWildcardNameError', () => {
  it.each([
    ['animals/dogs', null],
    [' ', 'empty'],
    ['color_', 'invalid'],
    ['a//b', 'invalid'],
    ['two words', 'invalid'],
    ['a'.repeat(129), 'tooLong'],
    ['used', 'taken'],
  ])('%s', (name, expected) => {
    expect(getWildcardNameError(name, new Set(['used']))).toBe(expected);
  });
});

it('parses values without comments and blank lines', () => {
  expect(parseWildcardValues('red\r\n# comment\n\n  dark blue # note\n')).toEqual(['red', 'dark blue']);
});
