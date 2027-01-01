import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('app/logging/logger', () => ({ logger: () => ({ debug: vi.fn() }) }));

let nextId = 0;
vi.mock('features/controlLayers/konva/util', () => ({
  getPrefixedId: (prefix: string) => `${prefix}:${nextId++}`,
}));

const identifier = (key: string, type: string, base: string) => ({ key, hash: `${key}-hash`, name: key, base, type });

let model: Record<string, unknown> = {};
let params: Record<string, unknown> = {};

vi.mock('features/controlLayers/store/paramsSlice', () => ({
  selectMainModelConfig: vi.fn(() => model),
  selectParamsSlice: vi.fn(() => params),
}));
vi.mock('features/controlLayers/store/selectors', () => ({ selectCanvasMetadata: vi.fn(() => ({})) }));
vi.mock('features/metadata/util/modelFetchingHelpers', () => ({
  fetchModelConfigWithTypeGuard: vi.fn(() => Promise.resolve(model)),
}));
vi.mock('features/nodes/util/graph/generation/addTextToImage', () => ({
  addTextToImage: vi.fn(({ denoise, l2i }) => {
    denoise.width = 832;
    denoise.height = 1216;
    return l2i;
  }),
}));
vi.mock('features/nodes/util/graph/graphBuilderUtils', () => ({
  selectCanvasOutputFields: vi.fn(() => ({})),
  selectPresetModifiedPrompts: vi.fn(() => ({ positive: 'a prompt', negative: 'a negative prompt' })),
}));
vi.mock('features/ui/store/uiSelectors', () => ({ selectActiveTab: vi.fn(() => 'generate') }));

import { buildFlux3Graph } from './buildFlux3Graph';
import { buildMossImageGraph } from './buildMossImageGraph';
import { buildQwenImage21Graph } from './buildQwenImage21Graph';

const cases = [
  {
    name: 'FLUX.3',
    build: buildFlux3Graph,
    base: 'flux3',
    prefix: 'flux3',
    decodeType: 'flux2_vae_decode',
    denoiseReadsVae: true,
    encoderType: 'qwen3_vl_encoder',
    promptSource: 'string',
    supportsCfgSchedule: true,
  },
  {
    name: 'MOSS-Image',
    build: buildMossImageGraph,
    base: 'moss-image',
    prefix: 'moss_image',
    decodeType: 'flux2_vae_decode',
    denoiseReadsVae: true,
    encoderType: 'qwen3_5_encoder',
    promptSource: 'moss_image_layout_prompt',
    supportsCfgSchedule: false,
  },
  {
    name: 'Qwen-Image-2.1',
    build: buildQwenImage21Graph,
    base: 'qwen-image-2-1',
    prefix: 'qwen_image_2_1',
    decodeType: 'qwen_image_2_1_l2i',
    denoiseReadsVae: false,
    encoderType: 'qwen3_vl_encoder',
    promptSource: 'string',
    supportsCfgSchedule: true,
  },
];

describe.each(cases)('the $name graph', (testCase) => {
  const { build, base, prefix, decodeType, denoiseReadsVae, encoderType, promptSource, supportsCfgSchedule } = testCase;
  const vae = identifier('vae', 'vae', base);
  const encoder = identifier('encoder', encoderType, 'any');

  const run = async (
    loras: unknown[] = [],
    generationMode: 'txt2img' | 'img2img' | 'inpaint' | 'outpaint' = 'txt2img'
  ) => {
    const { g } = await build({
      generationMode,
      manager: null,
      state: { system: {}, loras: { loras } } as never,
    });
    const { nodes, edges } = g.getGraph();
    const typeOf = (id: string) => nodes[id]?.type;
    return {
      nodes: Object.values(nodes),
      metadata: g.getMetadataNode() as Record<string, unknown>,
      links: edges.map(
        ({ source, destination }) =>
          `${typeOf(source.node_id)}.${source.field} > ${typeOf(destination.node_id)}.${destination.field}`
      ),
    };
  };

  beforeEach(() => {
    nextId = 0;
    model = { ...identifier('main', 'main', base), format: 'gguf_quantized' };
    params = { cfgScale: 1, steps: 8, standaloneVaeModel: vae, standaloneTextEncoderModel: encoder };
  });

  it('loads the selected components and samples from the prompt', async () => {
    const { nodes, links, metadata } = await run();

    expect(nodes.find((node) => node.type === `${prefix}_model_loader`)).toMatchObject({
      vae_model: vae,
      [`${encoderType}_model`]: encoder,
    });
    expect(links).toEqual(
      expect.arrayContaining([
        `${prefix}_model_loader.transformer > ${prefix}_denoise.transformer`,
        `${prefix}_model_loader.vae > ${decodeType}.vae`,
        `${prefix}_model_loader.${encoderType} > ${prefix}_text_encoder.${encoderType}`,
        `${promptSource}.value > ${prefix}_text_encoder.prompt`,
        `${prefix}_text_encoder.conditioning > ${prefix}_denoise.positive_conditioning`,
        `integer.value > ${prefix}_denoise.seed`,
        `${prefix}_denoise.latents > ${decodeType}.latents`,
      ])
    );
    expect(links.includes(`${prefix}_model_loader.vae > ${prefix}_denoise.vae`)).toBe(denoiseReadsVae);
    expect(metadata).toMatchObject({ generation_mode: `${prefix}_txt2img`, vae, [encoderType]: encoder });
  });

  it.each([
    { cfgScale: 1, encoders: 1, negative: undefined },
    { cfgScale: 3.5, encoders: 2, negative: 'a negative prompt' },
  ])('encodes the negative prompt only when CFG is on ($cfgScale)', async ({ cfgScale, encoders, negative }) => {
    params.cfgScale = cfgScale;
    const { nodes, metadata } = await run();
    expect(nodes.filter((node) => node.type === `${prefix}_text_encoder`)).toHaveLength(encoders);
    expect(metadata.negative_prompt).toBe(negative);
  });

  it(`${supportsCfgSchedule ? 'accepts' : 'refuses'} a CFG value per step`, async () => {
    params.cfgScale = [1, 3.5];
    if (supportsCfgSchedule) {
      expect((await run()).metadata.negative_prompt).toBe('a negative prompt');
    } else {
      await expect(run()).rejects.toThrow('CFG schedule');
    }
  });

  it('applies only the enabled LoRAs of its own base, to the transformer', async () => {
    const own = identifier('own', 'lora', base);
    const { nodes, links, metadata } = await run([
      { id: '1', isEnabled: true, model: own, weight: 0.6 },
      { id: '2', isEnabled: false, model: identifier('disabled', 'lora', base), weight: 1 },
      { id: '3', isEnabled: true, model: identifier('other', 'lora', 'sdxl'), weight: 1 },
    ]);

    expect(nodes.filter((node) => node.type === 'lora_selector')).toMatchObject([{ lora: own, weight: 0.6 }]);
    expect(links).toContain(`${prefix}_model_loader.transformer > ${prefix}_lora_collection_loader.transformer`);
    expect(links).toContain(`${prefix}_lora_collection_loader.transformer > ${prefix}_denoise.transformer`);
    expect(links).not.toContain(`${prefix}_model_loader.transformer > ${prefix}_denoise.transformer`);
    expect(metadata.loras).toEqual([{ model: own, weight: 0.6 }]);
  });

  it('requires the components unless the model is a Diffusers one', async () => {
    params.standaloneVaeModel = null;
    params.standaloneTextEncoderModel = null;
    await expect(run()).rejects.toThrow('require a VAE');

    model.format = 'diffusers';
    const { nodes } = await run();
    expect(nodes.find((node) => node.type === `${prefix}_model_loader`)).not.toHaveProperty('vae_model', vae);
  });

  it.runIf(promptSource === 'moss_image_layout_prompt')('lays the prompt out at the size it denoises', async () => {
    const { nodes, links } = await run();
    expect(nodes.find((node) => node.type === promptSource)).toMatchObject({ width: 832, height: 1216 });
    expect(links).toContain(`string.value > ${promptSource}.prompt`);
  });

  it.each(['img2img', 'inpaint', 'outpaint'] as const)('refuses %s', async (generationMode) => {
    await expect(run([], generationMode)).rejects.toMatchObject({ name: 'UnsupportedGenerationModeError' });
  });
});
