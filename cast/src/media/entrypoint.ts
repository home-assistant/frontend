import { castContext } from "../receiver/cast_context";
import {
  failSession,
  isWebRtcActive,
  setupWebRtc,
  WEBRTC_NAMESPACE,
} from "./webrtc";

const playerManager = castContext.getPlayerManager();

// The framework's own idle timeout also closes the app while a WebRTC camera
// plays, so it is disabled below and the receiver closes itself instead, as
// Google's design checklist advises: after 5 minutes idle or 20 minutes paused.
// https://developers.google.com/cast/docs/design_checklist/receiver
const CLOSE_AFTER_MS: Record<string, number | undefined> = {
  IDLE: 5 * 60 * 1000,
  PAUSED: 20 * 60 * 1000,
};
let playerState = "IDLE";
let closeState: string | undefined;
let closeTimer: number | undefined;

const updateCloseTimer = () => {
  const state = isWebRtcActive() ? "WEBRTC" : playerState;
  // A status update that keeps the state must not push the close back.
  if (state === closeState) {
    return;
  }
  closeState = state;
  window.clearTimeout(closeTimer);
  const delay = CLOSE_AFTER_MS[state];
  closeTimer = delay
    ? window.setTimeout(() => castContext.stop(), delay)
    : undefined;
};

playerManager.addEventListener("MEDIA_STATUS", (event) => {
  if (event.mediaStatus) {
    playerState = event.mediaStatus.playerState;
    updateCloseTimer();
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

setupWebRtc(updateCloseTimer);

castContext.start({
  customNamespaces: { [WEBRTC_NAMESPACE]: "JSON" },
  disableIdleTimeout: true,
});
updateCloseTimer();
