import type { ComboboxOnChange, ComboboxOption } from '@invoke-ai/ui-library';
import { Combobox, FormControl, FormLabel } from '@invoke-ai/ui-library';
import { useAppDispatch, useAppSelector } from 'app/store/storeHooks';
import {
  combinatorialChanged,
  selectDynamicPromptsCombinatorial,
} from 'features/dynamicPrompts/store/dynamicPromptsSlice';
import { memo, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

const ParamDynamicPromptsMode = () => {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const combinatorial = useAppSelector(selectDynamicPromptsCombinatorial);

  const options = useMemo<ComboboxOption[]>(
    () => [
      {
        value: 'combinatorial',
        label: t('dynamicPrompts.mode.combinatorialLabel'),
        description: t('dynamicPrompts.mode.combinatorialDesc'),
      },
      {
        value: 'random',
        label: t('dynamicPrompts.mode.randomLabel'),
        description: t('dynamicPrompts.mode.randomDesc'),
      },
    ],
    [t]
  );

  const onChange = useCallback<ComboboxOnChange>(
    (v) => {
      if (v) {
        dispatch(combinatorialChanged(v.value === 'combinatorial'));
      }
    },
    [dispatch]
  );

  return (
    <FormControl>
      <FormLabel>{t('dynamicPrompts.mode.label')}</FormLabel>
      <Combobox value={options[combinatorial ? 0 : 1]} options={options} onChange={onChange} />
    </FormControl>
  );
};

export default memo(ParamDynamicPromptsMode);
