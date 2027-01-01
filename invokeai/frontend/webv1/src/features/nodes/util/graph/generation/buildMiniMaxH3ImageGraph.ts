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
import { getMiniMaxH3ImageDenoiseSize } from 'features/nodes/util/graph/generation/minimaxH3ImageSize';
import { selectCanvasOutputFields } from 'features/nodes/util/graph/graphBuilderUtils';
import type { GraphBuilderArg, GraphBuilderReturn, ImageOutputNodes } from 'features/nodes/util/graph/types';
import { UnsupportedGenerationModeError } from 'features/nodes/util/graph/types';
import { selectActiveTab } from 'features/ui/store/uiSelectors';
import type { Invocation } from 'services/api/types';
import { isNonRefinerMainModelConfig } from 'services/api/types';
import { assert } from 'tsafe';

const log = logger('system');

// `NUM_STEPS` in invokeai/backend/minimax_h3_image/constants.py
const NUM_STEPS = 6;

export const buildMiniMaxH3ImageGraph = async (arg: GraphBuilderArg): Promise<GraphBuilderReturn> => {
  const { generationMode, state, manager } = arg;

  log.debug({ generationMode, manager: manager?.id }, 'Building MiniMax H3-Image graph');

  if (generationMode !== 'txt2img') {
    throw new UnsupportedGenerationModeError(
      `MiniMax H3-Image only supports text-to-image in this interface, but got generation mode: ${generationMode}`
    );
  }

  const model = selectMainModelConfig(state);
  assert(model, 'No model selected');
  assert(model.base === 'minimax-h3-image', 'Selected model is not a MiniMax H3-Image model');

  const { standaloneVaeModel: componentSource, standaloneTextEncoderModel } = selectParamsSlice(state);

  // A single-file model is only the transformer, and no release bundles the encoder. (Also enforced in readiness.)
  assert(model.format === 'diffusers' || componentSource, 'Single-file MiniMax H3-Image models require a VAE');
  assert(standaloneTextEncoderModel, 'MiniMax H3-Image models require the Qwen3-VL 32B encoder');

  const g = new Graph(getPrefixedId('minimax_h3_image_graph'));
  const modelLoader = g.addNode({
    type: 'minimax_h3_image_model_loader',
    id: getPrefixedId('minimax_h3_image_model_loader'),
    model,
    component_source: componentSource ?? undefined,
    qwen3_vl_encoder_model: standaloneTextEncoderModel,
  });
  const positivePrompt = g.addNode({ type: 'string', id: getPrefixedId('positive_prompt') });
  const posCond = g.addNode({ type: 'minimax_h3_image_text_encoder', id: getPrefixedId('pos_prompt') });
  const seed = g.addNode({ type: 'integer', id: getPrefixedId('seed') });
  // The model is distilled to a fixed schedule without guidance, so there are no steps, CFG or negative prompt to set
  const denoise = g.addNode({ type: 'minimax_h3_image_denoise', id: getPrefixedId('denoise_latents') });
  const l2i = g.addNode({ type: 'minimax_h3_image_l2i', id: getPrefixedId('l2i') });

  g.addEdge(modelLoader, 'transformer', denoise, 'transformer');
  g.addEdge(modelLoader, 'text_encoder', posCond, 'text_encoder');
  g.addEdge(modelLoader, 'vae', l2i, 'vae');
  g.addEdge(positivePrompt, 'value', posCond, 'prompt');
  g.addEdge(posCond, 'conditioning', denoise, 'positive_conditioning');
  g.addEdge(seed, 'value', denoise, 'seed');
  g.addEdge(denoise, 'latents', l2i, 'latents');

  addTransformerLoRAs({
    state,
    g,
    base: 'minimax-h3-image',
    loaderType: 'minimax_h3_image_lora_collection_loader',
    modelLoader,
    denoise,
  });

  const modelConfig = await fetchModelConfigWithTypeGuard(model.key, isNonRefinerMainModelConfig);
  assert(modelConfig.base === 'minimax-h3-image');

  g.upsertMetadata({
    generation_mode: 'minimax_h3_image_txt2img',
    model: Graph.getModelMetadataField(modelConfig),
    steps: NUM_STEPS,
    vae: componentSource ?? undefined,
    qwen3_vl_encoder: standaloneTextEncoderModel,
  });
  g.addEdgeToMetadata(seed, 'value', 'seed');
  g.addEdgeToMetadata(positivePrompt, 'value', 'positive_prompt');

  let canvasOutput: Invocation<ImageOutputNodes> = addTextToImage({
    g,
    state,
    denoise,
    l2i,
    getDenoiseSize: getMiniMaxH3ImageDenoiseSize,
  });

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
