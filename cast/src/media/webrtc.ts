// Plays a camera over WebRTC. Home Assistant core relays the SDP offer/answer
// and ICE candidates over this Cast channel, so the receiver never has to reach
// Home Assistant over HTTP.

import type {
  WebRTCClientConfiguration,
  WebRtcAnswer,
  WebRtcCandidate,
  WebRtcError,
} from "../../../src/data/camera";
import { castContext } from "../receiver/cast_context";

// Core treats this namespace being listed in the running app's status as the
// only sign that the receiver supports WebRTC.
export const WEBRTC_NAMESPACE = "urn:x-cast:io.home-assistant.webrtc";

// Longer than core's own 15 s wait, so core's error wins when both fire.
const START_TIMEOUT_MS = 20_000;

interface StartMessage extends WebRTCClientConfiguration {
  type: "start";
}

type WebRtcMessage = { session_id: string } & (
  StartMessage | WebRtcAnswer | WebRtcCandidate | WebRtcError
);

interface Session {
  id: string;
  pc: RTCPeerConnection;
  video: HTMLVideoElement;
  startTimer: number;
  fail: (reason: string) => void;
}

let session: Session | undefined;
let onSessionChange: (() => void) | undefined;

export const isWebRtcActive = () => session !== undefined;

const setMediaPlayerHidden = (hidden: boolean) => {
  const player = document.querySelector<HTMLElement>("cast-media-player");
  if (player) {
    player.style.display = hidden ? "none" : "";
  }
};

const stopSession = () => {
  if (!session) {
    return;
  }
  window.clearTimeout(session.startTimer);
  session.pc.close();
  session.video.remove();
  session = undefined;
  setMediaPlayerHidden(false);
  onSessionChange?.();
};

export const failSession = (reason: string) => session?.fail(reason);

const startSession = async (
  senderId: string,
  {
    session_id: id,
    configuration,
    dataChannel,
  }: Extract<WebRtcMessage, { type: "start" }>
) => {
  stopSession();

  const send = (message: Record<string, unknown>) =>
    castContext.sendCustomMessage(WEBRTC_NAMESPACE, senderId, {
      ...message,
      session_id: id,
    });

  // Stops first, and a failing send must not throw into a LOAD that triggered it.
  const fail = (reason: string) => {
    if (session?.id !== id) {
      return;
    }
    stopSession();
    try {
      send({ type: "failed", reason });
    } catch {
      // Core gives up on its own when it hears nothing.
    }
  };

  let pc: RTCPeerConnection;
  try {
    pc = new RTCPeerConnection(configuration);
  } catch (err) {
    send({ type: "failed", reason: String(err) });
    return;
  }

  // Core starts a camera straight away when the app is already playing media.
  const playerManager = castContext.getPlayerManager();
  if (playerManager.getPlayerState() !== "IDLE") {
    playerManager.stop();
  }

  const video = document.createElement("video");
  video.autoplay = true;
  video.style.cssText =
    "position:fixed;top:0;left:0;width:100%;height:100%;background:#000;object-fit:contain";
  const stream = new MediaStream();
  video.srcObject = stream;
  const current: Session = {
    id,
    pc,
    video,
    startTimer: window.setTimeout(() => fail("timeout"), START_TIMEOUT_MS),
    fail,
  };
  session = current;
  setMediaPlayerHidden(true);
  document.body.append(video);
  onSessionChange?.();

  pc.ontrack = (ev) => stream.addTrack(ev.track);
  video.addEventListener(
    "loadeddata",
    () => {
      if (session === current) {
        window.clearTimeout(current.startTimer);
        send({ type: "playing" });
      }
    },
    { once: true }
  );

  // Older Chrome versions have no connectionState, so ICE is checked as well.
  const onStateChange = () => {
    if (pc.iceConnectionState === "failed" || pc.connectionState === "failed") {
      fail("connection_failed");
    }
  };
  pc.oniceconnectionstatechange = onStateChange;
  pc.onconnectionstatechange = onStateChange;

  // Candidates are held back until the offer is out, so core never sees one first.
  let offered = false;
  const pending: RTCIceCandidate[] = [];
  const sendCandidate = (candidate: RTCIceCandidate) =>
    send({ type: "candidate", candidate: candidate.toJSON() });
  pc.onicecandidate = ({ candidate }) => {
    if (!candidate) {
      return;
    }
    if (offered) {
      sendCandidate(candidate);
    } else {
      pending.push(candidate);
    }
  };

  try {
    // Nest wants the m-lines in the order audio, video, application:
    // https://developers.google.com/nest/device-access/traits/device/camera-live-stream
    pc.addTransceiver("audio", { direction: "recvonly" });
    pc.addTransceiver("video", { direction: "recvonly" });
    if (dataChannel) {
      pc.createDataChannel(dataChannel);
    }
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (session !== current) {
      return;
    }
    send({ type: "offer", sdp: offer.sdp });
    offered = true;
    pending.forEach(sendCandidate);
  } catch (err) {
    fail(String(err));
  }
};

export const setupWebRtc = (onChange: () => void) => {
  onSessionChange = onChange;
  castContext.addCustomMessageListener(WEBRTC_NAMESPACE, async (ev) => {
    const msg = ev.data as WebRtcMessage;
    if (msg.type === "start") {
      await startSession(ev.senderId, msg);
      return;
    }
    const current = session;
    if (!current || msg.session_id !== current.id) {
      return;
    }
    try {
      if (msg.type === "answer") {
        await current.pc.setRemoteDescription({
          type: "answer",
          sdp: msg.answer,
        });
      } else if (msg.type === "candidate") {
        const { candidate } = msg;
        // One of sdpMid and sdpMLineIndex is required, and the backend doesn't
        // always send them. A rejected candidate is not fatal: a dead
        // connection reports itself through its state.
        await current.pc
          .addIceCandidate(
            candidate.sdpMid || candidate.sdpMLineIndex != null
              ? candidate
              : { ...candidate, sdpMid: "0" }
          )
          .catch(() => undefined);
      } else if (msg.type === "error") {
        stopSession();
      }
    } catch (err) {
      current.fail(String(err));
    }
  });
};
