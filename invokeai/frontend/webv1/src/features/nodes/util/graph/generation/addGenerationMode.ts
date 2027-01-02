import type { RootState } from 'app/store/store';
import type { CanvasManager } from 'features/controlLayers/konva/CanvasManager';
import { getPrefixedId } from 'features/controlLayers/konva/util';
import type { GenerationMode } from 'features/controlLayers/store/types';
import { addImageToImage } from 'features/nodes/util/graph/generation/addImageToImage';
import { addInpaint } from 'features/nodes/util/graph/generation/addInpaint';
import { addOutpaint } from 'features/nodes/util/graph/generation/addOutpaint';
import { addTextToImage } from 'features/nodes/util/graph/generation/addTextToImage';
import type { Graph } from 'features/nodes/util/graph/generation/Graph';
import type {
  ImageOutputNodes,
  ImageToLatentsNodes,
  LatentToImageNodes,
  MainModelLoaderNodes,
  MaskableDenoiseNodes,
} from 'features/nodes/util/graph/types';
import type { Invocation } from 'services/api/types';
import { assert } from 'tsafe';

type AddGenerationModeArg = {
  generationMode: GenerationMode;
  g: Graph;
  state: RootState;
  manager: CanvasManager | null;
  modelLoader: Invocation<MainModelLoaderNodes>;
  denoise: Invocation<MaskableDenoiseNodes>;
  l2i: Invocation<LatentToImageNodes>;
  i2lType: ImageToLatentsNodes;
  seed: Invocation<'integer'>;
};

/** Sizes the denoise node and, for the canvas modes that start from an image, feeds it the image and the mask. */
export const addGenerationMode = async (arg: AddGenerationModeArg): Promise<Invocation<ImageOutputNodes>> => {
  const { generationMode, g, state, manager, modelLoader, denoise, l2i, i2lType, seed } = arg;

  if (generationMode === 'txt2img') {
    return addTextToImage({ g, state, denoise, l2i });
  }

  assert(manager, `${generationMode} requires a canvas`);
  const i2l = g.addNode({ type: i2lType, id: getPrefixedId(i2lType) }) as Invocation<ImageToLatentsNodes>;
  const modeArg = { g, state, manager, denoise, l2i, i2l, vaeSource: modelLoader };

  if (generationMode === 'img2img') {
    return await addImageToImage(modeArg);
  }
  const addMaskedMode = generationMode === 'inpaint' ? addInpaint : addOutpaint;
  return await addMaskedMode({ ...modeArg, modelLoader, seed });
};
