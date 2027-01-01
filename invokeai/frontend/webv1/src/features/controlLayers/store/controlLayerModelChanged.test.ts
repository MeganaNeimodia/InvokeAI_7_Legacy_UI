import type { ControlNetModelConfig } from 'services/api/types';
import { describe, expect, it } from 'vitest';

import { canvasSliceConfig, controlLayerModelChanged, controlLayerWeightChanged } from './canvasSlice';
import type { CanvasControlLayerState } from './types';
import {
  getControlLayerState,
  initialAnimaLLLite,
  initialControlLoRA,
  initialControlNet,
  initialFlux2Control,
  initialQwenImageControl,
  initialT2IAdapter,
  initialZImageControl,
} from './util';

type Adapter = CanvasControlLayerState['controlAdapter'];

const entityIdentifier = { id: 'layer', type: 'control_layer' } as const;
const { reducer } = canvasSliceConfig.slice;

const reduce = (controlAdapter: Adapter, action: Parameters<typeof reducer>[1]) => {
  const state = structuredClone(canvasSliceConfig.slice.getInitialState());
  // `getControlLayerState` merges overrides into a ControlNet, which would leave its fields on the other types
  state.controlLayers.entities.push({
    ...getControlLayerState('layer'),
    controlAdapter: structuredClone(controlAdapter),
  });
  return reducer(state, action).controlLayers.entities[0]?.controlAdapter;
};

const change = (from: Adapter, base: string, type = 'controlnet') =>
  reduce(
    from,
    controlLayerModelChanged({
      entityIdentifier,
      modelConfig: { key: 'key', hash: 'hash', name: 'name', base, type } as unknown as ControlNetModelConfig,
    })
  );

const all: Adapter[] = [
  initialControlNet,
  initialT2IAdapter,
  initialControlLoRA,
  initialZImageControl,
  initialAnimaLLLite,
  initialQwenImageControl,
  initialFlux2Control,
];

describe('controlLayerModelChanged', () => {
  it.each([
    ['sdxl', 'controlnet', initialControlNet],
    ['sdxl', 't2i_adapter', initialT2IAdapter],
    ['krea-2', 'control_lora', initialControlLoRA],
    ['z-image', 'controlnet', initialZImageControl],
    ['anima', 'controlnet', initialAnimaLLLite],
    ['qwen-image', 'controlnet', initialQwenImageControl],
    ['flux2', 'controlnet', initialFlux2Control],
  ])('converts every adapter type to the one for a %s %s', (base, type, expected) => {
    for (const from of all) {
      const result = change(from, base, type);
      expect(Object.keys(result ?? {}).sort()).toEqual(Object.keys(expected).sort());
      expect(result).toMatchObject({ type: expected.type, model: { key: 'key' } });
    }
  });

  it('starts from the recommended weight, and keeps the weight between models of the same type', () => {
    expect(change({ ...initialControlNet, weight: -0.5 }, 'qwen-image')?.weight).toBe(0.85);
    expect(change({ ...initialQwenImageControl, weight: 1.8 }, 'qwen-image')?.weight).toBe(1.8);
  });
});

describe('controlLayerWeightChanged', () => {
  it('keeps negative weights away from types whose node refuses them', () => {
    const action = controlLayerWeightChanged({ entityIdentifier, weight: -0.5 });
    expect(reduce(initialControlNet, action)?.weight).toBe(-0.5);
    expect(reduce(initialQwenImageControl, action)?.weight).toBe(0);
    expect(reduce(initialFlux2Control, action)?.weight).toBe(0);
  });
});
