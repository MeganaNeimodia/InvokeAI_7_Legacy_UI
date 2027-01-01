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

export const buildQwenImage21Graph = async (arg: GraphBuilderArg): Promise<GraphBuilderReturn> => {
  const { generationMode, state, manager } = arg;

  log.debug({ generationMode, manager: manager?.id }, 'Building Qwen-Image-2.1 graph');

  if (generationMode !== 'txt2img') {
    throw new UnsupportedGenerationModeError(
      `Qwen-Image-2.1 only supports text-to-image in this interface, but got generation mode: ${generationMode}`
    );
  }

  const model = selectMainModelConfig(state);
  assert(model, 'No model selected');
  assert(model.base === 'qwen-image-2-1', 'Selected model is not a Qwen-Image-2.1 model');

  const { cfgScale: cfg_scale, steps, standaloneVaeModel, standaloneQwen3VLEncoderModel } = selectParamsSlice(state);

  // Only a Diffusers model bundles its VAE and encoder. (Also enforced in readiness.)
  if (model.format !== 'diffusers') {
    assert(standaloneVaeModel, 'Non-Diffusers Qwen-Image-2.1 models require a VAE');
    assert(standaloneQwen3VLEncoderModel, 'Non-Diffusers Qwen-Image-2.1 models require a Qwen3-VL encoder');
  }

  const prompts = selectPresetModifiedPrompts(state);
  // The negative prompt is only read when CFG is on
  const useCfg = Array.isArray(cfg_scale) ? cfg_scale.some((value) => value > 1) : cfg_scale > 1;

  const g = new Graph(getPrefixedId('qwen_image_2_1_graph'));
  const modelLoader = g.addNode({
    type: 'qwen_image_2_1_model_loader',
    id: getPrefixedId('qwen_image_2_1_model_loader'),
    model,
    vae_model: standaloneVaeModel ?? undefined,
    qwen3_vl_encoder_model: standaloneQwen3VLEncoderModel ?? undefined,
  });
  const positivePrompt = g.addNode({ type: 'string', id: getPrefixedId('positive_prompt') });
  const posCond = g.addNode({ type: 'qwen_image_2_1_text_encoder', id: getPrefixedId('pos_prompt') });
  const seed = g.addNode({ type: 'integer', id: getPrefixedId('seed') });
  const denoise = g.addNode({ type: 'qwen_image_2_1_denoise', id: getPrefixedId('denoise_latents'), cfg_scale, steps });
  const l2i = g.addNode({ type: 'qwen_image_2_1_l2i', id: getPrefixedId('l2i') });

  g.addEdge(modelLoader, 'transformer', denoise, 'transformer');
  g.addEdge(modelLoader, 'qwen3_vl_encoder', posCond, 'qwen3_vl_encoder');
  g.addEdge(modelLoader, 'vae', l2i, 'vae');
  g.addEdge(positivePrompt, 'value', posCond, 'prompt');
  g.addEdge(posCond, 'conditioning', denoise, 'positive_conditioning');
  g.addEdge(seed, 'value', denoise, 'seed');
  g.addEdge(denoise, 'latents', l2i, 'latents');

  if (useCfg) {
    const negCond = g.addNode({
      type: 'qwen_image_2_1_text_encoder',
      id: getPrefixedId('neg_prompt'),
      prompt: prompts.negative,
    });
    g.addEdge(modelLoader, 'qwen3_vl_encoder', negCond, 'qwen3_vl_encoder');
    g.addEdge(negCond, 'conditioning', denoise, 'negative_conditioning');
    g.upsertMetadata({ negative_prompt: prompts.negative });
  }

  addTransformerLoRAs({
    state,
    g,
    base: 'qwen-image-2-1',
    loaderType: 'qwen_image_2_1_lora_collection_loader',
    modelLoader,
    denoise,
  });

  const modelConfig = await fetchModelConfigWithTypeGuard(model.key, isNonRefinerMainModelConfig);
  assert(modelConfig.base === 'qwen-image-2-1');

  g.upsertMetadata({
    generation_mode: 'qwen_image_2_1_txt2img',
    cfg_scale,
    model: Graph.getModelMetadataField(modelConfig),
    steps,
    vae: standaloneVaeModel ?? undefined,
    qwen3_vl_encoder: standaloneQwen3VLEncoderModel ?? undefined,
  });
  g.addEdgeToMetadata(seed, 'value', 'seed');
  g.addEdgeToMetadata(positivePrompt, 'value', 'positive_prompt');

  let canvasOutput: Invocation<ImageOutputNodes> = addTextToImage({ g, state, denoise, l2i });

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
