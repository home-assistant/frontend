import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";

export enum RemoteEntityFeature {
  LEARN_COMMAND = 1,
  DELETE_COMMAND = 2,
  ACTIVITY = 4,
}

export type RemoteEntity = HassEntityStateBase & {
  attributes: HassEntityStateAttributeBase & {
    current_activity?: string | null;
    activity_list?: string[] | null;
    [key: string]: any;
  };
};
