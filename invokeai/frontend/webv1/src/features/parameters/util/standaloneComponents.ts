import type { BaseModelType } from 'features/nodes/types/common';
import type {
  AnyModelConfig,
  Qwen3VLEncoderModelConfig,
  Qwen35EncoderModelConfig,
  VAEModelConfig,
} from 'services/api/types';
import {
  isMiniMaxH3ImageComponentSourceModelConfig,
  isMiniMaxH3TextEncoderModelConfig,
  isQwen3VL4bEncoderModelConfig,
  isQwen3VL8bEncoderModelConfig,
  isQwen35_9bEncoderModelConfig,
  isStandaloneFlux2VAEModelConfig,
  isStandaloneQwenImage21VAEModelConfig,
} from 'services/api/types';

type StandaloneComponentFilters = {
  isVae: (config: AnyModelConfig) => config is VAEModelConfig;
  isEncoder: (config: AnyModelConfig) => config is Qwen3VLEncoderModelConfig | Qwen35EncoderModelConfig;
  /** Whether a Diffusers main comes without the encoder, so that one has to be picked for it too. */
  isEncoderAlwaysSeparate?: boolean;
  /** The model type of the encoder, and also its key in the image metadata. */
  encoderType: 'qwen3_vl_encoder' | 'qwen3_5_encoder';
  /** Product name, shown as it is in every language. */
  encoderName: string;
};

/**
 * Bases whose single-file and GGUF mains need a standalone VAE and text encoder, with what their model loaders accept.
 * They share the `standaloneVaeModel` and `standaloneTextEncoderModel` params: only one base is selected at a time, and
 * the slots are re-filled whenever it changes.
 */
const STANDALONE_COMPONENT_FILTERS: Partial<Record<BaseModelType, StandaloneComponentFilters>> = {
  // FLUX.3 and MOSS-Image decode with the FLUX.2 VAE
  flux3: {
    isVae: isStandaloneFlux2VAEModelConfig,
    isEncoder: isQwen3VL4bEncoderModelConfig,
    encoderType: 'qwen3_vl_encoder',
    encoderName: 'Qwen3-VL 4B Encoder',
  },
  'minimax-h3-image': {
    // The VAE, tokenizer and processor come from a Diffusers folder, which may hold nothing else
    isVae: isMiniMaxH3ImageComponentSourceModelConfig,
    isEncoder: isMiniMaxH3TextEncoderModelConfig,
    isEncoderAlwaysSeparate: true,
    encoderType: 'qwen3_vl_encoder',
    encoderName: 'Qwen3-VL 32B Encoder',
  },
  'moss-image': {
    isVae: isStandaloneFlux2VAEModelConfig,
    isEncoder: isQwen35_9bEncoderModelConfig,
    encoderType: 'qwen3_5_encoder',
    encoderName: 'Qwen3.5 9B Encoder',
  },
  'qwen-image-2-1': {
    isVae: isStandaloneQwenImage21VAEModelConfig,
    isEncoder: isQwen3VL8bEncoderModelConfig,
    encoderType: 'qwen3_vl_encoder',
    encoderName: 'Qwen3-VL 8B Encoder',
  },
};

export const getStandaloneComponentFilters = (
  base: BaseModelType | null | undefined
): StandaloneComponentFilters | null => (base ? (STANDALONE_COMPONENT_FILTERS[base] ?? null) : null);
