// The whole prompt is one fenced block, as language models write JSON. The MOSS-Image layout node unwraps the same.
const PROMPT_FENCE = /^```[A-Za-z0-9_+-]*[ \t]*\r?\n([\s\S]*?)\r?\n?```$/;

/**
 * Whether the prompt is a JSON object or array, such as a MOSS-Image layout. Its braces are data, never dynamic prompt
 * syntax, and text around it would stop it parsing.
 */
export const isJsonPrompt = (prompt: string): boolean => {
  const trimmed = prompt.trim();
  const body = (PROMPT_FENCE.exec(trimmed)?.[1] ?? trimmed).trim();
  if (!body.startsWith('{') && !body.startsWith('[')) {
    return false;
  }
  try {
    JSON.parse(body);
    return true;
  } catch {
    return false;
  }
};
