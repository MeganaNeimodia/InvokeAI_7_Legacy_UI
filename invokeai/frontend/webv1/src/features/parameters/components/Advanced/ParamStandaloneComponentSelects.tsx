import { Combobox, FormControl, FormLabel } from '@invoke-ai/ui-library';
import { useAppDispatch, useAppSelector } from 'app/store/storeHooks';
import { useModelCombobox } from 'common/hooks/useModelCombobox';
import {
  selectBase,
  selectStandaloneQwen3VLEncoderModel,
  selectStandaloneVaeModel,
  standaloneQwen3VLEncoderModelSelected,
  standaloneVaeModelSelected,
} from 'features/controlLayers/store/paramsSlice';
import { zModelIdentifierField } from 'features/nodes/types/common';
import { getStandaloneComponentFilters } from 'features/parameters/util/standaloneComponents';
import { memo, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useQwen3VLEncoderModels, useVAEModels } from 'services/api/hooks/modelsByType';
import type { Qwen3VLEncoderModelConfig, VAEModelConfig } from 'services/api/types';

const ParamStandaloneVaeModelSelect = memo(() => {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const filters = getStandaloneComponentFilters(useAppSelector(selectBase));
  const selectedModel = useAppSelector(selectStandaloneVaeModel);
  const [allConfigs, { isLoading }] = useVAEModels();
  const modelConfigs = useMemo(() => (filters ? allConfigs.filter(filters.isVae) : []), [allConfigs, filters]);

  const _onChange = useCallback(
    (model: VAEModelConfig | null) => {
      dispatch(standaloneVaeModelSelected(model ? zModelIdentifierField.parse(model) : null));
    },
    [dispatch]
  );

  const { options, value, onChange, noOptionsMessage } = useModelCombobox({
    modelConfigs,
    onChange: _onChange,
    selectedModel,
    isLoading,
  });

  return (
    <FormControl minW={0} flexGrow={1} gap={2}>
      <FormLabel m={0}>{t('modelManager.standaloneVae')}</FormLabel>
      <Combobox
        value={value}
        options={options}
        onChange={onChange}
        noOptionsMessage={noOptionsMessage}
        isClearable
        placeholder={t('modelManager.standaloneComponentPlaceholder')}
      />
    </FormControl>
  );
});
ParamStandaloneVaeModelSelect.displayName = 'ParamStandaloneVaeModelSelect';

const ParamStandaloneQwen3VLEncoderModelSelect = memo(() => {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const filters = getStandaloneComponentFilters(useAppSelector(selectBase));
  const selectedModel = useAppSelector(selectStandaloneQwen3VLEncoderModel);
  const [allConfigs, { isLoading }] = useQwen3VLEncoderModels();
  const modelConfigs = useMemo(() => (filters ? allConfigs.filter(filters.isEncoder) : []), [allConfigs, filters]);

  const _onChange = useCallback(
    (model: Qwen3VLEncoderModelConfig | null) => {
      dispatch(standaloneQwen3VLEncoderModelSelected(model ? zModelIdentifierField.parse(model) : null));
    },
    [dispatch]
  );

  const { options, value, onChange, noOptionsMessage } = useModelCombobox({
    modelConfigs,
    onChange: _onChange,
    selectedModel,
    isLoading,
  });

  return (
    <FormControl minW={0} flexGrow={1} gap={2}>
      <FormLabel m={0}>{t('modelManager.standaloneQwen3VLEncoder')}</FormLabel>
      <Combobox
        value={value}
        options={options}
        onChange={onChange}
        noOptionsMessage={noOptionsMessage}
        isClearable
        placeholder={t('modelManager.standaloneComponentPlaceholder')}
      />
    </FormControl>
  );
});
ParamStandaloneQwen3VLEncoderModelSelect.displayName = 'ParamStandaloneQwen3VLEncoderModelSelect';

/** VAE and Qwen3-VL encoder picks for FLUX.3 and Qwen-Image-2.1. Optional with a Diffusers main, required otherwise. */
const ParamStandaloneComponentSelects = () => (
  <>
    <ParamStandaloneVaeModelSelect />
    <ParamStandaloneQwen3VLEncoderModelSelect />
  </>
);

export default memo(ParamStandaloneComponentSelects);
