import { describe, expect, it } from 'vitest';

import { buildPresetModifiedPrompt } from './usePresetModifiedPrompts';

describe('buildPresetModifiedPrompt', () => {
  it('places the prompt in the preset, or before it', () => {
    expect(buildPresetModifiedPrompt('photo of {prompt}, 35mm', 'a car')).toBe('photo of a car, 35mm');
    expect(buildPresetModifiedPrompt('35mm', 'a car')).toBe('a car 35mm');
  });

  it('keeps a JSON prompt whole', () => {
    const layout = '{"summary":{"caption":"a poster"},"items":[]}';
    expect(buildPresetModifiedPrompt('photo of {prompt}, 35mm', layout)).toBe(layout);
  });
});
