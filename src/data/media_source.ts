import type { LocalizeFunc } from "../common/translations/localize";
import { timeCacheEntityPromiseFunc } from "../common/util/time-cache-entity-promise-func";
import type { HomeAssistant } from "../types";
import type { MediaPlayerItem, SearchMediaResult } from "./media-player";

export interface ResolvedMediaSource {
  url: string;
  mime_type: string;
}

export const resolveMediaSource = (
  callWS: HomeAssistant["callWS"],
  media_content_id: string
) =>
  callWS<ResolvedMediaSource>({
    type: "media_source/resolve_media",
    media_content_id,
  });

// Resolved URLs are signed and valid for 24 hours (CONTENT_AUTH_EXPIRY_TIME in
// core). Resolving again returns a different signature, which would defeat the
// browser cache, so reuse the resolved URL for just under its validity.
export const RESOLVE_CACHE_TIME = 23 * 60 * 60 * 1000; // 23 hours

const resolveCaches = new WeakMap<HomeAssistant["callWS"], object>();

export const resolveMediaSourceWithCache = (
  callWS: HomeAssistant["callWS"],
  media_content_id: string
): Promise<ResolvedMediaSource> => {
  let cache = resolveCaches.get(callWS);
  if (!cache) {
    cache = {};
    resolveCaches.set(callWS, cache);
  }
  return timeCacheEntityPromiseFunc(
    "_resolvedMediaSource",
    RESOLVE_CACHE_TIME,
    (_cache, contentId) =>
      callWS<ResolvedMediaSource>({
        type: "media_source/resolve_media",
        media_content_id: contentId,
      }),
    cache,
    media_content_id
  );
};

export const browseLocalMediaPlayer = (
  callWS: HomeAssistant["callWS"],
  mediaContentId?: string
): Promise<MediaPlayerItem> =>
  callWS<MediaPlayerItem>({
    type: "media_source/browse_media",
    media_content_id: mediaContentId,
  });

export const searchMedia = (
  callWS: HomeAssistant["callWS"],
  mediaContentId: string | undefined,
  searchQuery: string,
  mediaFilterClasses?: string[]
): Promise<SearchMediaResult> =>
  callWS<SearchMediaResult>({
    type: "media_source/search_media",
    media_content_id: mediaContentId,
    search_query: searchQuery,
    media_filter_classes: mediaFilterClasses,
  });

export const MANUAL_MEDIA_SOURCE_PREFIX = "__MANUAL_ENTRY__";

export const isManualMediaSourceContentId = (mediaContentId: string) =>
  mediaContentId.startsWith(MANUAL_MEDIA_SOURCE_PREFIX);

export const isMediaSourceContentId = (mediaId: string) =>
  mediaId.startsWith("media-source://");

export const isLocalMediaSourceContentId = (mediaId: string) =>
  mediaId.startsWith("media-source://media_source");

export const isImageUploadMediaSourceContentId = (mediaId: string) =>
  mediaId.startsWith("media-source://image_upload");

export const getImageEntityIdFromMediaSourceContentId = (
  mediaId: string
): string | undefined =>
  mediaId.startsWith("media-source://image/image.")
    ? mediaId.slice("media-source://image/".length)
    : undefined;

export const uploadLocalMedia = async (
  fetchWithAuth: HomeAssistant["fetchWithAuth"],
  localize: LocalizeFunc,
  media_content_id: string,
  file: File
) => {
  const fd = new FormData();
  fd.append("media_content_id", media_content_id);
  fd.append("file", file);
  const resp = await fetchWithAuth("/api/media_source/local_source/upload", {
    method: "POST",
    body: fd,
  });
  if (resp.status === 413) {
    throw new Error(
      localize("ui.common.upload_file_too_large", {
        name: file.name,
      })
    );
  } else if (resp.status !== 200) {
    throw new Error(localize("ui.common.unknown_error"));
  }
  return resp.json();
};

export const LOCAL_MEDIA_UPLOAD_ACCEPT = "audio/*,video/*,image/*";

export const isLocalMediaUploadSupported = (file: File) =>
  LOCAL_MEDIA_UPLOAD_ACCEPT.split(",").some((accept) =>
    file.type.startsWith(accept.slice(0, -1))
  );

/**
 * Upload files one by one, stopping at the first failure.
 * @param onProgress called before each upload with the number of files left
 */
export const uploadLocalMediaFiles = async (
  fetchWithAuth: HomeAssistant["fetchWithAuth"],
  localize: LocalizeFunc,
  media_content_id: string,
  files: File[],
  onProgress: (remaining: number) => void
) => {
  for (let i = 0; i < files.length; i++) {
    onProgress(files.length - i);
    // eslint-disable-next-line no-await-in-loop
    await uploadLocalMedia(fetchWithAuth, localize, media_content_id, files[i]);
  }
};

export const removeLocalMedia = async (
  callWS: HomeAssistant["callWS"],
  media_content_id: string
) =>
  callWS({
    type: "media_source/local_source/remove",
    media_content_id,
  });

export const isStreamingMedia = (url: string): boolean =>
  url.includes("/api/image_proxy_stream") ||
  url.includes("/api/camera_proxy_stream");
