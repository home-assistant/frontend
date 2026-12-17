// Plays a camera over WebRTC. Home Assistant core relays the SDP offer/answer
// and ICE candidates over this Cast channel, so the receiver never has to reach
// Home Assistant over HTTP.

import { castContext } from "../receiver/cast_context";

// Core treats this namespace being listed in the running app's status as the
// only sign that the receiver supports WebRTC.
export const WEBRTC_NAMESPACE = "urn:x-cast:io.home-assistant.webrtc";

interface WebRtcMessage {
  type: string;
  session_id: string;
  configuration?: RTCConfiguration;
  dataChannel?: string;
  answer?: string;
  candidate?: RTCIceCandidateInit;
}

interface Session {
  id: string;
  pc: RTCPeerConnection;
  video: HTMLVideoElement;
  // Reports the failure to the sender that started the session and ends it.
  fail: (reason: string) => void;
}

let session: Session | undefined;
let onSessionChange: (() => void) | undefined;

export const isWebRtcActive = () => session !== undefined;

const errorReason = (err: unknown) =>
  err instanceof Error ? err.message : String(err);

const setMediaPlayerHidden = (hidden: boolean) => {
  const player = document.querySelector("cast-media-player");
  if (player instanceof HTMLElement) {
    player.style.display = hidden ? "none" : "";
  }
};

const stopSession = () => {
  if (!session) {
    return;
  }
  session.pc.close();
  session.video.srcObject = null;
  session.video.remove();
  session = undefined;
  setMediaPlayerHidden(false);
  onSessionChange?.();
};

// Ends the running session, if any, and tells core why.
export const failSession = (reason: string) => session?.fail(reason);

const startSession = async (
  senderId: string,
  { session_id: id, configuration, dataChannel }: WebRtcMessage
) => {
  stopSession();

  const send = (message: Record<string, unknown>) =>
    castContext.sendCustomMessage(WEBRTC_NAMESPACE, senderId, {
      ...message,
      session_id: id,
    });

  // Ending the session re-arms the idle close, so a dead camera doesn't keep
  // the app open on a frozen frame.
  const fail = (reason: string) => {
    send({ type: "failed", reason });
    stopSession();
  };

  let pc: RTCPeerConnection;
  try {
    pc = new RTCPeerConnection(configuration);
  } catch (err) {
    send({ type: "failed", reason: errorReason(err) });
    return;
  }

  // Core starts a camera straight away when the app is already playing media.
  const playerManager = castContext.getPlayerManager();
  if (playerManager.getPlayerState() !== "IDLE") {
    playerManager.stop();
  }

  // Created per session and appended last, so the framework never picks it as
  // the media element for the HLS flow.
  const video = document.createElement("video");
  video.autoplay = true;
  video.playsInline = true;
  video.style.cssText =
    "position:fixed;top:0;left:0;width:100%;height:100%;background:#000;object-fit:contain";
  const stream = new MediaStream();
  video.srcObject = stream;
  const current: Session = { id, pc, video, fail };
  session = current;
  setMediaPlayerHidden(true);
  document.body.append(video);
  onSessionChange?.();

  pc.ontrack = (ev) => stream.addTrack(ev.track);
  video.addEventListener(
    "loadeddata",
    () => {
      if (session === current) {
        send({ type: "playing" });
      }
    },
    { once: true }
  );

  const onStateChange = () => {
    const reason =
      pc.iceConnectionState === "failed"
        ? "ice_connection_failed"
        : pc.connectionState === "failed"
          ? "connection_failed"
          : undefined;
    if (reason && session === current) {
      fail(reason);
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
    // Nest requires the m-lines in the order audio, video, data channel.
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
    if (session === current) {
      fail(errorReason(err));
    }
  }
};

// onChange runs whenever a session starts or ends.
export const setupWebRtc = (onChange: () => void) => {
  onSessionChange = onChange;
  castContext.addCustomMessageListener(WEBRTC_NAMESPACE, async (ev) => {
    const msg = ev.data as WebRtcMessage;
    if (msg.type === "start") {
      await startSession(ev.senderId, msg);
      return;
    }
    // Everything else only applies to the running session.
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
      } else if (msg.type === "candidate" && msg.candidate) {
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
      if (session === current) {
        current.fail(errorReason(err));
      }
    }
  });
};
