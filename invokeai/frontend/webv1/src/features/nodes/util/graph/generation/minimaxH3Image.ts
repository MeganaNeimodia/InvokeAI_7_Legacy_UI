import type { Dimensions } from 'features/controlLayers/store/types';

// `MIN_GENERATION_AREA`, `DIMENSION_GRID` and `MAX_DIMENSION` in invokeai/backend/minimax_h3_image/constants.py
const MIN_GENERATION_AREA = 2048 * 2048;
const GRID = 32;
const MAX_DIMENSION = 6272;

// `NUM_STEPS` in the same file
export const MINIMAX_H3_IMAGE_STEPS = 6;

/**
 * The size MiniMax H3-Image denoises an image at. The model renders poorly below 2048x2048 pixels, so a smaller image
 * grows at its aspect ratio, and is resized back once it is decoded.
 */
export const getMiniMaxH3ImageDenoiseSize = ({ width, height }: Dimensions): Dimensions => {
  const scale = Math.max(1, Math.sqrt(MIN_GENERATION_AREA / (width * height)));
  const toGrid = (side: number) => Math.min(MAX_DIMENSION, Math.max(GRID, Math.round((side * scale) / GRID) * GRID));
  return { width: toGrid(width), height: toGrid(height) };
};
