import { logger } from 'app/logging/logger';
import { withResultAsync } from 'common/util/result';
import type { CanvasManager } from 'features/controlLayers/konva/CanvasManager';
import { getPrefixedId } from 'features/controlLayers/konva/util';
import type { CanvasControlLayerState, Rect } from 'features/controlLayers/store/types';
import { getControlLayerWarnings } from 'features/controlLayers/store/validators';
import { fetchModelConfigWithTypeGuard } from 'features/metadata/util/modelFetchingHelpers';
import type { Graph } from 'features/nodes/util/graph/generation/Graph';
import { serializeError } from 'serialize-error';
import type { AnyFLUXModelConfig, ImageDTO, Invocation, MainModelConfig } from 'services/api/types';
import { isControlNetModelConfig } from 'services/api/types';
import { assert } from 'tsafe';

const log = logger('system');

type AddControlNetsArg = {
  manager: CanvasManager;
  entities: CanvasControlLayerState[];
  g: Graph;
  rect: Rect;
  collector: Invocation<'collect'>;
  model: MainModelConfig;
};

type AddControlNetsResult = {
  addedControlNets: number;
};

export const addControlNets = async ({
  manager,
  entities,
  g,
  rect,
  collector,
  model,
}: AddControlNetsArg): Promise<AddControlNetsResult> => {
  const validControlLayers = entities
    .filter((entity) => entity.isEnabled)
    .filter((entity) => entity.controlAdapter.type === 'controlnet')
    .filter((entity) => getControlLayerWarnings(entity, model).length === 0);

  const result: AddControlNetsResult = {
    addedControlNets: 0,
  };

  for (const layer of validControlLayers) {
    const getImageDTOResult = await withResultAsync(() => {
      const adapter = manager.adapters.controlLayers.get(layer.id);
      assert(adapter, 'Adapter not found');
      return adapter.renderer.rasterize({ rect, attrs: { opacity: 1, filters: [] }, bg: 'black' });
    });
    if (getImageDTOResult.isErr()) {
      log.warn({ error: serializeError(getImageDTOResult.error) }, 'Error rasterizing control layer');
      continue;
    }

    const imageDTO = getImageDTOResult.value;
    addControlNetToGraph(g, layer, imageDTO, collector);
    result.addedControlNets++;
  }

  return result;
};

type AddT2IAdaptersArg = {
  manager: CanvasManager;
  entities: CanvasControlLayerState[];
  g: Graph;
  rect: Rect;
  collector: Invocation<'collect'>;
  model: MainModelConfig;
};

type AddT2IAdaptersResult = {
  addedT2IAdapters: number;
};

export const addT2IAdapters = async ({
  manager,
  entities,
  g,
  rect,
  collector,
  model,
}: AddT2IAdaptersArg): Promise<AddT2IAdaptersResult> => {
  const validControlLayers = entities
    .filter((entity) => entity.isEnabled)
    .filter((entity) => entity.controlAdapter.type === 't2i_adapter')
    .filter((entity) => getControlLayerWarnings(entity, model).length === 0);

  const result: AddT2IAdaptersResult = {
    addedT2IAdapters: 0,
  };

  for (const layer of validControlLayers) {
    const getImageDTOResult = await withResultAsync(() => {
      const adapter = manager.adapters.controlLayers.get(layer.id);
      assert(adapter, 'Adapter not found');
      return adapter.renderer.rasterize({ rect, attrs: { opacity: 1, filters: [] }, bg: 'black' });
    });
    if (getImageDTOResult.isErr()) {
      log.warn({ error: serializeError(getImageDTOResult.error) }, 'Error rasterizing control layer');
      continue;
    }

    const imageDTO = getImageDTOResult.value;
    addT2IAdapterToGraph(g, layer, imageDTO, collector);
    result.addedT2IAdapters++;
  }

  return result;
};

type AddControlLoRAArg = {
  manager: CanvasManager;
  entities: CanvasControlLayerState[];
  g: Graph;
  rect: Rect;
  model: AnyFLUXModelConfig;
  denoise: Invocation<'flux_denoise'>;
};

export const addControlLoRA = async ({ manager, entities, g, rect, model, denoise }: AddControlLoRAArg) => {
  const validControlLayers = entities
    .filter((entity) => entity.isEnabled)
    .filter((entity) => entity.controlAdapter.type === 'control_lora')
    .filter((entity) => getControlLayerWarnings(entity, model).length === 0);

  const validControlLayer = validControlLayers[0];
  if (validControlLayer === undefined) {
    // No valid control LoRA found
    return;
  }

  assert(model.variant !== 'dev_fill', 'FLUX Control LoRA is not compatible with FLUX Fill.');
  assert(validControlLayers.length <= 1, 'Cannot add more than one FLUX control LoRA.');

  const getImageDTOResult = await withResultAsync(() => {
    const adapter = manager.adapters.controlLayers.get(validControlLayer.id);
    assert(adapter, 'Adapter not found');
    return adapter.renderer.rasterize({ rect, attrs: { opacity: 1, filters: [] }, bg: 'black' });
  });
  if (getImageDTOResult.isErr()) {
    log.warn({ error: serializeError(getImageDTOResult.error) }, 'Error rasterizing control layer');
    return;
  }

  const imageDTO = getImageDTOResult.value;
  addControlLoRAToGraph(g, validControlLayer, imageDTO, denoise);
};

const addControlNetToGraph = (
  g: Graph,
  layer: CanvasControlLayerState,
  imageDTO: ImageDTO,
  collector: Invocation<'collect'>
) => {
  const { id, controlAdapter } = layer;
  assert(controlAdapter.type === 'controlnet');
  const { beginEndStepPct, model, weight, controlMode } = controlAdapter;
  assert(model !== null);
  const { image_name } = imageDTO;

  const controlNet = g.addNode({
    id: `control_net_${id}`,
    type: model.base === 'flux' ? 'flux_controlnet' : 'controlnet',
    begin_step_percent: beginEndStepPct[0],
    end_step_percent: beginEndStepPct[1],
    control_mode: model.base === 'flux' ? undefined : controlMode,
    resize_mode: 'just_resize',
    control_model: model,
    control_weight: weight,
    image: { image_name },
  });
  g.addEdge(controlNet, 'control', collector, 'item');
};

const addT2IAdapterToGraph = (
  g: Graph,
  layer: CanvasControlLayerState,
  imageDTO: ImageDTO,
  collector: Invocation<'collect'>
) => {
  const { id, controlAdapter } = layer;
  assert(controlAdapter.type === 't2i_adapter');
  const { beginEndStepPct, model, weight } = controlAdapter;
  assert(model !== null);
  const { image_name } = imageDTO;

  const t2iAdapter = g.addNode({
    id: `t2i_adapter_${id}`,
    type: 't2i_adapter',
    begin_step_percent: beginEndStepPct[0],
    end_step_percent: beginEndStepPct[1],
    resize_mode: 'just_resize',
    t2i_adapter_model: model,
    weight: weight,
    image: { image_name },
  });

  g.addEdge(t2iAdapter, 't2i_adapter', collector, 'item');
};

const addControlLoRAToGraph = (
  g: Graph,
  layer: CanvasControlLayerState,
  imageDTO: ImageDTO,
  denoise: Invocation<'flux_denoise'>
) => {
  const { id, controlAdapter } = layer;
  assert(controlAdapter.type === 'control_lora');
  const { model, weight } = controlAdapter;
  assert(model !== null);
  const { image_name } = imageDTO;

  const controlLoRA = g.addNode({
    id: `control_lora_${id}`,
    type: 'flux_control_lora_loader',
    lora: model,
    image: { image_name },
    weight: weight,
  });

  g.addEdge(controlLoRA, 'control_lora', denoise, 'control_lora');
};

type AddZImageControlArg = {
  manager: CanvasManager;
  entities: CanvasControlLayerState[];
  g: Graph;
  rect: Rect;
  denoise: Invocation<'z_image_denoise'>;
};

export const addZImageControl = async ({ manager, entities, g, rect, denoise }: AddZImageControlArg) => {
  const validControlLayers = entities
    .filter((entity) => entity.isEnabled)
    .filter((entity) => entity.controlAdapter.type === 'z_image_control')
    .filter((entity) => entity.controlAdapter.model !== null);

  // Z-Image supports only one control at a time (control input is not a collection)
  const validControlLayer = validControlLayers[0];
  if (validControlLayer === undefined) {
    return;
  }

  assert(validControlLayers.length <= 1, 'Cannot add more than one Z-Image control.');

  const getImageDTOResult = await withResultAsync(() => {
    const adapter = manager.adapters.controlLayers.get(validControlLayer.id);
    assert(adapter, 'Adapter not found');
    return adapter.renderer.rasterize({ rect, attrs: { opacity: 1, filters: [] }, bg: 'black' });
  });
  if (getImageDTOResult.isErr()) {
    log.warn({ error: serializeError(getImageDTOResult.error) }, 'Error rasterizing Z-Image control layer');
    return;
  }

  const imageDTO = getImageDTOResult.value;
  addZImageControlToGraph(g, validControlLayer, imageDTO, denoise);
};

const addZImageControlToGraph = (
  g: Graph,
  layer: CanvasControlLayerState,
  imageDTO: ImageDTO,
  denoise: Invocation<'z_image_denoise'>
) => {
  const { id, controlAdapter } = layer;
  assert(controlAdapter.type === 'z_image_control');
  const { model, weight, beginEndStepPct } = controlAdapter;
  assert(model !== null);
  const { image_name } = imageDTO;

  const zImageControl = g.addNode({
    id: `z_image_control_${id}`,
    type: 'z_image_control',
    control_model: model,
    control_context_scale: weight,
    begin_step_percent: beginEndStepPct[0],
    end_step_percent: beginEndStepPct[1],
    image: { image_name },
  });

  g.addEdge(zImageControl, 'control', denoise, 'control');
};

type AddAnimaLLLiteControlArg = {
  manager: CanvasManager;
  entities: CanvasControlLayerState[];
  g: Graph;
  rect: Rect;
  collect: Invocation<'collect'>;
  model: MainModelConfig;
};

type AddAnimaLLLiteControlResult = {
  addedAnimaLLLiteControls: number;
};

export const addAnimaLLLiteControl = async ({
  manager,
  entities,
  g,
  rect,
  collect,
  model,
}: AddAnimaLLLiteControlArg): Promise<AddAnimaLLLiteControlResult> => {
  const validControlLayers = entities
    .filter((entity) => entity.isEnabled)
    .filter((entity) => entity.controlAdapter.type === 'anima_lllite')
    .filter((entity) => getControlLayerWarnings(entity, model, entities).length === 0);

  const result: AddAnimaLLLiteControlResult = {
    addedAnimaLLLiteControls: 0,
  };

  for (const layer of validControlLayers) {
    const getImageDTOResult = await withResultAsync(() => {
      const adapter = manager.adapters.controlLayers.get(layer.id);
      assert(adapter, 'Adapter not found');
      return adapter.renderer.rasterize({ rect, attrs: { opacity: 1, filters: [] }, bg: 'black' });
    });
    if (getImageDTOResult.isErr()) {
      log.warn({ error: serializeError(getImageDTOResult.error) }, 'Error rasterizing Anima control layer');
      continue;
    }

    const imageDTO = getImageDTOResult.value;
    addAnimaLLLiteControlToGraph(g, layer, imageDTO, collect);
    result.addedAnimaLLLiteControls++;
  }

  return result;
};

const addAnimaLLLiteControlToGraph = (
  g: Graph,
  layer: CanvasControlLayerState,
  imageDTO: ImageDTO,
  collect: Invocation<'collect'>
) => {
  const { id, controlAdapter } = layer;
  assert(controlAdapter.type === 'anima_lllite');
  const { model, weight, beginEndStepPct } = controlAdapter;
  assert(model !== null);
  const { image_name } = imageDTO;

  const animaLLLite = g.addNode({
    id: `anima_lllite_${id}`,
    type: 'anima_lllite',
    control_model: model,
    weight,
    begin_step_percent: beginEndStepPct[0],
    end_step_percent: beginEndStepPct[1],
    image: { image_name },
  });

  g.addEdge(animaLLLite, 'control', collect, 'item');
};

type AddSingleControlArg<T extends Invocation<'flux2_denoise' | 'qwen_image_denoise' | 'krea2_denoise'>> = {
  manager: CanvasManager;
  entities: CanvasControlLayerState[];
  g: Graph;
  rect: Rect;
  denoise: T;
  model: MainModelConfig;
};

/** The one usable control layer of a base whose denoise node takes a single control, with its rasterized image. */
const getSingleControl = async <T extends CanvasControlLayerState['controlAdapter']['type']>(
  type: T,
  { manager, entities, rect, model }: Pick<AddSingleControlArg<never>, 'manager' | 'entities' | 'rect' | 'model'>
) => {
  const validControlLayers = entities
    .filter((entity) => entity.isEnabled)
    .filter((entity) => entity.controlAdapter.type === type)
    .filter((entity) => getControlLayerWarnings(entity, model).length === 0);
  const layer = validControlLayers[0];
  if (layer === undefined) {
    return null;
  }
  assert(validControlLayers.length === 1, 'This model supports only one control layer at a time.');

  const getImageDTOResult = await withResultAsync(() => {
    const adapter = manager.adapters.controlLayers.get(layer.id);
    assert(adapter, 'Adapter not found');
    return adapter.renderer.rasterize({ rect, attrs: { opacity: 1, filters: [] }, bg: 'black' });
  });
  if (getImageDTOResult.isErr()) {
    log.warn({ error: serializeError(getImageDTOResult.error) }, 'Error rasterizing control layer');
    return null;
  }

  const controlAdapter = layer.controlAdapter as Extract<CanvasControlLayerState['controlAdapter'], { type: T }>;
  return { id: layer.id, controlAdapter, image: { image_name: getImageDTOResult.value.image_name } };
};

/** A control node that also conditions on the region being regenerated, see `addControlInpaintRegion`. */
export type InpaintableControl = Invocation<'flux2_control' | 'qwen_image_control'>;

export const addFlux2Control = async (
  arg: AddSingleControlArg<Invocation<'flux2_denoise'>>
): Promise<InpaintableControl | null> => {
  const { g, denoise } = arg;
  const control = await getSingleControl('flux2_control', arg);
  if (!control) {
    return null;
  }
  const { model, weight, beginEndStepPct } = control.controlAdapter;
  assert(model !== null);
  const node = g.addNode({
    id: `flux2_control_${control.id}`,
    type: 'flux2_control',
    control_model: model,
    control_context_scale: weight,
    begin_step_percent: beginEndStepPct[0],
    end_step_percent: beginEndStepPct[1],
    image: control.image,
  });
  g.addEdge(node, 'control', denoise, 'control');
  return node;
};

/** Returns null for an InstantX ControlNet: it has no input for an inpainted region, and the backend refuses one. */
export const addQwenImageControl = async (
  arg: AddSingleControlArg<Invocation<'qwen_image_denoise'>> & { vaeSource: Invocation<'qwen_image_model_loader'> }
): Promise<InpaintableControl | null> => {
  const { g, denoise, vaeSource } = arg;
  const control = await getSingleControl('qwen_image_control', arg);
  if (!control) {
    return null;
  }
  const { model, weight, beginEndStepPct } = control.controlAdapter;
  assert(model !== null);
  const modelConfig = await fetchModelConfigWithTypeGuard(model.key, isControlNetModelConfig);
  const node = g.addNode({
    id: `qwen_image_control_${control.id}`,
    type: 'qwen_image_control',
    control_model: model,
    control_context_scale: weight,
    begin_step_percent: beginEndStepPct[0],
    end_step_percent: beginEndStepPct[1],
    image: control.image,
  });
  g.addEdge(node, 'control', denoise, 'control');
  // The denoise node encodes the control images itself
  g.addEdge(vaeSource, 'vae', denoise, 'vae');
  const isInstantX = 'control_architecture' in modelConfig && modelConfig.control_architecture === 'instantx_union';
  return isInstantX ? null : node;
};

/**
 * Krea-2 takes the control image as latents at exactly the denoise size, so this must run after the generation mode
 * helper has set the denoise dimensions.
 */
export const addKrea2ControlLoRA = async (
  arg: AddSingleControlArg<Invocation<'krea2_denoise'>> & { vaeSource: Invocation<'krea2_model_loader'> }
): Promise<void> => {
  const { g, denoise, vaeSource } = arg;
  const control = await getSingleControl('control_lora', arg);
  // A weight of 0 turns the Control LoRA off, so don't encode its image for nothing
  if (!control || control.controlAdapter.weight === 0) {
    return;
  }
  const { model, weight } = control.controlAdapter;
  assert(model !== null);
  assert(
    denoise.width !== undefined && denoise.height !== undefined,
    'Krea-2 denoise dimensions must be set before the control image is encoded'
  );
  const i2l = g.addNode({
    id: `control_lora_i2l_${control.id}`,
    type: 'qwen_image_i2l',
    image: control.image,
    width: denoise.width,
    height: denoise.height,
  });
  const controlLoRA = g.addNode({
    id: `control_lora_${control.id}`,
    type: 'krea2_control_lora',
    lora: model,
    weight,
  });
  g.addEdge(vaeSource, 'vae', i2l, 'vae');
  g.addEdge(i2l, 'latents', controlLoRA, 'control_latents');
  g.addEdge(controlLoRA, 'control_lora', denoise, 'control_lora');
};

type RegionImageSource =
  | string
  | Invocation<
      'img_resize' | 'mask_combine' | 'infill_patchmatch' | 'infill_cv2' | 'infill_lama' | 'infill_rgba' | 'infill_tile'
    >;

/**
 * Tells a control node which region is being regenerated. Sources are image names or nodes that output an image; the
 * mask is the canvas mask.
 */
export const addControlInpaintRegion = (
  g: Graph,
  control: InpaintableControl,
  image: RegionImageSource,
  mask: RegionImageSource
) => {
  // The canvas mask is white = keep, but the control node expects white = regenerate - invert before wiring.
  const invertMask = g.addNode({ type: 'img_lerp', id: getPrefixedId('invert_control_mask'), min: 255, max: 0 });
  if (typeof mask === 'string') {
    invertMask.image = { image_name: mask };
  } else {
    g.addEdge(mask, 'image', invertMask, 'image');
  }
  if (typeof image === 'string') {
    control.inpaint_image = { image_name: image };
  } else {
    g.addEdge(image, 'image', control, 'inpaint_image');
  }
  g.addEdge(invertMask, 'image', control, 'inpaint_mask');
};
