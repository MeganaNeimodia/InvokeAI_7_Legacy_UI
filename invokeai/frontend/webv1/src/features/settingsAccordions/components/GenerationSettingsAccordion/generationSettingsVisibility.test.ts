import { describe, expect, it } from 'vitest';

import { shouldShowCfgScale, shouldShowStandardScheduler } from './generationSettingsVisibility';

describe('shouldShowStandardScheduler', () => {
  it.each(['sd-1', 'sd-2', 'sdxl', 'sdxl-refiner', undefined] as const)(
    'shows the standard scheduler for %s',
    (base) => {
      expect(shouldShowStandardScheduler(base)).toBe(true);
    }
  );

  it.each([
    'external',
    'flux',
    'flux2',
    'sd-3',
    'cogview4',
    'z-image',
    'qwen-image',
    'ernie-image',
    'anima',
    'krea-2',
    'flux3',
    'moss-image',
    'qwen-image-2-1',
    'ideogram-4',
    'minimax-h3-image',
  ] as const)('hides the standard scheduler for %s', (base) => {
    expect(shouldShowStandardScheduler(base)).toBe(false);
  });
});

describe('shouldShowCfgScale', () => {
  it.each(['sd-1', 'sdxl', 'z-image', 'moss-image', undefined] as const)('shows the CFG scale for %s', (base) => {
    expect(shouldShowCfgScale(base)).toBe(true);
  });

  it.each(['external', 'flux', 'flux2', 'ideogram-4', 'minimax-h3', 'minimax-h3-image'] as const)(
    'hides the CFG scale for %s',
    (base) => {
      expect(shouldShowCfgScale(base)).toBe(false);
    }
  );
});
