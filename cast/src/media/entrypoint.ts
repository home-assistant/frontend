import { castContext } from "../receiver/cast_context";
import {
  failSession,
  isWebRtcActive,
  setupWebRtc,
  WEBRTC_NAMESPACE,
} from "./webrtc";

const playerManager = castContext.getPlayerManager();

// The framework's own idle timeout also closes the app while a WebRTC camera
// plays, so it is disabled below and an idle receiver is closed here instead.
const IDLE_CLOSE_MS = 5 * 60 * 1000;
let mediaActive = false;
let idleTimer: number | undefined;

const updateIdleTimer = () => {
  if (mediaActive || isWebRtcActive()) {
    window.clearTimeout(idleTimer);
    idleTimer = undefined;
  } else {
    // Status updates while idle must not push the close back.
    idleTimer ??= window.setTimeout(() => castContext.stop(), IDLE_CLOSE_MS);
  }
};

playerManager.addEventListener("MEDIA_STATUS", (event) => {
  if (event.mediaStatus) {
    mediaActive = event.mediaStatus.playerState !== "IDLE";
    updateIdleTimer();
  }
});

playerManager.setMessageInterceptor("LOAD", (loadRequestData) => {
  // A camera session would otherwise stay on top of the media player.
  failSession("media_loaded");
  const media = loadRequestData.media;
  // Special handling if it came from Google Home
  if (media.entity) {
    media.contentId = media.entity;
    media.streamType = "LIVE";
    media.contentType = "application/vnd.apple.mpegurl";
    // @ts-expect-error type definition is wrong, should be "FMP4" instead of "fmp4"
    // https://developers.google.com/cast/docs/reference/web_receiver/cast.framework.messages#.HlsVideoSegmentFormat
    media.hlsVideoSegmentFormat = "FMP4";
  }
  return loadRequestData;
});

setupWebRtc(updateIdleTimer);

castContext.start({
  // Core reads the declared namespaces from the app status to know the
  // receiver can play WebRTC.
  customNamespaces: { [WEBRTC_NAMESPACE]: "JSON" },
  disableIdleTimeout: true,
});
updateIdleTimer();
