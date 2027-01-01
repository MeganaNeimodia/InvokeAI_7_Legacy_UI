import { Button, Flex, IconButton, Input, Spacer, Text } from '@invoke-ai/ui-library';
import { useDeleteWildcard } from 'features/dynamicPrompts/components/wildcards/DeleteWildcardDialog';
import { WildcardTransferButtons } from 'features/dynamicPrompts/components/wildcards/WildcardTransferButtons';
import { showWildcardEditor } from 'features/dynamicPrompts/store/wildcardsModal';
import type { ChangeEvent } from 'react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PiPencilSimpleBold, PiPlusBold, PiTrashBold } from 'react-icons/pi';
import type { WildcardRecordDTO } from 'services/api/endpoints/wildcards';

// Collections can hold thousands of wildcards. Searching narrows the list below this.
const MAX_LISTED = 200;
const MAX_PREVIEW_VALUES = 20;

const WildcardListItem = memo(({ wildcard }: { wildcard: WildcardRecordDTO }) => {
  const { t } = useTranslation();
  const deleteWildcard = useDeleteWildcard();
  const onEdit = useCallback(() => showWildcardEditor(wildcard.id), [wildcard.id]);
  const onDelete = useCallback(() => deleteWildcard(wildcard), [deleteWildcard, wildcard]);

  return (
    <Flex gap={2} p={3} borderRadius="base" bg="base.800" alignItems="center">
      <Flex flexDir="column" gap={1} minW={0} flexGrow={1}>
        <Text fontWeight="semibold" fontFamily="mono" noOfLines={1}>{`__${wildcard.name}__`}</Text>
        <Text fontSize="sm" color="base.300" noOfLines={1}>
          {`${wildcard.values.length}: ${wildcard.values.slice(0, MAX_PREVIEW_VALUES).join(', ')}`}
        </Text>
      </Flex>
      <IconButton
        aria-label={t('common.edit')}
        tooltip={t('common.edit')}
        icon={<PiPencilSimpleBold />}
        size="sm"
        variant="ghost"
        onClick={onEdit}
      />
      <IconButton
        aria-label={t('common.delete')}
        tooltip={t('common.delete')}
        icon={<PiTrashBold />}
        size="sm"
        variant="ghost"
        colorScheme="error"
        onClick={onDelete}
      />
    </Flex>
  );
});
WildcardListItem.displayName = 'WildcardListItem';

export const WildcardList = memo(({ wildcards }: { wildcards: WildcardRecordDTO[] }) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const onChangeSearch = useCallback((e: ChangeEvent<HTMLInputElement>) => setSearch(e.target.value), []);
  const onNew = useCallback(() => showWildcardEditor(null), []);

  const matches = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? wildcards.filter(({ name }) => name.toLowerCase().includes(term)) : wildcards;
  }, [search, wildcards]);

  return (
    <Flex flexDir="column" gap={3}>
      <Text color="base.300">{t('wildcards.description')}</Text>
      <Flex gap={2} flexWrap="wrap">
        <WildcardTransferButtons wildcards={wildcards} />
        <Spacer />
        <Button size="sm" leftIcon={<PiPlusBold />} colorScheme="invokeBlue" onClick={onNew}>
          {t('wildcards.newWildcard')}
        </Button>
      </Flex>
      {wildcards.length > 0 && <Input value={search} onChange={onChangeSearch} placeholder={t('wildcards.search')} />}
      {matches.length === 0 && (
        <Text color="base.300" alignSelf="center" py={6}>
          {t(wildcards.length === 0 ? 'wildcards.noWildcards' : 'wildcards.noMatches')}
        </Text>
      )}
      <Flex flexDir="column" gap={2} maxH="50vh" overflowY="auto">
        {matches.slice(0, MAX_LISTED).map((wildcard) => (
          <WildcardListItem key={wildcard.id} wildcard={wildcard} />
        ))}
      </Flex>
      {matches.length > MAX_LISTED && (
        <Text color="base.300">{t('wildcards.listTruncated', { shown: MAX_LISTED, total: matches.length })}</Text>
      )}
    </Flex>
  );
});

WildcardList.displayName = 'WildcardList';
