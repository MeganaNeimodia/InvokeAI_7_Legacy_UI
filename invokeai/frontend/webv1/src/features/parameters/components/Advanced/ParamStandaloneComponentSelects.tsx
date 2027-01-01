import { Combobox, FormControl, FormLabel } from '@invoke-ai/ui-library';
import { useAppDispatch, useAppSelector } from 'app/store/storeHooks';
import { useModelCombobox } from 'common/hooks/useModelCombobox';
import {
  selectBase,
  selectStandaloneTextEncoderModel,
  selectStandaloneVaeModel,
  standaloneTextEncoderModelSelected,
  standaloneVaeModelSelected,
} from 'features/controlLayers/store/paramsSlice';
import { zModelIdentifierField } from 'features/nodes/types/common';
import { getStandaloneComponentFilters } from 'features/parameters/util/standaloneComponents';
import { memo, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useStandaloneTextEncoderModels, useVAEModels } from 'services/api/hooks/modelsByType';
import type { Qwen3VLEncoderModelConfig, Qwen35EncoderModelConfig, VAEModelConfig } from 'services/api/types';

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

const ParamStandaloneTextEncoderModelSelect = memo(() => {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const filters = getStandaloneComponentFilters(useAppSelector(selectBase));
  const selectedModel = useAppSelector(selectStandaloneTextEncoderModel);
  const [allConfigs, { isLoading }] = useStandaloneTextEncoderModels();
  const modelConfigs = useMemo(() => (filters ? allConfigs.filter(filters.isEncoder) : []), [allConfigs, filters]);

  const _onChange = useCallback(
    (model: Qwen3VLEncoderModelConfig | Qwen35EncoderModelConfig | null) => {
      dispatch(standaloneTextEncoderModelSelected(model ? zModelIdentifierField.parse(model) : null));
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
      <FormLabel m={0}>{filters?.encoderName}</FormLabel>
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
ParamStandaloneTextEncoderModelSelect.displayName = 'ParamStandaloneTextEncoderModelSelect';

/** VAE and text encoder picks for FLUX.3, MOSS-Image and Qwen-Image-2.1. Optional with a Diffusers main, required otherwise. */
const ParamStandaloneComponentSelects = () => (
  <>
    <ParamStandaloneVaeModelSelect />
    <ParamStandaloneTextEncoderModelSelect />
  </>
);

export default memo(ParamStandaloneComponentSelects);
