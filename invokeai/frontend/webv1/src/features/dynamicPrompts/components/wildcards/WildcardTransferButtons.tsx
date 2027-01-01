import { Button } from '@invoke-ai/ui-library';
import { showWildcardImport } from 'features/dynamicPrompts/store/wildcardsModal';
import {
  isWildcardFile,
  planWildcardImport,
  readWildcardFiles,
  serializeWildcards,
  WILDCARD_FILE_EXTENSIONS,
} from 'features/dynamicPrompts/util/wildcardTransfer';
import type { ChangeEvent } from 'react';
import { memo, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PiDownloadSimpleBold, PiFolderOpenBold, PiUploadSimpleBold } from 'react-icons/pi';
import type { WildcardRecordDTO } from 'services/api/endpoints/wildcards';

const ACCEPT = WILDCARD_FILE_EXTENSIONS.join(',');
// React has no typed prop for picking a folder.
const FOLDER_INPUT_PROPS = { webkitdirectory: '' };

const downloadText = (text: string, fileName: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const WildcardTransferButtons = memo(({ wildcards }: { wildcards: WildcardRecordDTO[] }) => {
  const { t } = useTranslation();
  const filesInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [isReading, setIsReading] = useState(false);

  const onPickFiles = useCallback(() => filesInputRef.current?.click(), []);
  const onPickFolder = useCallback(() => folderInputRef.current?.click(), []);

  const onChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const input = e.target;
      // A folder brings everything in it, so skip what is not a wildcard file.
      const files = [...(input.files ?? [])].filter((file) => input.multiple || isWildcardFile(file));
      setIsReading(true);
      const { wildcards: parsed, unreadableFiles } = await readWildcardFiles(files);
      setIsReading(false);
      // Allow picking the same files again.
      input.value = '';
      showWildcardImport(planWildcardImport(parsed, wildcards, unreadableFiles));
    },
    [wildcards]
  );

  const onExport = useCallback(() => downloadText(serializeWildcards(wildcards), 'wildcards.json'), [wildcards]);

  return (
    <>
      <input ref={filesInputRef} type="file" hidden multiple accept={ACCEPT} onChange={onChange} />
      <input ref={folderInputRef} type="file" hidden onChange={onChange} {...FOLDER_INPUT_PROPS} />
      <Button size="sm" leftIcon={<PiUploadSimpleBold />} onClick={onPickFiles} isLoading={isReading}>
        {t('wildcards.importFiles')}
      </Button>
      <Button size="sm" leftIcon={<PiFolderOpenBold />} onClick={onPickFolder} isLoading={isReading}>
        {t('wildcards.importFolder')}
      </Button>
      <Button
        size="sm"
        leftIcon={<PiDownloadSimpleBold />}
        onClick={onExport}
        isDisabled={wildcards.length === 0 || isReading}
      >
        {t('wildcards.export')}
      </Button>
    </>
  );
});

WildcardTransferButtons.displayName = 'WildcardTransferButtons';
