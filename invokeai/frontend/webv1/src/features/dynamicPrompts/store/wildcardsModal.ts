import type { WildcardImportPlan } from 'features/dynamicPrompts/util/wildcardTransfer';
import { atom } from 'nanostores';

type WildcardsModalView =
  | { type: 'list' }
  /** `id` is null when creating a wildcard. */
  | { type: 'edit'; id: string | null }
  | { type: 'import'; plan: WildcardImportPlan };

export const $wildcardsModalView = atom<WildcardsModalView | null>(null);

export const showWildcardsList = () => $wildcardsModalView.set({ type: 'list' });
export const showWildcardEditor = (id: string | null) => $wildcardsModalView.set({ type: 'edit', id });
export const showWildcardImport = (plan: WildcardImportPlan) => $wildcardsModalView.set({ type: 'import', plan });
export const closeWildcardsModal = () => $wildcardsModalView.set(null);
