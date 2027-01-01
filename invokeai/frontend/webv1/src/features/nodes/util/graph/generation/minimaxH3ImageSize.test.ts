import { describe, expect, it } from 'vitest';

import { getMiniMaxH3ImageDenoiseSize } from './minimaxH3ImageSize';

describe('getMiniMaxH3ImageDenoiseSize', () => {
  it.each([
    { size: [1024, 1024], expected: [2048, 2048] },
    { size: [832, 1216], expected: [1696, 2464] },
    { size: [2048, 2048], expected: [2048, 2048] },
    { size: [2560, 2048], expected: [2560, 2048] },
    { size: [64, 4096], expected: [256, 6272] },
  ])('denoises $size at $expected', ({ size, expected }) => {
    const [width = 0, height = 0] = size;
    expect(getMiniMaxH3ImageDenoiseSize({ width, height })).toEqual({ width: expected[0], height: expected[1] });
  });
});
