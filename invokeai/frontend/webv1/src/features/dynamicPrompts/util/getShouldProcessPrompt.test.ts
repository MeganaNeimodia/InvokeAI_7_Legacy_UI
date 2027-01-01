import { describe, expect, it } from 'vitest';

import { getShouldProcessPrompt } from './getShouldProcessPrompt';

const layout = '{"summary":{"caption":"a {red|blue} poster by __artist__"},"items":[]}';

describe('getShouldProcessPrompt', () => {
  it.each(['a {red|blue} car', '{red|blue}', '{"red"|"blue"} car', 'a __colour__ car', '[a {red|blue} car]'])(
    'processes %s',
    (prompt) => {
      expect(getShouldProcessPrompt(prompt)).toBe(true);
    }
  );

  it.each([layout, `\n ${layout}\n`, `\`\`\`json\n${layout}\n\`\`\``, '[{"caption":"a car"}]', 'a red car'])(
    'leaves %s alone',
    (prompt) => {
      expect(getShouldProcessPrompt(prompt)).toBe(false);
    }
  );
});
