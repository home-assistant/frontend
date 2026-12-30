import type { HassEventBase } from "home-assistant-js-websocket";
import type { HomeAssistant } from "../types";

export const EVENT_TAG_SCANNED = "tag_scanned";

export interface TagScannedEvent extends HassEventBase {
  event_type: "tag_scanned";
  data: {
    tag_id: string;
    device_id?: string;
  };
}

export interface Tag {
  id: string;
  name?: string;
  description?: string;
  last_scanned?: string;
  device_id?: string;
}

export interface UpdateTagParams {
  name?: Tag["name"];
  description?: Tag["description"];
}

export const fetchTags = async (callWS: HomeAssistant["callWS"]) =>
  callWS<Tag[]>({
    type: "tag/list",
  });

export const createTag = async (
  callWS: HomeAssistant["callWS"],
  params: UpdateTagParams,
  tagId?: string
) =>
  callWS<Tag>({
    type: "tag/create",
    tag_id: tagId,
    ...params,
  });

export const updateTag = async (
  callWS: HomeAssistant["callWS"],
  tagId: string,
  params: UpdateTagParams
) =>
  callWS<Tag>({
    ...params,
    type: "tag/update",
    tag_id: tagId,
  });

export const deleteTag = async (
  callWS: HomeAssistant["callWS"],
  tagId: string
) =>
  callWS<undefined>({
    type: "tag/delete",
    tag_id: tagId,
  });
