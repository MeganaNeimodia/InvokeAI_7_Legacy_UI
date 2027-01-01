import {
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalHeader,
  ModalOverlay,
  Spinner,
  Text,
} from '@invoke-ai/ui-library';
import { useStore } from '@nanostores/react';
import { useAssertSingleton } from 'common/hooks/useAssertSingleton';
import { WildcardForm } from 'features/dynamicPrompts/components/wildcards/WildcardForm';
import { WildcardImportSummary } from 'features/dynamicPrompts/components/wildcards/WildcardImportSummary';
import { WildcardList } from 'features/dynamicPrompts/components/wildcards/WildcardList';
import { $wildcardsModalView, closeWildcardsModal } from 'features/dynamicPrompts/store/wildcardsModal';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { useListWildcardsQuery } from 'services/api/endpoints/wildcards';

const WildcardsModalContent = memo(() => {
  const { t } = useTranslation();
  const view = useStore($wildcardsModalView);
  const { data: wildcards, isError } = useListWildcardsQuery(undefined, { skip: !view });

  if (isError) {
    return <Text color="error.300">{t('wildcards.unableToLoad')}</Text>;
  }
  if (!wildcards || !view) {
    return <Spinner alignSelf="center" />;
  }
  if (view.type === 'edit') {
    return <WildcardForm wildcards={wildcards} editing={wildcards.find(({ id }) => id === view.id) ?? null} />;
  }
  if (view.type === 'import') {
    return <WildcardImportSummary plan={view.plan} />;
  }
  return <WildcardList wildcards={wildcards} />;
});
WildcardsModalContent.displayName = 'WildcardsModalContent';

export const WildcardsModal = memo(() => {
  useAssertSingleton('WildcardsModal');
  const { t } = useTranslation();
  const view = useStore($wildcardsModalView);

  const title =
    view?.type === 'edit'
      ? t(view.id === null ? 'wildcards.newWildcard' : 'wildcards.editWildcard')
      : t(view?.type === 'import' ? 'wildcards.importWildcards' : 'wildcards.wildcards');

  return (
    <Modal isOpen={view !== null} onClose={closeWildcardsModal} isCentered size="4xl" useInert={false}>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>{title}</ModalHeader>
        <ModalCloseButton />
        <ModalBody display="flex" flexDir="column" pb={4}>
          <WildcardsModalContent />
        </ModalBody>
      </ModalContent>
    </Modal>
  );
});

WildcardsModal.displayName = 'WildcardsModal';
