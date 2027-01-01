import { Button, Checkbox, Flex, FormControl, Text } from '@invoke-ai/ui-library';
import { showWildcardsList } from 'features/dynamicPrompts/store/wildcardsModal';
import type { WildcardImportPlan } from 'features/dynamicPrompts/util/wildcardTransfer';
import { toast } from 'features/toast/toast';
import type { ChangeEvent } from 'react';
import { memo, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useImportWildcardsMutation } from 'services/api/endpoints/wildcards';

const MAX_NAMES = 10;

const summarizeNames = (names: readonly string[]) =>
  names.slice(0, MAX_NAMES).join(', ') + (names.length > MAX_NAMES ? `, … (+${names.length - MAX_NAMES})` : '');

export const WildcardImportSummary = memo(({ plan }: { plan: WildcardImportPlan }) => {
  const { t } = useTranslation();
  const [importWildcards, { isLoading }] = useImportWildcardsMutation();
  const [shouldReplace, setShouldReplace] = useState(false);
  const onChangeReplace = useCallback((e: ChangeEvent<HTMLInputElement>) => setShouldReplace(e.target.checked), []);
  const count = plan.added.length + (shouldReplace ? plan.existing.length : 0);

  const onImport = useCallback(async () => {
    const { failed } = await importWildcards([...plan.added, ...(shouldReplace ? plan.existing : [])]).unwrap();
    const saved = count - failed.length;
    toast({
      status: failed.length > 0 ? 'error' : 'success',
      title: t('wildcards.imported', { saved, total: count }),
      description: failed.length > 0 ? summarizeNames(failed) : undefined,
    });
    showWildcardsList();
  }, [count, importWildcards, plan, shouldReplace, t]);

  return (
    <Flex flexDir="column" gap={4}>
      <Text>{t('wildcards.importNew', { count: plan.added.length })}</Text>
      {plan.existing.length > 0 && (
        <Flex flexDir="column" gap={2}>
          <Text>{t('wildcards.importExisting', { count: plan.existing.length })}</Text>
          <Text color="base.300">{summarizeNames(plan.existing.map(({ name }) => name))}</Text>
          <FormControl w="max-content">
            <Checkbox isChecked={shouldReplace} onChange={onChangeReplace}>
              {t('wildcards.replaceExisting')}
            </Checkbox>
          </FormControl>
        </Flex>
      )}
      {plan.rejected.length > 0 && (
        <Flex flexDir="column" gap={2}>
          <Text>{t('wildcards.importRejected', { count: plan.rejected.length })}</Text>
          <Text color="base.300">{summarizeNames(plan.rejected)}</Text>
        </Flex>
      )}
      <Flex justifyContent="flex-end" gap={2}>
        <Button variant="ghost" onClick={showWildcardsList}>
          {t('common.cancel')}
        </Button>
        <Button colorScheme="invokeBlue" onClick={onImport} isDisabled={count === 0} isLoading={isLoading}>
          {t('wildcards.import')}
        </Button>
      </Flex>
    </Flex>
  );
});

WildcardImportSummary.displayName = 'WildcardImportSummary';
