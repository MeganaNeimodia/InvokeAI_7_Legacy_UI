import type { AppDispatch } from 'app/store/store';
import {
  standaloneTextEncoderModelSelected,
  standaloneVaeModelSelected,
} from 'features/controlLayers/store/paramsSlice';
import type { ParamsState } from 'features/controlLayers/store/types';
import type { BaseModelType, ModelIdentifierField } from 'features/nodes/types/common';
import { zModelIdentifierField } from 'features/nodes/types/common';
import { getStandaloneComponentFilters } from 'features/parameters/util/standaloneComponents';
import type { AnyModelConfig } from 'services/api/types';

type SyncStandaloneComponentsArg = {
  base: BaseModelType;
  /** The format of the selected main model, or undefined when its config is not loaded yet. */
  format: string | undefined;
  /** True when the user picks another main model, false when the model list refreshes under the same one. */
  isModelChange: boolean;
  models: AnyModelConfig[];
  params: Pick<ParamsState, 'standaloneVaeModel' | 'standaloneTextEncoderModel'>;
  dispatch: AppDispatch;
};

const resolve = (
  selected: ModelIdentifierField | null,
  candidates: AnyModelConfig[],
  isBundled: boolean,
  isModelChange: boolean
): ModelIdentifierField | null => {
  // A Diffusers main brings its own components, so a pick made for another main must not override them
  const keepSelected = !(isBundled && isModelChange) && candidates.some((model) => model.key === selected?.key);
  if (keepSelected) {
    return selected;
  }
  const fallback = isBundled ? undefined : candidates[0];
  return fallback ? zModelIdentifierField.parse(fallback) : null;
};

/** Keeps the standalone VAE and text encoder picks valid for the selected main model. */
export const syncStandaloneComponents = (arg: SyncStandaloneComponentsArg): void => {
  const { base, format, isModelChange, models, params, dispatch } = arg;
  const { standaloneVaeModel, standaloneTextEncoderModel } = params;
  const filters = getStandaloneComponentFilters(base);

  if (filters && !format) {
    // The model list is still loading; the models-loaded listener syncs once the format is known
    return;
  }

  const isBundled = !filters || format === 'diffusers';
  const vae = resolve(standaloneVaeModel, filters ? models.filter(filters.isVae) : [], isBundled, isModelChange);
  const encoder = resolve(
    standaloneTextEncoderModel,
    filters ? models.filter(filters.isEncoder) : [],
    isBundled && !filters?.isEncoderAlwaysSeparate,
    isModelChange
  );

  if (vae?.key !== standaloneVaeModel?.key) {
    dispatch(standaloneVaeModelSelected(vae));
  }
  if (encoder?.key !== standaloneTextEncoderModel?.key) {
    dispatch(standaloneTextEncoderModelSelected(encoder));
  }
};
