import {
  standaloneTextEncoderModelSelected,
  standaloneVaeModelSelected,
} from 'features/controlLayers/store/paramsSlice';
import type { BaseModelType, ModelIdentifierField } from 'features/nodes/types/common';
import type { AnyModelConfig } from 'services/api/types';
import { describe, expect, it, vi } from 'vitest';

import { syncStandaloneComponents } from './standaloneComponentSync';

const config = (key: string, type: string, base: string, over = {}) =>
  ({ key, hash: key, name: key, type, base, ...over }) as unknown as AnyModelConfig & ModelIdentifierField;

const flux2Vae = config('flux2-vae', 'vae', 'flux2');
const secondFlux2Vae = config('second-flux2-vae', 'vae', 'flux2');
const qwenImageVae = config('qwen-image-vae', 'vae', 'qwen-image');
const qwenImage21Vae = config('qwen-image-21-vae', 'vae', 'qwen-image-2-1');
const encoder4b = config('encoder-4b', 'qwen3_vl_encoder', 'any', { variant: 'qwen3_vl_4b' });
const encoder8b = config('encoder-8b', 'qwen3_vl_encoder', 'any', { variant: 'qwen3_vl_8b' });
const qwen35Encoder4b = config('qwen35-4b', 'qwen3_5_encoder', 'any', { variant: 'qwen3_5_4b' });
const qwen35Encoder9b = config('qwen35-9b', 'qwen3_5_encoder', 'any', { variant: 'qwen3_5_9b' });
const miniMaxComponents = config('minimax-components', 'main', 'minimax-h3-image', {
  format: 'diffusers',
  submodels: { vae: {} },
});
const miniMaxTransformer = config('minimax-transformer', 'main', 'minimax-h3-image', { format: 'checkpoint' });
const encoder32b = config('encoder-32b', 'qwen3_vl_encoder', 'minimax-h3', { format: 'checkpoint' });
const installed = [
  miniMaxTransformer,
  miniMaxComponents,
  encoder32b,
  qwen35Encoder4b,
  qwen35Encoder9b,
  encoder8b,
  encoder4b,
  qwenImageVae,
  flux2Vae,
  secondFlux2Vae,
  qwenImage21Vae,
];

const sync = (arg: {
  base: BaseModelType;
  format?: string;
  isModelChange?: boolean;
  models?: AnyModelConfig[];
  vae?: ModelIdentifierField;
  encoder?: ModelIdentifierField;
}) => {
  const dispatch = vi.fn();
  syncStandaloneComponents({
    base: arg.base,
    format: arg.format,
    isModelChange: arg.isModelChange ?? true,
    models: arg.models ?? installed,
    params: { standaloneVaeModel: arg.vae ?? null, standaloneTextEncoderModel: arg.encoder ?? null },
    dispatch,
  });
  const payloadOf = (type: string) => dispatch.mock.calls.map(([action]) => action).find((a) => a.type === type);
  const vae = payloadOf(standaloneVaeModelSelected.type);
  const encoder = payloadOf(standaloneTextEncoderModelSelected.type);
  // undefined: untouched, null: cleared
  return {
    vae: vae ? (vae.payload?.key ?? null) : undefined,
    encoder: encoder ? (encoder.payload?.key ?? null) : undefined,
  };
};

describe('syncStandaloneComponents', () => {
  it.each([
    { base: 'flux3', vae: 'flux2-vae', encoder: 'encoder-4b' },
    { base: 'minimax-h3-image', vae: 'minimax-components', encoder: 'encoder-32b' },
    { base: 'moss-image', vae: 'flux2-vae', encoder: 'qwen35-9b' },
    { base: 'qwen-image-2-1', vae: 'qwen-image-21-vae', encoder: 'encoder-8b' },
  ] as const)('fills empty slots with components $base accepts', ({ base, vae, encoder }) => {
    expect(sync({ base, format: 'gguf_quantized' })).toEqual({ vae, encoder });
  });

  it('keeps a valid pick and replaces one made for the other base', () => {
    expect(sync({ base: 'flux3', format: 'checkpoint', vae: secondFlux2Vae, encoder: encoder8b })).toEqual({
      vae: undefined,
      encoder: 'encoder-4b',
    });
  });

  it('picks the MiniMax H3-Image encoder for a Diffusers main too', () => {
    expect(sync({ base: 'minimax-h3-image', format: 'diffusers' })).toEqual({ vae: undefined, encoder: 'encoder-32b' });
  });

  it('clears the slots when nothing installed fits', () => {
    expect(sync({ base: 'flux3', format: 'checkpoint', models: [], vae: flux2Vae, encoder: encoder4b })).toEqual({
      vae: null,
      encoder: null,
    });
  });

  it('clears the slots on switching to another base or to a Diffusers model', () => {
    const picks = { vae: flux2Vae, encoder: encoder4b };
    expect(sync({ base: 'sdxl', format: 'checkpoint', ...picks })).toEqual({ vae: null, encoder: null });
    expect(sync({ base: 'flux3', format: 'diffusers', ...picks })).toEqual({ vae: null, encoder: null });
  });

  it('keeps a pick made for a Diffusers model when the model list refreshes', () => {
    expect(
      sync({ base: 'flux3', format: 'diffusers', isModelChange: false, vae: flux2Vae, encoder: encoder4b })
    ).toEqual({ vae: undefined, encoder: undefined });
  });

  it('waits for the model list instead of clearing', () => {
    expect(sync({ base: 'flux3', models: [], vae: flux2Vae, encoder: encoder4b })).toEqual({
      vae: undefined,
      encoder: undefined,
    });
  });
});
