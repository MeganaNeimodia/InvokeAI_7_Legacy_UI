import type { BaseModelType } from 'features/nodes/types/common';
import type { AnyModelConfig, Qwen3VLEncoderModelConfig, VAEModelConfig } from 'services/api/types';
import {
  isQwen3VL4bEncoderModelConfig,
  isQwen3VL8bEncoderModelConfig,
  isStandaloneFlux2VAEModelConfig,
  isStandaloneQwenImage21VAEModelConfig,
} from 'services/api/types';

type StandaloneComponentFilters = {
  isVae: (config: AnyModelConfig) => config is VAEModelConfig;
  isEncoder: (config: AnyModelConfig) => config is Qwen3VLEncoderModelConfig;
};

/**
 * Bases whose single-file and GGUF mains need a standalone VAE and Qwen3-VL encoder, with what their model loaders
 * accept. They share the `standaloneVaeModel` and `standaloneQwen3VLEncoderModel` params: only one base is selected at
 * a time, and the slots are re-filled whenever it changes.
 */
const STANDALONE_COMPONENT_FILTERS: Partial<Record<BaseModelType, StandaloneComponentFilters>> = {
  // FLUX.3 decodes with the FLUX.2 VAE
  flux3: { isVae: isStandaloneFlux2VAEModelConfig, isEncoder: isQwen3VL4bEncoderModelConfig },
  'qwen-image-2-1': { isVae: isStandaloneQwenImage21VAEModelConfig, isEncoder: isQwen3VL8bEncoderModelConfig },
};

export const getStandaloneComponentFilters = (
  base: BaseModelType | null | undefined
): StandaloneComponentFilters | null => (base ? (STANDALONE_COMPONENT_FILTERS[base] ?? null) : null);
