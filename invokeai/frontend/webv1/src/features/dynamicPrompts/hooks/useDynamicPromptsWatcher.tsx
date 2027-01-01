import { skipToken } from '@reduxjs/toolkit/query';
import { useAppSelector, useAppStore } from 'app/store/storeHooks';
import { selectIterations } from 'features/controlLayers/store/paramsSlice';
import {
  isErrorChanged,
  isLoadingChanged,
  parsingErrorChanged,
  promptsChanged,
  selectDynamicPromptsCombinatorial,
  selectDynamicPromptsMaxPrompts,
  selectDynamicPromptsSampleSeed,
} from 'features/dynamicPrompts/store/dynamicPromptsSlice';
import { getShouldProcessPrompt } from 'features/dynamicPrompts/util/getShouldProcessPrompt';
import { getWildcardReferences } from 'features/dynamicPrompts/util/wildcards';
import { selectPresetModifiedPrompts } from 'features/nodes/util/graph/graphBuilderUtils';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { utilitiesApi } from 'services/api/endpoints/utilities';
import { useListWildcardsQuery } from 'services/api/endpoints/wildcards';

const DYNAMIC_PROMPTS_DEBOUNCE_MS = 1000;

/**
 * This hook watches for changes to state that should trigger dynamic prompts to be updated.
 */
export const useDynamicPromptsWatcher = () => {
  const { t } = useTranslation();
  const { getState, dispatch } = useAppStore();
  // The prompt to process is derived from the preset-modified prompts
  const prompt = useAppSelector(selectPresetModifiedPrompts).positive;
  const combinatorial = useAppSelector(selectDynamicPromptsCombinatorial);
  const maxPrompts = useAppSelector(selectDynamicPromptsMaxPrompts);
  const iterations = useAppSelector(selectIterations);
  const sampleSeed = useAppSelector(selectDynamicPromptsSampleSeed);
  // Random mode draws one prompt for each iteration.
  const promptCount = combinatorial ? maxPrompts : iterations;
  // Editing a wildcard changes what the prompt expands to, so the expansion has to run again.
  const hasWildcards = getWildcardReferences(prompt).length > 0;
  const { data: wildcards } = useListWildcardsQuery(hasWildcards ? undefined : skipToken);
  const lastInputRef = useRef('');

  useEffect(() => {
    const input = `${promptCount}:${prompt}`;
    const isTyping = lastInputRef.current !== input;
    lastInputRef.current = input;

    // If the prompt has no dynamic prompts syntax, there is nothing to expand
    if (!getShouldProcessPrompt(prompt)) {
      dispatch(promptsChanged([prompt]));
      dispatch(parsingErrorChanged(undefined));
      dispatch(isErrorChanged(false));
      return;
    }

    const arg = combinatorial
      ? { prompt, max_prompts: promptCount }
      : { prompt, max_prompts: promptCount, combinatorial: false, seed: sampleSeed };

    const onExpanded = (prompts: string[], error: string | null | undefined) => {
      // The random generator leaves an unknown wildcard in the prompt as text instead of reporting it.
      const missing = error ? [] : [...new Set(prompts.flatMap(getWildcardReferences))];
      dispatch(promptsChanged(prompts));
      dispatch(
        parsingErrorChanged(
          missing.length > 0 ? t('dynamicPrompts.wildcardsNotFound', { names: missing.join(', ') }) : error
        )
      );
      dispatch(isErrorChanged(false));
    };

    // Imperatively check the query cache to see if we have already expanded this prompt
    const cached = utilitiesApi.endpoints.dynamicPrompts.select(arg)(getState()).data;
    if (cached) {
      onExpanded(cached.prompts, cached.error);
      return;
    }

    let isStale = false;
    dispatch(isLoadingChanged(true));

    const timeout = setTimeout(
      async () => {
        try {
          const req = dispatch(utilitiesApi.endpoints.dynamicPrompts.initiate(arg, { subscribe: false }));
          const res = await req.unwrap();
          if (!isStale) {
            onExpanded(res.prompts, res.error);
          }
        } catch {
          if (!isStale) {
            dispatch(isErrorChanged(true));
            dispatch(isLoadingChanged(false));
          }
        }
      },
      isTyping ? DYNAMIC_PROMPTS_DEBOUNCE_MS : 0
    );

    return () => {
      isStale = true;
      clearTimeout(timeout);
    };
  }, [combinatorial, dispatch, getState, prompt, promptCount, sampleSeed, t, wildcards]);
};
