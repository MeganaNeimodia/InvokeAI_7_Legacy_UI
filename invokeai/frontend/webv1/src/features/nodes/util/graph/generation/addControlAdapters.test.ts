import type { RootState } from 'app/store/store';
import type { CanvasManager } from 'features/controlLayers/konva/CanvasManager';
import type { CanvasControlLayerState } from 'features/controlLayers/store/types';
import {
  getControlLayerState,
  initialControlLoRA,
  initialFlux2Control,
  initialQwenImageControl,
} from 'features/controlLayers/store/util';
import type { Invocation, MainModelConfig } from 'services/api/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  addFlux2Control,
  addKrea2ControlLoRA,
  addQwenImageControl,
  type InpaintableControl,
} from './addControlAdapters';
import { addInpaint } from './addInpaint';
import { addOutpaint } from './addOutpaint';
import { Graph } from './Graph';

vi.mock('app/logging/logger', () => ({ logger: () => ({ debug: vi.fn(), warn: vi.fn() }) }));

let controlArchitecture = 'fun_union';
vi.mock('features/metadata/util/modelFetchingHelpers', () => ({
  fetchModelConfigWithTypeGuard: () =>
    Promise.resolve({ type: 'controlnet', base: 'qwen-image', control_architecture: controlArchitecture }),
}));

vi.mock('features/controlLayers/store/paramsSlice', () => ({
  selectParamsSlice: () => ({ maskBlur: 16, canvasCoherenceMode: 'Gaussian Blur', infillMethod: 'lama' }),
}));
vi.mock('features/controlLayers/store/canvasSettingsSlice', () => ({
  selectCanvasSettingsSlice: () => ({ outputOnlyMaskedRegions: false, preserveMask: false }),
}));

const originalSize = { width: 512, height: 512 };
let scaledSize = { width: 1024, height: 1024 };
const rect = { x: 0, y: 0, ...originalSize };
vi.mock('features/nodes/util/graph/graphBuilderUtils', () => ({
  getDenoisingStartAndEnd: () => ({ denoising_start: 0, denoising_end: 1 }),
  getInfill: (g: Graph) => g.addNode({ id: 'infill', type: 'infill_lama' }),
  getOriginalAndScaledSizesForOtherModes: () => ({ originalSize, scaledSize, rect }),
  isMainModelWithoutUnet: () => true,
}));

const manager = {
  adapters: {
    controlLayers: {
      get: () => ({ renderer: { rasterize: () => Promise.resolve({ image_name: 'control.png' }) } }),
    },
  },
  compositor: {
    getVisibleAdaptersOfType: () => [],
    getCompositeImageDTO: () => Promise.resolve({ image_name: 'canvas.png' }),
    getGrayscaleMaskCompositeImageDTO: () => Promise.resolve({ image_name: 'mask.png' }),
  },
} as unknown as CanvasManager;

const getLayer = (
  id: string,
  base: 'flux2' | 'qwen-image' | 'krea-2',
  adapter: CanvasControlLayerState['controlAdapter']
) =>
  getControlLayerState(id, {
    objects: [{ id: 'object' } as never],
    controlAdapter: {
      ...adapter,
      model: {
        key: `${base}-control`,
        hash: 'hash',
        name: 'Control',
        base,
        type: adapter.type === 'control_lora' ? 'control_lora' : 'controlnet',
      },
    } as CanvasControlLayerState['controlAdapter'],
  });

const flux2Dev = { base: 'flux2', type: 'main', variant: 'dev' } as MainModelConfig;
const qwenImage = { base: 'qwen-image', type: 'main', variant: 'generate' } as MainModelConfig;
const krea2 = { base: 'krea-2', type: 'main' } as MainModelConfig;

const getSource = (g: Graph, node: { id: string }, field: string) => {
  const edge = g.getEdges().find((e) => e.destination.node_id === node.id && e.destination.field === field);
  return edge ? { type: g.getNode(edge.source.node_id).type, field: edge.source.field, id: edge.source.node_id } : null;
};

beforeEach(() => {
  controlArchitecture = 'fun_union';
  scaledSize = { width: 1024, height: 1024 };
});

describe('addFlux2Control', () => {
  const build = (entities: CanvasControlLayerState[], model = flux2Dev) => {
    const g = new Graph();
    const denoise = g.addNode({ id: 'denoise', type: 'flux2_denoise' });
    return { g, denoise, result: addFlux2Control({ manager, entities, g, rect, denoise, model }) };
  };

  it('wires the control straight to the denoise node', async () => {
    const { g, denoise, result } = build([
      getLayer('a', 'flux2', { ...initialFlux2Control, weight: 0.7, beginEndStepPct: [0.1, 0.8] }),
    ]);
    expect(await result).toMatchObject({
      type: 'flux2_control',
      control_context_scale: 0.7,
      begin_step_percent: 0.1,
      end_step_percent: 0.8,
      image: { image_name: 'control.png' },
    });
    expect(getSource(g, denoise, 'control')).toMatchObject({ type: 'flux2_control', field: 'control' });
  });

  it('ignores disabled layers and Klein models', async () => {
    const layer = getLayer('a', 'flux2', initialFlux2Control);
    expect(await build([{ ...layer, isEnabled: false }]).result).toBeNull();
    expect(await build([layer], { ...flux2Dev, variant: 'klein_9b' } as MainModelConfig).result).toBeNull();
  });

  it('refuses more than one control', async () => {
    const layers = ['a', 'b'].map((id) => getLayer(id, 'flux2', initialFlux2Control));
    await expect(build(layers).result).rejects.toThrow('only one control layer');
  });
});

describe('addQwenImageControl', () => {
  const build = async () => {
    const g = new Graph();
    const denoise = g.addNode({ id: 'denoise', type: 'qwen_image_denoise' });
    const vaeSource = g.addNode({ id: 'loader', type: 'qwen_image_model_loader' } as never);
    const entities = [getLayer('a', 'qwen-image', initialQwenImageControl)];
    const result = await addQwenImageControl({
      manager,
      entities,
      g,
      rect,
      denoise,
      model: qwenImage,
      vaeSource: vaeSource as unknown as Invocation<'qwen_image_model_loader'>,
    });
    return { g, denoise, result };
  };

  it('gives the denoise node the control and the VAE that encodes it', async () => {
    const { g, denoise, result } = await build();
    expect(result).toMatchObject({ type: 'qwen_image_control', control_context_scale: 0.85 });
    expect(getSource(g, denoise, 'control')).toMatchObject({ type: 'qwen_image_control' });
    expect(getSource(g, denoise, 'vae')).toMatchObject({ type: 'qwen_image_model_loader', field: 'vae' });
  });

  it('adds an InstantX control without offering it for an inpaint region', async () => {
    controlArchitecture = 'instantx_union';
    const { g, denoise, result } = await build();
    expect(result).toBeNull();
    expect(getSource(g, denoise, 'control')).toMatchObject({ type: 'qwen_image_control' });
  });
});

describe('addKrea2ControlLoRA', () => {
  const build = async (weight: number) => {
    const g = new Graph();
    const denoise = g.addNode({ id: 'denoise', type: 'krea2_denoise', width: 1024, height: 768 });
    const vaeSource = g.addNode({ id: 'loader', type: 'krea2_model_loader' } as never);
    await addKrea2ControlLoRA({
      manager,
      entities: [getLayer('a', 'krea-2', { ...initialControlLoRA, weight })],
      g,
      rect,
      denoise,
      model: krea2,
      vaeSource: vaeSource as unknown as Invocation<'krea2_model_loader'>,
    });
    return { g, denoise };
  };

  it('encodes the control image at the denoise size', async () => {
    const { g, denoise } = await build(0.9);
    const controlLoRA = getSource(g, denoise, 'control_lora');
    expect(g.getNode(controlLoRA?.id ?? '')).toMatchObject({ type: 'krea2_control_lora', weight: 0.9 });
    const i2l = getSource(g, { id: controlLoRA?.id ?? '' }, 'control_latents');
    expect(g.getNode(i2l?.id ?? '')).toMatchObject({
      type: 'qwen_image_i2l',
      width: 1024,
      height: 768,
      image: { image_name: 'control.png' },
    });
    expect(getSource(g, { id: i2l?.id ?? '' }, 'vae')).toMatchObject({ type: 'krea2_model_loader' });
  });

  it('adds nothing at weight 0', async () => {
    const { g, denoise } = await build(0);
    expect(getSource(g, denoise, 'control_lora')).toBeNull();
    expect(Object.keys(g.getGraph().nodes)).toHaveLength(2);
  });
});

describe('inpaint region of a control', () => {
  const build = async (add: typeof addInpaint | typeof addOutpaint, withControl = true) => {
    const g = new Graph();
    const control: InpaintableControl | null = withControl
      ? g.addNode({ id: 'control', type: 'flux2_control', control_model: {} as never })
      : null;
    const loader = g.addNode({ id: 'loader', type: 'flux2_dev_model_loader' } as never);
    await add({
      g,
      state: {} as RootState,
      manager,
      l2i: g.addNode({ id: 'l2i', type: 'flux2_vae_decode' }),
      i2l: g.addNode({ id: 'i2l', type: 'flux2_vae_encode' }),
      denoise: g.addNode({ id: 'denoise', type: 'flux2_denoise' }),
      vaeSource: loader as unknown as Invocation<'flux2_dev_model_loader'>,
      modelLoader: loader as unknown as Invocation<'flux2_dev_model_loader'>,
      seed: g.addNode({ id: 'seed', type: 'integer' }),
      inpaintableControl: control,
    });
    return { g, control: { id: 'control' } };
  };

  /** The mask must reach the control inverted: the canvas mask is white = keep, the control wants white = regenerate. */
  const getInvertedMask = (g: Graph, control: { id: string }) => {
    const invert = getSource(g, control, 'inpaint_mask');
    const node = g.getNode(invert?.id ?? '');
    expect(node).toMatchObject({ type: 'img_lerp', min: 255, max: 0 });
    return { node, source: getSource(g, node, 'image') };
  };

  it('inpaint, scaled', async () => {
    const { g, control } = await build(addInpaint);
    const image = getSource(g, control, 'inpaint_image');
    expect(g.getNode(image?.id ?? '')).toMatchObject({ type: 'img_resize', image: { image_name: 'canvas.png' } });
    const mask = getInvertedMask(g, control);
    expect(g.getNode(mask.source?.id ?? '')).toMatchObject({ type: 'img_resize', image: { image_name: 'mask.png' } });
  });

  it('inpaint, unscaled', async () => {
    scaledSize = originalSize;
    const { g, control } = await build(addInpaint);
    expect(g.getNode(control.id)).toMatchObject({ inpaint_image: { image_name: 'canvas.png' } });
    expect(getInvertedMask(g, control).node).toMatchObject({ image: { image_name: 'mask.png' } });
  });

  it('outpaint, scaled', async () => {
    const { g, control } = await build(addOutpaint);
    expect(getSource(g, control, 'inpaint_image')).toMatchObject({ type: 'infill_lama' });
    const mask = getInvertedMask(g, control);
    expect(mask.source).toMatchObject({ type: 'img_resize' });
    expect(getSource(g, { id: mask.source?.id ?? '' }, 'image')).toMatchObject({ type: 'mask_combine' });
  });

  it('outpaint, unscaled', async () => {
    scaledSize = originalSize;
    const { g, control } = await build(addOutpaint);
    expect(getSource(g, control, 'inpaint_image')).toMatchObject({ type: 'infill_lama' });
    expect(getInvertedMask(g, control).source).toMatchObject({ type: 'mask_combine' });
  });

  it('adds no mask node without a control', async () => {
    for (const add of [addInpaint, addOutpaint]) {
      const { g } = await build(add, false);
      expect(Object.values(g.getGraph().nodes).some((node) => node.type === 'img_lerp')).toBe(false);
    }
  });
});
