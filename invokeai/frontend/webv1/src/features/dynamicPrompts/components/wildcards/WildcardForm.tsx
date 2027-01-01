import { Button, Flex, FormControl, FormHelperText, FormLabel, Input, Textarea } from '@invoke-ai/ui-library';
import { showWildcardsList } from 'features/dynamicPrompts/store/wildcardsModal';
import type { WildcardNameError, WildcardValuesError } from 'features/dynamicPrompts/util/wildcards';
import {
  getWildcardNameError,
  getWildcardValuesError,
  parseWildcardValues,
} from 'features/dynamicPrompts/util/wildcards';
import { toast } from 'features/toast/toast';
import type { ChangeEvent } from 'react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WildcardRecordDTO } from 'services/api/endpoints/wildcards';
import { useSaveWildcardMutation } from 'services/api/endpoints/wildcards';

const NAME_ERROR_TKEYS: Record<WildcardNameError, string> = {
  empty: 'wildcards.nameHelp',
  invalid: 'wildcards.nameInvalid',
  taken: 'wildcards.nameTaken',
  tooLong: 'wildcards.nameTooLong',
};

const VALUES_ERROR_TKEYS: Record<WildcardValuesError, string> = {
  noValues: 'wildcards.valuesHelp',
  tooManyValues: 'wildcards.tooManyValues',
  valueTooLong: 'wildcards.valueTooLong',
};

type Props = {
  /** The wildcard to edit, or `null` when creating a new one. */
  editing: WildcardRecordDTO | null;
  wildcards: WildcardRecordDTO[];
};

export const WildcardForm = memo(({ editing, wildcards }: Props) => {
  const { t } = useTranslation();
  const [saveWildcard, { isLoading }] = useSaveWildcardMutation();
  const [name, setName] = useState(editing?.name ?? '');
  const [text, setText] = useState(editing?.values.join('\n') ?? '');

  const values = useMemo(() => parseWildcardValues(text), [text]);
  const otherNames = useMemo(
    () => new Set(wildcards.filter(({ id }) => id !== editing?.id).map((wildcard) => wildcard.name)),
    [editing?.id, wildcards]
  );
  const nameError = getWildcardNameError(name, otherNames);
  const valuesError = getWildcardValuesError(values);

  const onChangeName = useCallback((e: ChangeEvent<HTMLInputElement>) => setName(e.target.value), []);
  const onChangeText = useCallback((e: ChangeEvent<HTMLTextAreaElement>) => setText(e.target.value), []);

  const onSave = useCallback(async () => {
    try {
      await saveWildcard({ id: editing?.id, name: name.trim(), values }).unwrap();
      showWildcardsList();
    } catch {
      toast({ status: 'error', title: t('wildcards.unableToSave') });
    }
  }, [editing?.id, name, saveWildcard, t, values]);

  return (
    <Flex flexDir="column" gap={4}>
      <FormControl orientation="vertical" isInvalid={nameError !== null && nameError !== 'empty'}>
        <FormLabel>{t('wildcards.name')}</FormLabel>
        <Input size="md" value={name} onChange={onChangeName} placeholder="animals/dogs" />
        <FormHelperText>{t(nameError ? NAME_ERROR_TKEYS[nameError] : 'wildcards.nameHelp')}</FormHelperText>
      </FormControl>
      <FormControl orientation="vertical" isInvalid={valuesError !== null && valuesError !== 'noValues'}>
        <FormLabel>{`${t('wildcards.values')} (${values.length})`}</FormLabel>
        <Textarea rows={16} value={text} onChange={onChangeText} />
        <FormHelperText>{t(valuesError ? VALUES_ERROR_TKEYS[valuesError] : 'wildcards.valuesHelp')}</FormHelperText>
      </FormControl>
      <Flex justifyContent="flex-end" gap={2}>
        <Button variant="ghost" onClick={showWildcardsList}>
          {t('common.cancel')}
        </Button>
        <Button
          colorScheme="invokeBlue"
          onClick={onSave}
          isDisabled={nameError !== null || valuesError !== null}
          isLoading={isLoading}
        >
          {t('common.save')}
        </Button>
      </Flex>
    </Flex>
  );
});

WildcardForm.displayName = 'WildcardForm';
