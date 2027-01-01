import { isJsonPrompt } from 'features/dynamicPrompts/util/isJsonPrompt';
import { getWildcardReferences } from 'features/dynamicPrompts/util/wildcards';

const hasOpenCloseCurlyBracesRegex = /.*\{[\s\S]*\}.*/;
export const getShouldProcessPrompt = (prompt: string): boolean =>
  (hasOpenCloseCurlyBracesRegex.test(prompt) || getWildcardReferences(prompt).length > 0) && !isJsonPrompt(prompt);
