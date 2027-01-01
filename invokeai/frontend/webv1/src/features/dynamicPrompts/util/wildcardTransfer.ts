import {
  getWildcardNameError,
  getWildcardValuesError,
  normalizeWildcardValues,
  parseWildcardValues,
} from 'features/dynamicPrompts/util/wildcards';

type ParsedWildcard = { name: string; values: string[] };

const MAX_IMPORT_FILE_BYTES = 32 * 1024 * 1024;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Turns `{ animals: { dogs: [...] } }` into `animals/dogs`, the layout Dynamic Prompts collections use. */
const wildcardsFromNestedRecord = (value: unknown, prefix = ''): ParsedWildcard[] => {
  if (!isPlainObject(value)) {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const name = `${prefix}${key}`.trim();
    if (Array.isArray(child)) {
      const values = child.filter((entry) => ['boolean', 'number', 'string'].includes(typeof entry)).map(String);
      return [{ name, values: normalizeWildcardValues(values) }];
    }
    return wildcardsFromNestedRecord(child, `${name}/`);
  });
};

/** The name for a text file: its path without the picked folder and the extension. */
const getNameFromPath = (path: string) => path.replace(/\.[^./]*$/, '');

const getImportPath = (file: File): string => {
  const [, ...pathInFolder] = file.webkitRelativePath.split('/');
  return pathInFolder.join('/') || file.name;
};

const getExtension = (file: File) => file.name.toLowerCase().match(/\.[^.]+$/)?.[0] ?? '';

export const WILDCARD_FILE_EXTENSIONS = ['.txt', '.json', '.yaml', '.yml'];

export const isWildcardFile = (file: File) => WILDCARD_FILE_EXTENSIONS.includes(getExtension(file));

const readWildcardFile = async (file: File): Promise<ParsedWildcard[]> => {
  if (!isWildcardFile(file) || file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error(`Unsupported wildcard file ${file.name}`);
  }
  const text = await file.text();
  const extension = getExtension(file);
  if (extension === '.txt') {
    return [{ name: getNameFromPath(getImportPath(file)), values: parseWildcardValues(text) }];
  }
  return wildcardsFromNestedRecord(extension === '.json' ? JSON.parse(text) : (await import('yaml')).parse(text));
};

export const readWildcardFiles = async (files: readonly File[]) => {
  const wildcards: ParsedWildcard[] = [];
  const unreadableFiles: string[] = [];
  for (const file of files) {
    try {
      wildcards.push(...(await readWildcardFile(file)));
    } catch {
      unreadableFiles.push(file.name);
    }
  }
  return { wildcards, unreadableFiles };
};

export type WildcardImportPlan = {
  added: ParsedWildcard[];
  /** Wildcards whose name is in use. They carry the id of the wildcard they would replace. */
  existing: (ParsedWildcard & { id: string })[];
  /** What cannot be imported: unreadable files, and names that are invalid, empty, oversized or repeated. */
  rejected: string[];
};

export const planWildcardImport = (
  parsed: readonly ParsedWildcard[],
  current: readonly { id: string; name: string }[],
  unreadableFiles: readonly string[] = []
): WildcardImportPlan => {
  const idsByName = new Map(current.map(({ id, name }) => [name, id]));
  const seen = new Set<string>();
  const plan: WildcardImportPlan = { added: [], existing: [], rejected: [...unreadableFiles] };

  for (const { name, values } of parsed) {
    if (getWildcardNameError(name, seen) || getWildcardValuesError(values)) {
      plan.rejected.push(name);
      continue;
    }
    seen.add(name);
    const id = idsByName.get(name);
    if (id === undefined) {
      plan.added.push({ name, values });
    } else {
      plan.existing.push({ id, name, values });
    }
  }

  return plan;
};

/** A flat `{ "animals/dogs": [...] }` record: every importer reads it, and no two names can collide. */
export const serializeWildcards = (wildcards: readonly ParsedWildcard[]): string =>
  `${JSON.stringify(Object.fromEntries(wildcards.map(({ name, values }) => [name, values])), null, 2)}\n`;
