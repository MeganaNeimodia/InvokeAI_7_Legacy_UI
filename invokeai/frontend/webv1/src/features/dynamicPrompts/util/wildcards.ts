const WILDCARD_NAME_SEGMENT = '[A-Za-z0-9](?:[A-Za-z0-9_-]*[A-Za-z0-9])?';
// Keep these in step with `wildcard_records_common.py`, which rejects what does not fit.
const WILDCARD_NAME_RE = new RegExp(`^${WILDCARD_NAME_SEGMENT}(?:/${WILDCARD_NAME_SEGMENT})*$`);
const MAX_WILDCARD_NAME_LENGTH = 128;
const MAX_WILDCARD_VALUES = 10_000;
const MAX_WILDCARD_VALUE_LENGTH = 2_000;

const WILDCARD_GLOB_CHARACTER_RE = /[*?[]/;
const WILDCARD_GLOB_PATH_RE = /^[A-Za-z0-9_/*?[\]!-]+$/;

const getWildcardLookupPath = (content: string): string | null => {
  // `~` and `@` pick a sampler, and a trailing `(...)` passes parameters. Neither is part of the name.
  const path = content.replace(/^[~@]/, '').replace(/\([^()]*\)$/, '');
  if (path.length > MAX_WILDCARD_NAME_LENGTH) {
    return null;
  }
  if (WILDCARD_GLOB_CHARACTER_RE.test(path)) {
    return WILDCARD_GLOB_PATH_RE.test(path) ? path : null;
  }
  return WILDCARD_NAME_RE.test(path) ? path : null;
};

/** The unique wildcard names (or globs, such as `animals/*`) that a prompt references as `__name__`. */
export const getWildcardReferences = (prompt: string): string[] => {
  const references = new Set<string>();
  let index = prompt.indexOf('__');

  while (index >= 0) {
    const closing = prompt.indexOf('__', index + 2);
    if (closing < 0) {
      break;
    }
    const path = getWildcardLookupPath(prompt.slice(index + 2, closing));
    if (path) {
      references.add(path);
    }
    // When this is not a reference, its closing underscores may still open the next one.
    index = path ? prompt.indexOf('__', closing + 2) : closing;
  }

  return [...references];
};

export type WildcardNameError = 'empty' | 'invalid' | 'taken' | 'tooLong';

export const getWildcardNameError = (
  name: string,
  existingNames: ReadonlySet<string> = new Set()
): WildcardNameError | null => {
  const normalized = name.trim();
  if (!normalized) {
    return 'empty';
  }
  if (normalized.length > MAX_WILDCARD_NAME_LENGTH) {
    return 'tooLong';
  }
  if (!WILDCARD_NAME_RE.test(normalized)) {
    return 'invalid';
  }
  return existingNames.has(normalized) ? 'taken' : null;
};

export type WildcardValuesError = 'noValues' | 'tooManyValues' | 'valueTooLong';

export const getWildcardValuesError = (values: readonly string[]): WildcardValuesError | null => {
  if (values.length === 0) {
    return 'noValues';
  }
  if (values.length > MAX_WILDCARD_VALUES) {
    return 'tooManyValues';
  }
  return values.some((value) => value.length > MAX_WILDCARD_VALUE_LENGTH) ? 'valueTooLong' : null;
};

/** One value per line. `#` starts a comment, as in the wildcard files people share. */
export const parseWildcardValues = (text: string): string[] => normalizeWildcardValues(text.split(/\r?\n/));

export const normalizeWildcardValues = (values: readonly string[]): string[] =>
  values.map((value) => value.split('#')[0]?.trim() ?? '').filter((value) => value.length > 0);
