import type { PropsWithChildren } from 'react';

export type PromptTriggerSelectProps = {
  onSelect: (v: string) => void;
  onClose: () => void;
  /** Whether to offer wildcards. Only the positive prompt is expanded, so they are plain text elsewhere. */
  withWildcards?: boolean;
};

export type PromptPopoverProps = PropsWithChildren &
  PromptTriggerSelectProps & {
    isOpen: boolean;
    width?: number | string;
  };
