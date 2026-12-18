import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import { slugify } from "../common/string/slugify";
import { timeCacheEntityPromiseFunc } from "../common/util/time-cache-entity-promise-func";
import type { HomeAssistant, HomeAssistantApi } from "../types";
import { fileDownload } from "../util/file_download";
import { getSignedPath } from "./auth";
import type { StreamType } from "./camera-streams";

export const CAMERA_ORIENTATIONS = [1, 2, 3, 4, 6, 8];

export {
  STREAM_TYPE_HLS,
  STREAM_TYPE_WEB_RTC,
  type StreamType,
} from "./camera-streams";

export { CameraEntityFeature } from "./feature/camera_entity_feature";

interface CameraEntityAttributes extends HassEntityStateAttributeBase {
  model_name?: string;
  access_token?: string;
  brand?: string;
  motion_detection?: boolean;
}

export interface CameraEntity extends HassEntityStateBase {
  attributes: CameraEntityAttributes;
}

export interface CameraPreferences {
  preload_stream: boolean;
  orientation: number;
}

export interface CameraThumbnail {
  content_type: string;
  content: string;
}

export interface Stream {
  url: string;
}

export type WebRtcOfferEvent =
  WebRtcId | WebRtcAnswer | WebRtcCandidate | WebRtcError;

export interface WebRtcId {
  type: "session";
  session_id: string;
}

export interface WebRtcAnswer {
  type: "answer";
  answer: string;
}

export interface WebRtcCandidate {
  type: "candidate";
  candidate: RTCIceCandidateInit;
}

export interface WebRtcError {
  type: "error";
  code: string;
  message: string;
}

export interface WebRtcOfferResponse {
  id: string;
}

export const cameraUrlWithWidthHeight = (
  base_url: string,
  width: number,
  height: number
) => `${base_url}&width=${width}&height=${height}`;

export const computeMJPEGStreamUrl = (
  entity: CameraEntity
): string | undefined =>
  entity.attributes.access_token
    ? `/api/camera_proxy_stream/${entity.entity_id}?token=${entity.attributes.access_token}`
    : undefined;

const thumbnailCaches = new WeakMap<HomeAssistant["callWS"], object>();

export const fetchThumbnailUrlWithCache = async (
  callWS: HomeAssistant["callWS"],
  hassUrl: HomeAssistant["hassUrl"],
  entityId: string,
  width: number,
  height: number
) => {
  let cache = thumbnailCaches.get(callWS);
  if (!cache) {
    cache = {};
    thumbnailCaches.set(callWS, cache);
  }
  const base_url = await timeCacheEntityPromiseFunc(
    "_cameraTmbUrl",
    9000,
    (_cache, id) => fetchThumbnailUrl(callWS, hassUrl, id),
    cache,
    entityId
  );
  return cameraUrlWithWidthHeight(base_url, width, height);
};

export const fetchThumbnailUrl = async (
  callWS: HomeAssistant["callWS"],
  hassUrl: HomeAssistant["hassUrl"],
  entityId: string
) => {
  const path = await getSignedPath(callWS, `/api/camera_proxy/${entityId}`);
  return hassUrl(path.path);
};

export const downloadCameraSnapshot = async (
  api: HomeAssistantApi,
  entityId: string
) => {
  const result: Response | undefined = await api.callApiRaw(
    "GET",
    `camera_proxy/${entityId}`
  );

  if (!result) {
    throw new Error("No response from API");
  }

  const contentType = result.headers.get("content-type");
  const ext = contentType === "image/png" ? "png" : "jpg";
  const date = new Date().toLocaleString();
  const filename = `snapshot_${slugify(entityId)}_${date}.${ext}`;

  const blob = await result.blob();
  const url = window.URL.createObjectURL(blob);
  fileDownload(url, filename);
};

export const fetchStreamUrl = async (
  callWS: HomeAssistant["callWS"],
  hassUrl: HomeAssistant["hassUrl"],
  entityId: string,
  format?: "hls"
) => {
  const data = {
    type: "camera/stream",
    entity_id: entityId,
  };
  if (format) {
    // @ts-ignore
    data.format = format;
  }
  const stream = await callWS<Stream>(data);
  stream.url = hassUrl(stream.url);
  return stream;
};

export const webRtcOffer = (
  connection: HomeAssistant["connection"],
  entity_id: string,
  offer: string,
  callback: (event: WebRtcOfferEvent) => void
) =>
  connection.subscribeMessage<WebRtcOfferEvent>(callback, {
    type: "camera/webrtc/offer",
    entity_id,
    offer,
  });

export const addWebRtcCandidate = (
  callWS: HomeAssistant["callWS"],
  entity_id: string,
  session_id: string,
  candidate: RTCIceCandidateInit
) =>
  callWS({
    type: "camera/webrtc/candidate",
    entity_id,
    session_id,
    candidate: candidate,
  });

export const fetchCameraPrefs = (
  callWS: HomeAssistant["callWS"],
  entityId: string
) =>
  callWS<CameraPreferences>({
    type: "camera/get_prefs",
    entity_id: entityId,
  });

type ValueOf<T extends any[]> = T[number];
export const updateCameraPrefs = (
  callWS: HomeAssistant["callWS"],
  entityId: string,
  prefs: {
    preload_stream?: boolean;
    orientation?: ValueOf<typeof CAMERA_ORIENTATIONS>;
  }
) =>
  callWS<CameraPreferences>({
    type: "camera/update_prefs",
    entity_id: entityId,
    ...prefs,
  });

const CAMERA_MEDIA_SOURCE_PREFIX = "media-source://camera/";

export const isCameraMediaSource = (mediaContentId: string) =>
  mediaContentId.startsWith(CAMERA_MEDIA_SOURCE_PREFIX);

export const getEntityIdFromCameraMediaSource = (mediaContentId: string) =>
  mediaContentId.substring(CAMERA_MEDIA_SOURCE_PREFIX.length);

export interface CameraCapabilities {
  frontend_stream_types: StreamType[];
  two_way_audio: boolean;
}

export const fetchCameraCapabilities = async (
  callWS: HomeAssistant["callWS"],
  entity_id: string
) => callWS<CameraCapabilities>({ type: "camera/capabilities", entity_id });

export interface WebRTCClientConfiguration {
  configuration: RTCConfiguration;
  dataChannel?: string;
}

export const fetchWebRtcClientConfiguration = async (
  callWS: HomeAssistant["callWS"],
  entityId: string
) =>
  callWS<WebRTCClientConfiguration>({
    type: "camera/webrtc/get_client_config",
    entity_id: entityId,
  });
