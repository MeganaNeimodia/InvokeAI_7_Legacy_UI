import { describe, expect, it } from 'vitest';

import { planWildcardImport, readWildcardFiles, serializeWildcards } from './wildcardTransfer';

const buildFile = (text: string, name: string, webkitRelativePath = '') =>
  Object.defineProperty(new File([text], name), 'webkitRelativePath', { value: webkitRelativePath });

describe('readWildcardFiles', () => {
  it('names text files after their path in the picked folder', async () => {
    const files = [buildFile('pug\nlab', 'dogs.txt', 'collection/animals/dogs.txt'), buildFile('red', 'color.txt')];
    expect((await readWildcardFiles(files)).wildcards).toEqual([
      { name: 'animals/dogs', values: ['pug', 'lab'] },
      { name: 'color', values: ['red'] },
    ]);
  });

  it('flattens nested YAML and JSON collections', async () => {
    const files = [
      buildFile('animals:\n  dogs:\n    - pug\n    - 7\ncolor: [red]\n', 'a.yaml'),
      buildFile('{"x":{"y":["z"]}}', 'b.json'),
    ];
    expect((await readWildcardFiles(files)).wildcards).toEqual([
      { name: 'animals/dogs', values: ['pug', '7'] },
      { name: 'color', values: ['red'] },
      { name: 'x/y', values: ['z'] },
    ]);
  });

  it('reports unreadable files and still reads the rest', async () => {
    const files = [buildFile('{', 'bad.json'), buildFile('red', 'color.txt'), buildFile('x', 'image.png')];
    expect(await readWildcardFiles(files)).toEqual({
      wildcards: [{ name: 'color', values: ['red'] }],
      unreadableFiles: ['bad.json', 'image.png'],
    });
  });

  it('reads back what it exports', async () => {
    const wildcards = [
      { name: 'animals', values: ['cat'] },
      { name: 'animals/dogs', values: ['pug'] },
    ];
    expect((await readWildcardFiles([buildFile(serializeWildcards(wildcards), 'w.json')])).wildcards).toEqual(
      wildcards
    );
  });
});

it('sorts an import into new, existing and rejected wildcards', () => {
  const parsed = [
    { name: 'new', values: ['a'] },
    { name: 'new', values: ['b'] },
    { name: 'used', values: ['c'] },
    { name: 'empty', values: [] },
    { name: 'bad name', values: ['d'] },
  ];
  expect(planWildcardImport(parsed, [{ id: '1', name: 'used' }], ['bad.json'])).toEqual({
    added: [{ name: 'new', values: ['a'] }],
    existing: [{ id: '1', name: 'used', values: ['c'] }],
    rejected: ['bad.json', 'new', 'empty', 'bad name'],
  });
});
