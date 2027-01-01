import type { RootState } from 'app/store/store';
import { getPrefixedId } from 'features/controlLayers/konva/util';
import { zModelIdentifierField } from 'features/nodes/types/common';
import type { Graph } from 'features/nodes/util/graph/generation/Graph';
import type { Invocation, S } from 'services/api/types';

type AddTransformerLoRAsArg = { state: RootState; g: Graph } & (
  | {
      base: 'flux3';
      loaderType: 'flux3_lora_collection_loader';
      modelLoader: Invocation<'flux3_model_loader'>;
      denoise: Invocation<'flux3_denoise'>;
    }
  | {
      base: 'minimax-h3-image';
      loaderType: 'minimax_h3_image_lora_collection_loader';
      modelLoader: Invocation<'minimax_h3_image_model_loader'>;
      denoise: Invocation<'minimax_h3_image_denoise'>;
    }
  | {
      base: 'moss-image';
      loaderType: 'moss_image_lora_collection_loader';
      modelLoader: Invocation<'moss_image_model_loader'>;
      denoise: Invocation<'moss_image_denoise'>;
    }
  | {
      base: 'qwen-image-2-1';
      loaderType: 'qwen_image_2_1_lora_collection_loader';
      modelLoader: Invocation<'qwen_image_2_1_model_loader'>;
      denoise: Invocation<'qwen_image_2_1_denoise'>;
    }
);

/** Routes the transformer through the LoRA loader, for families whose LoRAs change nothing but the transformer. */
export const addTransformerLoRAs = ({ state, g, base, loaderType, modelLoader, denoise }: AddTransformerLoRAsArg) => {
  const loras = state.loras.loras.filter((lora) => lora.isEnabled && lora.model.base === base);
  if (loras.length === 0) {
    return;
  }

  const loraCollector = g.addNode({ type: 'collect', id: getPrefixedId('lora_collector') });
  const loraLoader = g.addNode({ type: loaderType, id: getPrefixedId(loaderType) });

  g.addEdge(loraCollector, 'collection', loraLoader, 'loras');
  g.addEdge(modelLoader, 'transformer', loraLoader, 'transformer');
  g.deleteEdgesTo(denoise, ['transformer']);
  g.addEdge(loraLoader, 'transformer', denoise, 'transformer');

  const loraMetadata: S['LoRAMetadataField'][] = [];
  for (const { model, weight } of loras) {
    const lora = zModelIdentifierField.parse(model);
    const loraSelector = g.addNode({ type: 'lora_selector', id: getPrefixedId('lora_selector'), lora, weight });
    g.addEdge(loraSelector, 'lora', loraCollector, 'item');
    loraMetadata.push({ model: lora, weight });
  }
  g.upsertMetadata({ loras: loraMetadata });
};
