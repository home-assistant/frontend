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
  | StartMessage
  | WebRtcAnswer
  | WebRtcCandidate
  | WebRtcError
  | { type: "pause" | "play" }
);

interface Session {
  id: string;
  pc: RTCPeerConnection;
  video: HTMLVideoElement;
  startTimer: number;
  paused: boolean;
  // Candidates that arrived before the answer was applied.
  earlyCandidates?: RTCIceCandidateInit[];
  fail: (reason: string) => void;
}

let session: Session | undefined;
let onSessionChange: (() => void) | undefined;

// The player state the idle close treats the session as, or undefined without one.
export const getWebRtcState = () =>
  session && (session.paused ? "PAUSED" : "WEBRTC");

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
  session.video.srcObject = null;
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

  const send = (message: Record<string, unknown>) => {
    try {
      castContext.sendCustomMessage(WEBRTC_NAMESPACE, senderId, {
        ...message,
        session_id: id,
      });
    } catch {
      // Must not throw into the LOAD that ends a session. Core gives up on its
      // own when it hears nothing.
    }
  };

  const fail = (reason: string) => {
    if (session?.id !== id) {
      return;
    }
    stopSession();
    send({ type: "failed", reason });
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
    paused: false,
    earlyCandidates: [],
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

  // connectionState also covers a failed DTLS handshake.
  const onStateChange = () => {
    if (pc.iceConnectionState === "failed" || pc.connectionState === "failed") {
      fail("connection_failed");
    }
  };
  pc.oniceconnectionstatechange = onStateChange;
  pc.onconnectionstatechange = onStateChange;

  pc.onicecandidate = ({ candidate }) => {
    if (candidate) {
      send({ type: "candidate", candidate: candidate.toJSON() });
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
  } catch (err) {
    fail(String(err));
  }
};

const addCandidate = (pc: RTCPeerConnection, candidate: RTCIceCandidateInit) =>
  pc
    // One of sdpMid and sdpMLineIndex is required, and the backend doesn't
    // always send them. A rejected candidate is not fatal: a dead connection
    // reports itself through its state.
    .addIceCandidate(
      candidate.sdpMid || candidate.sdpMLineIndex != null
        ? candidate
        : { ...candidate, sdpMid: "0" }
    )
    .catch(() => undefined);

export const setupWebRtc = (onChange: () => void) => {
  onSessionChange = onChange;
  castContext.addCustomMessageListener(WEBRTC_NAMESPACE, (ev) => {
    const msg = ev.data as WebRtcMessage;
    if (msg.type === "start") {
      startSession(ev.senderId, msg);
      return;
    }
    const current = session;
    if (current?.id !== msg.session_id) {
      return;
    }
    if (msg.type === "answer") {
      current.pc
        .setRemoteDescription({ type: "answer", sdp: msg.answer })
        .then(() => {
          current.earlyCandidates?.forEach((c) => addCandidate(current.pc, c));
          current.earlyCandidates = undefined;
        })
        .catch((err) => current.fail(String(err)));
    } else if (msg.type === "candidate") {
      if (current.earlyCandidates) {
        current.earlyCandidates.push(msg.candidate);
      } else {
        addCandidate(current.pc, msg.candidate);
      }
    } else if (msg.type === "pause" || msg.type === "play") {
      // The stream keeps flowing, so play resumes at the live frame. Core keeps
      // the player state itself.
      current.paused = msg.type === "pause";
      if (current.paused) {
        current.video.pause();
      } else {
        current.video.play().catch(() => undefined);
      }
      onSessionChange?.();
    } else if (msg.type === "error") {
      stopSession();
    }
  });
};
