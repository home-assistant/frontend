import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";

interface ImageEntityAttributes extends HassEntityStateAttributeBase {
  access_token?: string;
}

export interface ImageEntity extends HassEntityStateBase {
  attributes: ImageEntityAttributes;
}

export const computeImageUrl = (entity: ImageEntity): string | undefined =>
  entity.attributes.access_token
    ? `/api/image_proxy/${entity.entity_id}?token=${entity.attributes.access_token}&state=${entity.state}`
    : undefined;
