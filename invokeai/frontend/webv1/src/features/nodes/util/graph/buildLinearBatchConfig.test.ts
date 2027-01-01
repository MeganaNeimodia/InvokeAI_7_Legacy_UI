import type { RootState } from 'app/store/store';
import type { Graph } from 'features/nodes/util/graph/generation/Graph';
import type { Invocation } from 'services/api/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ positive: '' }));
vi.mock('features/nodes/util/graph/graphBuilderUtils', () => ({
  selectPresetModifiedPrompts: () => ({ positive: mocks.positive, negative: 'bad' }),
}));

import { prepareLinearUIBatch } from './buildLinearBatchConfig';

const buildItems = (dynamicPrompts: { combinatorial: boolean; prompts: string[]; seedBehaviour: string }) => {
  const { batch } = prepareLinearUIBatch({
    state: { params: { iterations: 3, shouldRandomizeSeed: false, seed: 10 }, dynamicPrompts } as unknown as RootState,
    g: { getGraph: () => ({}) } as unknown as Graph,
    prepend: false,
    base: 'sdxl',
    positivePromptNode: { id: 'pos', type: 'string' } as Invocation<'string'>,
    seedNode: { id: 'seed', type: 'integer' } as Invocation<'integer'>,
    origin: 'o',
    destination: 'd',
  });
  return batch.data?.map((group) => group.map(({ node_path, items }) => [node_path, items]));
};

describe('prepareLinearUIBatch', () => {
  beforeEach(() => {
    mocks.positive = 'a __color__ ball';
  });

  it('gives each iteration its own prompt and seed in random mode', () => {
    expect(buildItems({ combinatorial: false, prompts: ['r', 'g', 'b'], seedBehaviour: 'PER_ITERATION' })).toEqual([
      [
        ['seed', [10, 11, 12]],
        ['pos', ['r', 'g', 'b']],
      ],
    ]);
  });

  it('queues as many images as there are iterations when fewer prompts were drawn', () => {
    expect(buildItems({ combinatorial: false, prompts: ['r', 'g'], seedBehaviour: 'PER_ITERATION' })).toEqual([
      [
        ['seed', [10, 11, 12]],
        ['pos', ['r', 'g', 'r']],
      ],
    ]);
  });

  it.each([
    ['in combinatorial mode', true, 'a __color__ ball', ['r', 'g']],
    ['for a plain prompt in random mode', false, 'a ball', ['a ball']],
  ])('repeats the prompts for each iteration %s', (_, combinatorial, positive, prompts) => {
    mocks.positive = positive;
    expect(buildItems({ combinatorial, prompts, seedBehaviour: 'PER_ITERATION' })).toEqual([
      [['seed', [10, 11, 12]]],
      [['pos', prompts]],
    ]);
  });
});
