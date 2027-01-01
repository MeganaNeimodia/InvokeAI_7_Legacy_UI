import { objectEquals } from '@observ33r/object-equals';
import type { RootState } from 'app/store/store';
import { getPrefixedId } from 'features/controlLayers/konva/util';
import type { Dimensions } from 'features/controlLayers/store/types';
import type { Graph } from 'features/nodes/util/graph/generation/Graph';
import { getOriginalAndScaledSizesForTextToImage } from 'features/nodes/util/graph/graphBuilderUtils';
import type { DenoiseLatentsNodes, LatentToImageNodes } from 'features/nodes/util/graph/types';
import type { Invocation } from 'services/api/types';
import { assert } from 'tsafe';

type AddTextToImageArg = {
  g: Graph;
  state: RootState;
  noise?: Invocation<'noise'>;
  denoise: Invocation<DenoiseLatentsNodes>;
  l2i: Invocation<LatentToImageNodes>;
  /** Maps the requested size to the one to denoise at, for models that can't denoise at every size. */
  getDenoiseSize?: (size: Dimensions) => Dimensions;
};

export const addTextToImage = ({
  g,
  state,
  noise,
  denoise,
  l2i,
  getDenoiseSize,
}: AddTextToImageArg): Invocation<
  | 'img_resize'
  | 'l2i'
  | 'flux_vae_decode'
  | 'flux2_vae_decode'
  | 'sd3_l2i'
  | 'cogview4_l2i'
  | 'qwen_image_l2i'
  | 'qwen_image_2_1_l2i'
  | 'z_image_l2i'
  | 'ernie_image_vae_decode'
  | 'anima_l2i'
  | 'wan_l2i'
  | 'minimax_h3_latents_to_image'
  | 'minimax_h3_image_l2i'
> => {
  if (denoise.type !== 'minimax_h3_denoise') {
    // MiniMax H3's denoise node has no denoising_start/end fields (txt2img/t2v only).
    denoise.denoising_start = 0;
    denoise.denoising_end = 1;
  }

  const sizes = getOriginalAndScaledSizesForTextToImage(state);
  const { originalSize } = sizes;
  const scaledSize = getDenoiseSize ? getDenoiseSize(sizes.scaledSize) : sizes.scaledSize;

  if (
    denoise.type === 'minimax_h3_denoise' ||
    denoise.type === 'minimax_h3_image_denoise' ||
    denoise.type === 'cogview4_denoise' ||
    denoise.type === 'qwen_image_denoise' ||
    denoise.type === 'flux_denoise' ||
    denoise.type === 'flux2_denoise' ||
    denoise.type === 'sd3_denoise' ||
    denoise.type === 'z_image_denoise' ||
    denoise.type === 'ernie_image_denoise' ||
    denoise.type === 'krea2_denoise' ||
    denoise.type === 'flux3_denoise' ||
    denoise.type === 'moss_image_denoise' ||
    denoise.type === 'qwen_image_2_1_denoise' ||
    denoise.type === 'anima_denoise' ||
    denoise.type === 'wan_denoise'
  ) {
    denoise.width = scaledSize.width;
    denoise.height = scaledSize.height;
  } else {
    assert(denoise.type === 'denoise_latents');
    assert(noise, 'SD1.5/SD2/SDXL graphs require a noise node to be passed in');
    noise.width = scaledSize.width;
    noise.height = scaledSize.height;
  }

  g.upsertMetadata({
    width: originalSize.width,
    height: originalSize.height,
  });

  if (!objectEquals(scaledSize, originalSize)) {
    // We need to resize the output image back to the original size
    const resizeImageToOriginalSize = g.addNode({
      id: getPrefixedId('resize_image_to_original_size'),
      type: 'img_resize',
      ...originalSize,
    });
    g.addEdge(l2i, 'image', resizeImageToOriginalSize, 'image');

    return resizeImageToOriginalSize;
  } else {
    return l2i;
  }
};
