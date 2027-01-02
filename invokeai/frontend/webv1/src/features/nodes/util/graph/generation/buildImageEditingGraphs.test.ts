import type { GenerationMode } from 'features/controlLayers/store/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('app/logging/logger', () => ({ logger: () => ({ debug: vi.fn() }) }));

const identifier = (key: string, type: string, base: string) => ({ key, hash: `${key}-hash`, name: key, base, type });

const empty = {};
let model: Record<string, unknown> = {};
let tab: 'canvas' | 'generate' = 'canvas';
let strength = 0.5;
let optimizedDenoising = false;
let noiseLevel: number | undefined;
let outputOnlyMaskedRegions = false;
let bbox: { rect: object; scaleMethod: string; scaledSize: object };
const params = {
  cfgScale: 1,
  steps: 8,
  dimensions: { width: 1024, height: 1024 },
  infillMethod: 'lama',
  canvasCoherenceMode: 'Gaussian Blur',
  canvasCoherenceMinDenoise: 0,
  canvasCoherenceEdgeSize: 16,
  maskBlur: 16,
  standaloneVaeModel: identifier('vae', 'vae', 'any'),
  standaloneTextEncoderModel: identifier('encoder', 'qwen3_vl_encoder', 'any'),
};

vi.mock('features/controlLayers/store/paramsSlice', () => ({
  selectImg2imgStrength: () => strength,
  selectMainModelConfig: () => model,
  selectOptimizedDenoisingEnabled: () => optimizedDenoising,
  selectParamsSlice: () => params,
  selectRefinerModel: () => null,
  selectRefinerStart: () => 1,
}));
vi.mock('features/controlLayers/store/selectors', () => ({
  selectCanvasMetadata: () => ({}),
  selectCanvasSlice: () => ({ bbox }),
}));
vi.mock('features/controlLayers/store/canvasSettingsSlice', () => ({
  selectCanvasSettingsSlice: () => ({ preserveMask: false, outputOnlyMaskedRegions }),
  selectSaveAllImagesToGallery: () => false,
}));
vi.mock('features/controlLayers/store/canvasStagingAreaSlice', () => ({ selectCanvasSessionId: () => 'session' }));
vi.mock('features/stylePresets/store/stylePresetSlice', () => ({ selectStylePresetSlice: () => empty }));
vi.mock('features/stylePresets/hooks/usePresetModifiedPrompts', () => ({ buildPresetModifiedPrompt: vi.fn() }));
vi.mock('services/api/endpoints/stylePresets', () => ({ selectListStylePresetsRequestState: () => empty }));
vi.mock('features/metadata/util/modelFetchingHelpers', () => ({
  fetchModelConfigWithTypeGuard: () => Promise.resolve(model),
}));
vi.mock('features/ui/store/uiSelectors', () => ({ selectActiveTab: () => tab }));

import { buildFlux3Graph } from './buildFlux3Graph';
import { buildMiniMaxH3ImageGraph } from './buildMiniMaxH3ImageGraph';
import { buildMossImageGraph } from './buildMossImageGraph';
import { buildQwenImage21Graph } from './buildQwenImage21Graph';

const cases = [
  { build: buildFlux3Graph, base: 'flux3', prefix: 'flux3', encode: 'flux2_vae_encode', decode: 'flux2_vae_decode' },
  {
    build: buildMossImageGraph,
    base: 'moss-image',
    prefix: 'moss_image',
    encode: 'flux2_vae_encode',
    decode: 'flux2_vae_decode',
  },
  {
    build: buildQwenImage21Graph,
    base: 'qwen-image-2-1',
    prefix: 'qwen_image_2_1',
    encode: 'qwen_image_2_1_i2l',
    decode: 'qwen_image_2_1_l2i',
  },
  {
    build: buildMiniMaxH3ImageGraph,
    base: 'minimax-h3-image',
    prefix: 'minimax_h3_image',
    encode: 'minimax_h3_image_i2l',
    decode: 'minimax_h3_image_l2i',
  },
];

const manager = {
  id: 'manager',
  compositor: {
    getVisibleAdaptersOfType: () => [{ state: { noiseLevel } }],
    getCompositeImageDTO: () => Promise.resolve({ image_name: 'layers' }),
    getGrayscaleMaskCompositeImageDTO: (_adapters: unknown, _rect: unknown, attribute: string) =>
      Promise.resolve({ image_name: attribute }),
  },
} as never;

const run = async (build: (typeof cases)[number]['build'], generationMode: GenerationMode) => {
  const { g } = await build({
    generationMode,
    manager,
    state: { system: {}, loras: { loras: [] }, gallery: { autoAddBoardId: 'none' } } as never,
  });
  const { nodes, edges } = g.getGraph();
  const all = Object.values(nodes);
  return {
    node: (type: string) => all.find((node) => node.type === type),
    resizes: all.filter((node) => node.type === 'img_resize'),
    metadata: g.getMetadataNode() as Record<string, unknown>,
    links: edges.map(
      ({ source, destination }) =>
        `${nodes[source.node_id]?.type}.${source.field} > ${nodes[destination.node_id]?.type}.${destination.field}`
    ),
  };
};

beforeEach(() => {
  tab = 'canvas';
  strength = 0.5;
  optimizedDenoising = false;
  noiseLevel = undefined;
  outputOnlyMaskedRegions = false;
  bbox = {
    rect: { x: 0, y: 0, width: 2048, height: 2048 },
    scaleMethod: 'none',
    scaledSize: { width: 2048, height: 2048 },
  };
});

describe.each(cases)('editing with $base', ({ build, base, prefix, encode, decode }) => {
  const loader = `${prefix}_model_loader`;
  const denoise = `${prefix}_denoise`;

  beforeEach(() => {
    model = { ...identifier('main', 'main', base), format: 'checkpoint' };
  });

  it('starts from the encoded layers in image-to-image', async () => {
    const { node, links, metadata } = await run(build, 'img2img');

    expect(node(encode)).toMatchObject({ image: { image_name: 'layers' } });
    expect(node(denoise)).toMatchObject({ width: 2048, height: 2048, denoising_start: 0.5, denoising_end: 1 });
    expect(links).toEqual(
      expect.arrayContaining([
        `${loader}.vae > ${encode}.vae`,
        `${encode}.latents > ${denoise}.latents`,
        `${denoise}.latents > ${decode}.latents`,
      ])
    );
    expect(node('create_gradient_mask')).toBeUndefined();
    expect(metadata.generation_mode).toBe(`${prefix}_img2img`);
  });

  it.each(['inpaint', 'outpaint'] as const)('denoises and pastes back only the masked area in %s', async (mode) => {
    const { node, links, metadata } = await run(build, mode);

    expect(links).toEqual(
      expect.arrayContaining([
        `${encode}.latents > ${denoise}.latents`,
        `create_gradient_mask.denoise_mask > ${denoise}.denoise_mask`,
        'create_gradient_mask.expanded_mask_area > expand_mask_with_fade.mask',
        `${decode}.image > invokeai_img_blend.layer_upper`,
        'expand_mask_with_fade.image > invokeai_img_blend.mask',
      ])
    );
    // These loaders have no such output, so an edge from it would be refused
    expect(links).not.toContain(`${loader}.unet > create_gradient_mask.unet`);
    expect(links.includes(`infill_lama.image > ${encode}.image`)).toBe(mode === 'outpaint');
    expect(node('invokeai_img_blend')).toMatchObject({ layer_base: { image_name: 'layers' } });
    expect(metadata.generation_mode).toBe(`${prefix}_${mode}`);
  });

  it('adds the noise of an inpaint mask before encoding', async () => {
    noiseLevel = 0.3;
    const { node, links } = await run(build, 'inpaint');
    expect(node('img_noise')).toMatchObject({ mask: { image_name: 'noiseLevel' } });
    expect(links).toContain(`img_noise.image > ${encode}.image`);
  });

  it('returns only the masked area when the canvas asks for it', async () => {
    outputOnlyMaskedRegions = true;
    const { node, links } = await run(build, 'inpaint');
    expect(node('invokeai_img_blend')).toBeUndefined();
    expect(links).toContain(`${decode}.image > apply_mask_to_image.image`);
  });

  it.each(['img2img', 'inpaint', 'outpaint'] as const)('scales the canvas area for %s and back', async (mode) => {
    bbox = { ...bbox, rect: { x: 0, y: 0, width: 1024, height: 768 }, scaleMethod: 'manual' };
    bbox.scaledSize = { width: 2560, height: 1920 };
    const { node, resizes, links } = await run(build, mode);

    expect(node(denoise)).toMatchObject({ width: 2560, height: 1920 });
    expect(resizes).toContainEqual(expect.objectContaining({ width: 2560, height: 1920 }));
    expect(resizes).toContainEqual(expect.objectContaining({ width: 1024, height: 768 }));
    expect(links).toContain(`${decode}.image > img_resize.image`);
  });
});

describe('the strength', () => {
  it.each([
    { base: 'flux3', optimized: true, value: 0.5, start: 1 - 0.5 ** 0.2 },
    { base: 'moss-image', optimized: true, value: 0.5, start: 1 - 0.5 ** 0.2 },
    { base: 'moss-image', optimized: false, value: 0.5, start: 0.5 },
    { base: 'qwen-image-2-1', optimized: true, value: 0.5, start: 0.5 },
    { base: 'minimax-h3-image', optimized: true, value: 0.5, start: 0.5 },
    { base: 'minimax-h3-image', optimized: false, value: 1, start: 0 },
    // One of the six steps always runs, because the node refuses to run none
    { base: 'minimax-h3-image', optimized: false, value: 0.01, start: 5 / 6 },
  ])('$value starts $base at $start (optimized: $optimized)', async ({ base, optimized, value, start }) => {
    const testCase = cases.find((entry) => entry.base === base);
    model = { ...identifier('main', 'main', base), format: 'checkpoint' };
    optimizedDenoising = optimized;
    strength = value;
    const { node } = await run(testCase!.build, 'img2img');
    const denoise = node(`${testCase!.prefix}_denoise`) as { denoising_start: number };
    expect(denoise.denoising_start).toBeCloseTo(start, 6);
  });
});

describe('the MiniMax H3-Image minimum size', () => {
  beforeEach(() => {
    model = { ...identifier('main', 'main', 'minimax-h3-image'), format: 'checkpoint' };
  });

  it.each(['txt2img', 'img2img', 'inpaint', 'outpaint'] as const)(
    'enlarges a small canvas area for %s and resizes the result back',
    async (mode) => {
      bbox = { ...bbox, rect: { x: 0, y: 0, width: 1024, height: 1024 } };
      const { node, resizes } = await run(buildMiniMaxH3ImageGraph, mode);
      expect(node('minimax_h3_image_denoise')).toMatchObject({ width: 2048, height: 2048 });
      expect(resizes).toContainEqual(expect.objectContaining({ width: 1024, height: 1024 }));
    }
  );

  it('enlarges a small image on the Generate tab and records the size asked for', async () => {
    tab = 'generate';
    const { node, links, metadata } = await run(buildMiniMaxH3ImageGraph, 'txt2img');
    expect(node('minimax_h3_image_denoise')).toMatchObject({ width: 2048, height: 2048 });
    expect(links).toContain('minimax_h3_image_l2i.image > img_resize.image');
    expect(metadata).toMatchObject({ width: 1024, height: 1024 });
  });

  it('does not resize an area that is large enough', async () => {
    const { resizes } = await run(buildMiniMaxH3ImageGraph, 'inpaint');
    expect(resizes).toEqual([]);
  });
});
