import type { CanvasControlLayerState } from 'features/controlLayers/store/types';
import {
  getControlLayerState,
  getRegionalGuidanceState,
  initialControlLoRA,
  initialControlNet,
  initialFlux2Control,
  initialQwenImageControl,
  initialRegionalGuidanceIPAdapter,
} from 'features/controlLayers/store/util';
import { getControlLayerWarnings, getRegionalGuidanceWarnings } from 'features/controlLayers/store/validators';
import { describe, expect, it } from 'vitest';

const krea2Model = { base: 'krea-2' } as never;

describe('getRegionalGuidanceWarnings - Krea-2', () => {
  it('allows positive regional prompts', () => {
    const region = getRegionalGuidanceState('region', { positivePrompt: 'red fox' });

    const warnings = getRegionalGuidanceWarnings(region, krea2Model);

    expect(warnings).not.toContain('controlLayers.warnings.rgNegativePromptNotSupported');
    expect(warnings).not.toContain('controlLayers.warnings.rgAutoNegativeNotSupported');
    expect(warnings).not.toContain('controlLayers.warnings.rgReferenceImagesNotSupported');
  });

  it('warns for unsupported negative prompts and auto-negative', () => {
    const region = getRegionalGuidanceState('region', {
      positivePrompt: 'red fox',
      negativePrompt: 'blue fox',
      autoNegative: true,
    });

    const warnings = getRegionalGuidanceWarnings(region, krea2Model);

    expect(warnings).toContain('controlLayers.warnings.rgNegativePromptNotSupported');
    expect(warnings).toContain('controlLayers.warnings.rgAutoNegativeNotSupported');
  });

  it('warns for unsupported regional reference images', () => {
    const region = getRegionalGuidanceState('region', {
      positivePrompt: 'red fox',
      referenceImages: [{ id: 'reference', config: initialRegionalGuidanceIPAdapter }],
    });

    const warnings = getRegionalGuidanceWarnings(region, krea2Model);

    expect(warnings).toContain('controlLayers.warnings.rgReferenceImagesNotSupported');
  });
});

describe('getControlLayerWarnings - models that take a single control', () => {
  const getLayer = (id: string, base: string, adapter: CanvasControlLayerState['controlAdapter']) =>
    getControlLayerState(id, {
      objects: [{ id: 'object' } as never],
      controlAdapter: { ...adapter, model: { key: id, hash: '', name: id, base, type: 'controlnet' } as never },
    });
  const flux2 = getLayer('flux2', 'flux2', initialFlux2Control);
  const qwenImage = getLayer('qwen', 'qwen-image', initialQwenImageControl);
  const krea2 = getLayer('krea2', 'krea-2', initialControlLoRA);

  it('accepts one control on FLUX.2 [dev], Qwen Image and Krea-2', () => {
    expect(getControlLayerWarnings(flux2, { base: 'flux2', variant: 'dev' } as never, [flux2])).toEqual([]);
    expect(getControlLayerWarnings(qwenImage, { base: 'qwen-image' } as never, [qwenImage])).toEqual([]);
    expect(getControlLayerWarnings(krea2, { base: 'krea-2' } as never, [krea2])).toEqual([]);
  });

  it('rejects Klein and Qwen Image Edit', () => {
    expect(getControlLayerWarnings(flux2, { base: 'flux2', variant: 'klein_9b' } as never)).toEqual([
      'controlLayers.warnings.controlAdapterFlux2DevOnly',
    ]);
    expect(getControlLayerWarnings(qwenImage, { base: 'qwen-image', variant: 'edit' } as never)).toEqual([
      'controlLayers.warnings.controlAdapterQwenImageEdit',
    ]);
  });

  it('rejects a second enabled control', () => {
    const second = getLayer('second', 'krea-2', initialControlLoRA);
    const model = { base: 'krea-2' } as never;
    expect(getControlLayerWarnings(krea2, model, [krea2, second])).toEqual([
      'controlLayers.warnings.controlAdapterOnlyOne',
    ]);
    expect(getControlLayerWarnings(krea2, model, [krea2, { ...second, isEnabled: false }])).toEqual([]);
  });

  it('asks to reselect the model of a layer saved as a plain ControlNet', () => {
    const old = getLayer('old', 'qwen-image', initialControlNet);
    expect(getControlLayerWarnings(old, { base: 'qwen-image' } as never)).toEqual([
      'controlLayers.warnings.controlAdapterReselectModel',
    ]);
  });
});
