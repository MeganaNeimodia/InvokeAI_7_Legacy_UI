import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('app/logging/logger', () => ({ logger: () => ({ debug: vi.fn() }) }));

let nextId = 0;
vi.mock('features/controlLayers/konva/util', () => ({
  getPrefixedId: (prefix: string) => `${prefix}:${nextId++}`,
}));

const identifier = (key: string, type: string, base: string) => ({ key, hash: `${key}-hash`, name: key, base, type });

let model: Record<string, unknown> = {};
let params: Record<string, unknown> = {};
let size = { width: 1024, height: 1024 };

vi.mock('features/controlLayers/store/paramsSlice', () => ({
  selectMainModelConfig: vi.fn(() => model),
  selectParamsSlice: vi.fn(() => params),
}));
vi.mock('features/controlLayers/store/selectors', () => ({ selectCanvasMetadata: vi.fn(() => ({})) }));
vi.mock('features/metadata/util/modelFetchingHelpers', () => ({
  fetchModelConfigWithTypeGuard: vi.fn(() => Promise.resolve(model)),
}));
vi.mock('features/nodes/util/graph/graphBuilderUtils', () => ({
  getOriginalAndScaledSizesForTextToImage: vi.fn(() => ({ originalSize: size, scaledSize: size })),
  selectCanvasOutputFields: vi.fn(() => ({})),
}));
vi.mock('features/ui/store/uiSelectors', () => ({ selectActiveTab: vi.fn(() => 'generate') }));

import { buildMiniMaxH3ImageGraph } from './buildMiniMaxH3ImageGraph';

const components = identifier('components', 'main', 'minimax-h3-image');
const encoder = identifier('encoder', 'qwen3_vl_encoder', 'minimax-h3');

const run = async (
  loras: unknown[] = [],
  generationMode: 'txt2img' | 'img2img' | 'inpaint' | 'outpaint' = 'txt2img'
) => {
  const { g } = await buildMiniMaxH3ImageGraph({
    generationMode,
    manager: null,
    state: { system: {}, loras: { loras } } as never,
  });
  const { nodes, edges } = g.getGraph();
  return {
    node: (type: string) => Object.values(nodes).find((node) => node.type === type),
    metadata: g.getMetadataNode() as Record<string, unknown>,
    links: edges.map(
      ({ source, destination }) =>
        `${nodes[source.node_id]?.type}.${source.field} > ${nodes[destination.node_id]?.type}.${destination.field}`
    ),
  };
};

describe('buildMiniMaxH3ImageGraph', () => {
  beforeEach(() => {
    nextId = 0;
    size = { width: 1024, height: 1024 };
    model = { ...identifier('main', 'main', 'minimax-h3-image'), format: 'checkpoint' };
    params = { cfgScale: 7, steps: 30, standaloneVaeModel: components, standaloneTextEncoderModel: encoder };
  });

  it('loads the component folder and encoder and samples from the prompt', async () => {
    const { node, links, metadata } = await run();

    expect(node('minimax_h3_image_model_loader')).toMatchObject({
      component_source: components,
      qwen3_vl_encoder_model: encoder,
    });
    expect(links).toEqual(
      expect.arrayContaining([
        'minimax_h3_image_model_loader.transformer > minimax_h3_image_denoise.transformer',
        'minimax_h3_image_model_loader.text_encoder > minimax_h3_image_text_encoder.text_encoder',
        'minimax_h3_image_model_loader.vae > minimax_h3_image_l2i.vae',
        'string.value > minimax_h3_image_text_encoder.prompt',
        'minimax_h3_image_text_encoder.conditioning > minimax_h3_image_denoise.positive_conditioning',
        'integer.value > minimax_h3_image_denoise.seed',
        'minimax_h3_image_denoise.latents > minimax_h3_image_l2i.latents',
      ])
    );
    expect(metadata).toMatchObject({
      generation_mode: 'minimax_h3_image_txt2img',
      vae: components,
      qwen3_vl_encoder: encoder,
    });
  });

  it('records the fixed six steps and no CFG, whatever the settings of the last model were', async () => {
    const { node, metadata } = await run();
    expect(metadata.steps).toBe(6);
    expect(metadata).not.toHaveProperty('cfg_scale');
    expect(node('minimax_h3_image_denoise')).not.toHaveProperty('steps');
  });

  it('denoises a small image larger and resizes it back', async () => {
    const { node, links, metadata } = await run();
    expect(node('minimax_h3_image_denoise')).toMatchObject({ width: 2048, height: 2048 });
    expect(node('img_resize')).toMatchObject(size);
    expect(links).toContain('minimax_h3_image_l2i.image > img_resize.image');
    expect(metadata).toMatchObject(size);
  });

  it('does not resize an image that is large enough', async () => {
    size = { width: 2560, height: 2048 };
    const { node } = await run();
    expect(node('minimax_h3_image_denoise')).toMatchObject(size);
    expect(node('img_resize')).toBeUndefined();
  });

  it('applies its LoRAs to the transformer', async () => {
    const lora = identifier('own', 'lora', 'minimax-h3-image');
    const { links, metadata } = await run([
      { id: '1', isEnabled: true, model: lora, weight: 0.6 },
      { id: '2', isEnabled: true, model: identifier('video', 'lora', 'minimax-h3'), weight: 1 },
    ]);
    expect(links).toContain(
      'minimax_h3_image_lora_collection_loader.transformer > minimax_h3_image_denoise.transformer'
    );
    expect(links).not.toContain('minimax_h3_image_model_loader.transformer > minimax_h3_image_denoise.transformer');
    expect(metadata.loras).toEqual([{ model: lora, weight: 0.6 }]);
  });

  it('requires the encoder always and the component folder for a single file', async () => {
    params.standaloneVaeModel = null;
    await expect(run()).rejects.toThrow('require a VAE');

    model.format = 'diffusers';
    await expect(run()).resolves.toBeDefined();

    params.standaloneTextEncoderModel = null;
    await expect(run()).rejects.toThrow('encoder');
  });

  it.each(['img2img', 'inpaint', 'outpaint'] as const)('refuses %s', async (generationMode) => {
    await expect(run([], generationMode)).rejects.toMatchObject({ name: 'UnsupportedGenerationModeError' });
  });
});
