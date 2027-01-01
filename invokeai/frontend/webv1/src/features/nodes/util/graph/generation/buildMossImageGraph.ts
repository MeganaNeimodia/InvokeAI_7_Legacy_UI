import { logger } from 'app/logging/logger';
import { getPrefixedId } from 'features/controlLayers/konva/util';
import { selectMainModelConfig, selectParamsSlice } from 'features/controlLayers/store/paramsSlice';
import { selectCanvasMetadata } from 'features/controlLayers/store/selectors';
import { fetchModelConfigWithTypeGuard } from 'features/metadata/util/modelFetchingHelpers';
import { addNSFWChecker } from 'features/nodes/util/graph/generation/addNSFWChecker';
import { addTextToImage } from 'features/nodes/util/graph/generation/addTextToImage';
import { addTransformerLoRAs } from 'features/nodes/util/graph/generation/addTransformerLoRAs';
import { addWatermarker } from 'features/nodes/util/graph/generation/addWatermarker';
import { Graph } from 'features/nodes/util/graph/generation/Graph';
import { selectCanvasOutputFields, selectPresetModifiedPrompts } from 'features/nodes/util/graph/graphBuilderUtils';
import type { GraphBuilderArg, GraphBuilderReturn, ImageOutputNodes } from 'features/nodes/util/graph/types';
import { UnsupportedGenerationModeError } from 'features/nodes/util/graph/types';
import { selectActiveTab } from 'features/ui/store/uiSelectors';
import type { Invocation } from 'services/api/types';
import { isNonRefinerMainModelConfig } from 'services/api/types';
import { assert } from 'tsafe';

const log = logger('system');

export const buildMossImageGraph = async (arg: GraphBuilderArg): Promise<GraphBuilderReturn> => {
  const { generationMode, state, manager } = arg;

  log.debug({ generationMode, manager: manager?.id }, 'Building MOSS-Image graph');

  if (generationMode !== 'txt2img') {
    throw new UnsupportedGenerationModeError(
      `MOSS-Image only supports text-to-image in this interface, but got generation mode: ${generationMode}`
    );
  }

  const model = selectMainModelConfig(state);
  assert(model, 'No model selected');
  assert(model.base === 'moss-image', 'Selected model is not a MOSS-Image model');

  const { cfgScale: cfg_scale, steps, standaloneVaeModel, standaloneTextEncoderModel } = selectParamsSlice(state);

  // Only a Diffusers model bundles its VAE and encoder. (Also enforced in readiness.)
  if (model.format !== 'diffusers') {
    assert(standaloneVaeModel, 'Non-Diffusers MOSS-Image models require a VAE');
    assert(standaloneTextEncoderModel, 'Non-Diffusers MOSS-Image models require a Qwen3.5 9B encoder');
  }

  // The denoise node takes one CFG value for all steps
  assert(typeof cfg_scale === 'number', 'MOSS-Image does not support a CFG schedule');

  const prompts = selectPresetModifiedPrompts(state);

  const g = new Graph(getPrefixedId('moss_image_graph'));
  const modelLoader = g.addNode({
    type: 'moss_image_model_loader',
    id: getPrefixedId('moss_image_model_loader'),
    model,
    vae_model: standaloneVaeModel ?? undefined,
    qwen3_5_encoder_model: standaloneTextEncoderModel ?? undefined,
  });
  const positivePrompt = g.addNode({ type: 'string', id: getPrefixedId('positive_prompt') });
  // Compiles a JSON layout draft, as the MOSS-Image prompt enhancer writes, for the image size. Other text passes through.
  const layoutPrompt = g.addNode({ type: 'moss_image_layout_prompt', id: getPrefixedId('layout_prompt') });
  const posCond = g.addNode({ type: 'moss_image_text_encoder', id: getPrefixedId('pos_prompt') });
  const seed = g.addNode({ type: 'integer', id: getPrefixedId('seed') });
  const denoise = g.addNode({ type: 'moss_image_denoise', id: getPrefixedId('denoise_latents'), cfg_scale, steps });
  const l2i = g.addNode({ type: 'flux2_vae_decode', id: getPrefixedId('l2i') });

  g.addEdge(modelLoader, 'transformer', denoise, 'transformer');
  g.addEdge(modelLoader, 'qwen3_5_encoder', posCond, 'qwen3_5_encoder');
  g.addEdge(modelLoader, 'vae', l2i, 'vae');
  // The denoise node reads the VAE's statistics, which define the latent space it works in
  g.addEdge(modelLoader, 'vae', denoise, 'vae');
  g.addEdge(positivePrompt, 'value', layoutPrompt, 'prompt');
  g.addEdge(layoutPrompt, 'value', posCond, 'prompt');
  g.addEdge(posCond, 'conditioning', denoise, 'positive_conditioning');
  g.addEdge(seed, 'value', denoise, 'seed');
  g.addEdge(denoise, 'latents', l2i, 'latents');

  // The negative prompt is only read when CFG is on
  if (cfg_scale > 1) {
    const negCond = g.addNode({
      type: 'moss_image_text_encoder',
      id: getPrefixedId('neg_prompt'),
      prompt: prompts.negative,
    });
    g.addEdge(modelLoader, 'qwen3_5_encoder', negCond, 'qwen3_5_encoder');
    g.addEdge(negCond, 'conditioning', denoise, 'negative_conditioning');
    g.upsertMetadata({ negative_prompt: prompts.negative });
  }

  addTransformerLoRAs({
    state,
    g,
    base: 'moss-image',
    loaderType: 'moss_image_lora_collection_loader',
    modelLoader,
    denoise,
  });

  const modelConfig = await fetchModelConfigWithTypeGuard(model.key, isNonRefinerMainModelConfig);
  assert(modelConfig.base === 'moss-image');

  g.upsertMetadata({
    generation_mode: 'moss_image_txt2img',
    cfg_scale,
    model: Graph.getModelMetadataField(modelConfig),
    steps,
    vae: standaloneVaeModel ?? undefined,
    qwen3_5_encoder: standaloneTextEncoderModel ?? undefined,
  });
  g.addEdgeToMetadata(seed, 'value', 'seed');
  g.addEdgeToMetadata(positivePrompt, 'value', 'positive_prompt');

  let canvasOutput: Invocation<ImageOutputNodes> = addTextToImage({ g, state, denoise, l2i });
  layoutPrompt.width = denoise.width;
  layoutPrompt.height = denoise.height;

  if (state.system.shouldUseNSFWChecker) {
    canvasOutput = addNSFWChecker(g, canvasOutput);
  }

  if (state.system.shouldUseWatermarker) {
    canvasOutput = addWatermarker(g, canvasOutput);
  }

  g.updateNode(canvasOutput, selectCanvasOutputFields(state));

  if (selectActiveTab(state) === 'canvas') {
    g.upsertMetadata(selectCanvasMetadata(state));
  }

  g.setMetadataReceivingNode(canvasOutput);

  return { g, seed, positivePrompt };
};
