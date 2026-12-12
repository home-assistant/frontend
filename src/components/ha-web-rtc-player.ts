import type { ContextType } from "@lit/context";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../common/decorators/consume";
import { consumeLocalize } from "../common/decorators/consume-context-entry";
import { fireEvent } from "../common/dom/fire_event";
import {
  claimFullscreenEnterHide,
  FULLSCREEN_ENTER_TIME,
} from "../common/dom/entering-fullscreen";
import type { LocalizeFunc } from "../common/translations/localize";
import {
  addWebRtcCandidate,
  fetchWebRtcClientConfiguration,
  type WebRtcAnswer,
  type WebRTCClientConfiguration,
  webRtcOffer,
  type WebRtcOfferEvent,
} from "../data/camera";
import { apiContext, connectionContext } from "../data/context";
import { isExternal } from "../data/external";
import "./ha-alert";
import "./ha-spinner";
import { showToast } from "../util/toast";

const HIDDEN_CLEANUP_DELAY = 60000;

// How long the backend gets to answer the offer, it has to connect to the camera
const ANSWER_TIMEOUT = 20000;

// How long finding a network path gets after the answer. Browsers can take
// minutes to give up on their own, or never do.
const ICE_TIMEOUT = 30000;

// How often a stream that lost its connection or got a backend error is
// started again. A new connection that gets no answer or finds no path is not
// retried, as a retry would most likely end the same way.
const MAX_RETRIES = 1;

// Gives the backend time to tear down the failed session before the next one
const RETRY_DELAY = 1000;

const H265_MIME_TYPE = "video/h265";

// Some devices list H.265 in their WebRTC capabilities but decode no frames
const H265_DECODING_CONFIGURATION: MediaDecodingConfiguration = {
  type: "webrtc",
  video: {
    contentType: H265_MIME_TYPE,
    width: 1920,
    height: 1080,
    bitrate: 4000000,
    framerate: 30,
  },
};

interface WebRtcPlayerError {
  type: "not_supported" | "start_failed" | "connect_failed" | "no_connection";
  message?: string;
}

export type WebRtcMicrophoneState = "off" | "connecting" | "on" | "denied";

/**
 * A WebRTC stream is established by first sending an offer through a signal
 * path via an integration. An answer is returned, then the rest of the stream
 * is handled entirely client side.
 */
@customElement("ha-web-rtc-player")
export class HaWebRtcPlayer extends LitElement {
  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @property() public entityid?: string;

  @property({ attribute: false }) public aspectRatio?: number;

  @property({ attribute: false }) public fitMode?: "cover" | "contain" | "fill";

  @property({ type: Boolean, attribute: "controls" })
  public controls = false;

  @property({ type: Boolean, attribute: "muted" })
  public muted = false;

  @property({ type: Boolean, attribute: "autoplay" })
  public autoPlay = false;

  @property({ type: Boolean, attribute: "playsinline" })
  public playsInline = false;

  @property({ attribute: "poster-url" }) public posterUrl?: string;

  @state() private _error?: WebRtcPlayerError;

  @state() private _reconnectPoster?: string;

  @query("#remote-stream") private _videoEl!: HTMLVideoElement;

  private _clientConfig?: WebRTCClientConfiguration;

  private _peerConnection?: RTCPeerConnection;

  private _remoteStream?: MediaStream;

  private _localReturnAudioTrack?: MediaStreamTrack;

  private _microphoneSender?: RTCRtpSender;

  private _timerRunning = false;

  private _microphoneConnecting = false;

  private _microphoneDenied = false;

  // Increased on every start, stop and clean up, so older starts are ignored
  private _microphoneRequest = 0;

  public get microphoneState(): WebRtcMicrophoneState {
    if (this._microphoneDenied) {
      return "denied";
    }
    if (this._microphoneConnecting || this._retryMicrophoneTrack) {
      return "connecting";
    }
    return this._localReturnAudioTrack ? "on" : "off";
  }

  /** The video that plays the stream, undefined while showing an error. */
  public get videoElement(): HTMLVideoElement | undefined {
    return this._videoEl ?? undefined;
  }

  public get microphoneTrack(): MediaStreamTrack | undefined {
    return this._localReturnAudioTrack;
  }

  public async toggleMicrophone() {
    if (
      this._localReturnAudioTrack ||
      this._microphoneConnecting ||
      this._retryMicrophoneTrack
    ) {
      // Stop (not disable) so the browser releases the microphone, also cancels connecting
      this._microphoneRequest++;
      this._localReturnAudioTrack?.stop();
      this._localReturnAudioTrack = undefined;
      this._retryMicrophoneTrack?.stop();
      this._retryMicrophoneTrack = undefined;
      this._microphoneConnecting = false;
      this._fireMicrophoneChanged();
      await this._microphoneSender?.replaceTrack(null).catch(() => undefined);
      return;
    }
    if (this._microphoneDenied) {
      return;
    }

    const request = ++this._microphoneRequest;
    this._microphoneConnecting = true;
    this._fireMicrophoneChanged();
    const track = await this._getMicrophoneTrack();
    // Cancelled or cleaned up (closed, hidden or entity changed) while asking
    if (request !== this._microphoneRequest || !this.isConnected) {
      track?.stop();
      return;
    }
    if (!track) {
      this._logEvent("unable to add audio send track");
      this._microphoneConnecting = false;
      this._fireMicrophoneChanged();
      return;
    }
    this._logEvent("found microphone to use for audio return track");
    if (this._microphoneSender) {
      // The connection was already set up with a microphone, swap it back in
      const sender = this._microphoneSender;
      try {
        await sender.replaceTrack(track);
      } catch (_err: unknown) {
        track.stop();
        if (request === this._microphoneRequest) {
          this._microphoneConnecting = false;
          this._fireMicrophoneChanged();
        }
        return;
      }
      // Cancelled or cleaned up while swapping. Only stop the track, the
      // cancel already queued replaceTrack(null) and a newer start its track.
      if (request !== this._microphoneRequest) {
        track.stop();
        return;
      }
      this._localReturnAudioTrack = track;
      this._microphoneConnecting = false;
      this._fireMicrophoneChanged();
      return;
    }
    // Renegotiating the existing connection is not supported by all providers
    // (go2rtc answers with a new DTLS fingerprint, which Firefox rejects), so
    // start a new connection and session with the microphone track instead.
    this._captureReconnectFrame();
    await this._startWebRtc(track);
  }

  private _captureReconnectFrame() {
    const video = this._videoEl;
    if (!video?.videoWidth || !video.videoHeight) {
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    this._reconnectPoster = canvas.toDataURL("image/jpeg");
  }

  private _fireMicrophoneChanged() {
    fireEvent(this, "microphone-changed", { state: this.microphoneState });
  }

  private _unsub?: Promise<UnsubscribeFunc>;

  private _sessionId?: string;

  private _candidatesList: RTCIceCandidate[] = [];

  private _hiddenCleanupTimeout?: number;

  private _cleanUpCount = 0;

  private _connectTimeout?: number;

  private _retryTimeout?: number;

  private _retryMicrophoneTrack?: MediaStreamTrack;

  private _retries = 0;

  // The stream showed video since it was started, so a lost connection is
  // worth a retry
  private _hasPlayed = false;

  private _handleVisibilityChange = () => {
    if (document.pictureInPictureElement) {
      // video is playing in picture-in-picture mode, don't do anything
      return;
    }
    if (document.hidden) {
      if (isExternal && !claimFullscreenEnterHide(this)) {
        // The companion apps pause JavaScript timers while in the background,
        // so a delayed clean up would not run until the app is opened again
        this._cleanUp();
        return;
      }
      this._hiddenCleanupTimeout = window.setTimeout(
        () => {
          this._hiddenCleanupTimeout = undefined;
          this._cleanUp();
        },
        isExternal ? FULLSCREEN_ENTER_TIME : HIDDEN_CLEANUP_DELAY
      );
    } else if (this._hiddenCleanupTimeout) {
      // stream was not cleaned up yet, just cancel the cleanup
      clearTimeout(this._hiddenCleanupTimeout);
      this._hiddenCleanupTimeout = undefined;
    } else {
      this._restartWebRtc();
    }
  };

  protected override render(): TemplateResult {
    if (this._error) {
      return html`<ha-alert alert-type="error">
        ${this._localize(`ui.components.web-rtc-player.${this._error.type}`, {
          message: this._error.message ?? "",
        })}
      </ha-alert>`;
    }
    return html`
      <video
        id="remote-stream"
        ?autoplay=${this.autoPlay}
        .muted=${this.muted}
        ?playsinline=${this.playsInline}
        ?controls=${this.controls}
        poster=${ifDefined(this._reconnectPoster ?? this.posterUrl)}
        @loadeddata=${this._loadedData}
        @resize=${this._videoResized}
        style=${styleMap({
          height: this.aspectRatio == null ? "100%" : "auto",
          aspectRatio: this.aspectRatio,
          objectFit: this.fitMode,
        })}
      ></video>
      ${
        this._reconnectPoster
          ? html`<div class="reconnecting">
              <ha-spinner size="medium"></ha-spinner>
            </div>`
          : nothing
      }
    `;
  }

  public override connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated && this.entityid) {
      this._restartWebRtc();
    }
    document.addEventListener("visibilitychange", this._handleVisibilityChange);
  }

  public override disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener(
      "visibilitychange",
      this._handleVisibilityChange
    );
    clearTimeout(this._hiddenCleanupTimeout);
    this._hiddenCleanupTimeout = undefined;
    this._cleanUp();
  }

  protected override willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate(changedProperties);
    if (!changedProperties.has("entityid")) {
      return;
    }
    this._restartWebRtc();
  }

  /** Starts a new stream, not a retry of the current one. */
  private _restartWebRtc() {
    this._retries = 0;
    this._hasPlayed = false;
    this._startWebRtc();
  }

  private async _startWebRtc(
    localReturnAudioTrack?: MediaStreamTrack
  ): Promise<void> {
    this._cleanUp();

    if (localReturnAudioTrack) {
      this._localReturnAudioTrack = localReturnAudioTrack;
      this._microphoneConnecting = true;
      this._fireMicrophoneChanged();
    }

    // Browser support required for WebRTC
    if (typeof RTCPeerConnection === "undefined") {
      this._error = { type: "not_supported" };
      fireEvent(this, "streams", { hasAudio: false, hasVideo: false });
      return;
    }

    if (
      !this._api ||
      !this._connection ||
      !this.entityid ||
      !this.isConnected
    ) {
      return;
    }

    this._error = undefined;

    this._startTimer();

    const cleanUpCountAtStart = this._cleanUpCount;

    this._logEvent("start clientConfig");

    let clientConfig: WebRTCClientConfiguration;
    try {
      clientConfig = await fetchWebRtcClientConfiguration(
        this._api.callWS,
        this.entityid
      );
    } catch (err: any) {
      if (cleanUpCountAtStart === this._cleanUpCount) {
        this._failStart({ type: "start_failed", message: err.message });
      }
      return;
    }

    if (cleanUpCountAtStart !== this._cleanUpCount) {
      return;
    }

    this._clientConfig = clientConfig;

    this._logEvent("end clientConfig", this._clientConfig);

    this._peerConnection = new RTCPeerConnection(
      this._clientConfig.configuration
    );

    if (this._clientConfig.dataChannel) {
      // Some cameras (such as nest) require a data channel to establish a stream
      // however, not used by any integrations.
      this._peerConnection.createDataChannel(this._clientConfig.dataChannel);
    }

    this._peerConnection.onnegotiationneeded = this._startNegotiation;

    this._peerConnection.onicecandidate = this._handleIceCandidate;
    this._peerConnection.oniceconnectionstatechange =
      this._iceConnectionStateChanged;

    // just for debugging
    this._peerConnection.onsignalingstatechange = (ev) => {
      switch ((ev.target as RTCPeerConnection).signalingState) {
        case "stable":
          this._logEvent("ICE negotiation complete");
          break;
        default:
          this._logEvent(
            "Signaling state changed",
            (ev.target as RTCPeerConnection).signalingState
          );
      }
    };

    // Setup callbacks to render remote stream once media tracks are discovered.
    this._remoteStream = new MediaStream();
    this._peerConnection.ontrack = this._addTrack;

    if (this._localReturnAudioTrack) {
      this._microphoneSender = this._peerConnection.addTransceiver(
        this._localReturnAudioTrack,
        { direction: "sendrecv" }
      ).sender;
    } else {
      this._peerConnection.addTransceiver("audio", { direction: "recvonly" });
    }
    this._peerConnection.addTransceiver("video", { direction: "recvonly" });
  }

  private _startNegotiation = async () => {
    const peerConnection = this._peerConnection;
    if (!peerConnection) {
      return;
    }

    const offerOptions: RTCOfferOptions = {
      offerToReceiveAudio: true,
      offerToReceiveVideo: true,
    };

    await this._dropUnplayableH265(peerConnection);

    if (this._peerConnection !== peerConnection) {
      return;
    }

    this._logEvent("start createOffer", offerOptions);

    const offer: RTCSessionDescriptionInit =
      await peerConnection.createOffer(offerOptions);

    if (this._peerConnection !== peerConnection) {
      return;
    }

    this._logEvent("end createOffer", offer);

    this._logEvent("start setLocalDescription");

    await peerConnection.setLocalDescription(offer);

    if (this._peerConnection !== peerConnection || !this.entityid) {
      return;
    }

    this._logEvent("end setLocalDescription");

    let candidates = "";

    while (this._candidatesList.length) {
      const candidate = this._candidatesList.pop();
      if (candidate) {
        candidates += `a=${candidate.candidate}\r\n`;
      }
    }

    const offer_sdp = offer.sdp! + candidates;

    this._logEvent("start webRtcOffer", offer_sdp);

    this._startConnectTimeout(ANSWER_TIMEOUT);

    this._unsub = webRtcOffer(
      this._connection.connection,
      this.entityid,
      offer_sdp,
      (event) => this._handleOfferEvent(peerConnection, event)
    );
    this._unsub.catch((err) => {
      if (this._peerConnection !== peerConnection) {
        return;
      }
      this._unsub = undefined;
      this._failStart({ type: "start_failed", message: err.message });
    });
  };

  private _iceConnectionStateChanged = () => {
    this._logEvent(
      "ice connection state change",
      this._peerConnection?.iceConnectionState
    );
    const iceState = this._peerConnection?.iceConnectionState;
    if (iceState === "connected" || iceState === "completed") {
      clearTimeout(this._connectTimeout);
      this._connectTimeout = undefined;
    } else if (iceState === "failed") {
      // An ICE restart needs a new offer, which the backend answers from a new
      // peer that can't continue this connection, so start a new one instead.
      this._retryOrFail({ type: "no_connection" });
    }
  };

  private _startConnectTimeout(timeout: number) {
    clearTimeout(this._connectTimeout);
    this._connectTimeout = window.setTimeout(() => {
      this._connectTimeout = undefined;
      this._logEvent("connect timeout");
      this._retryOrFail({ type: "no_connection" });
    }, timeout);
  }

  private _retryOrFail(error: WebRtcPlayerError) {
    if (
      this._retries >= MAX_RETRIES ||
      // No answer or no path for a stream that never played, a retry would
      // most likely end the same way
      (error.type === "no_connection" && !this._hasPlayed) ||
      // A microphone connect the user started is handled by starting again
      // without the microphone. A retry keeps the microphone of the stream.
      (this._localReturnAudioTrack &&
        this._microphoneConnecting &&
        this._retries === 0)
    ) {
      this._failStart(error);
      return;
    }
    this._retries++;
    this._logEvent("retry", this._retries, error);
    // Keep showing the last frame instead of the poster while starting again
    this._captureReconnectFrame();
    // Taken out before the clean up, so a running microphone is not stopped
    const microphoneTrack = this._localReturnAudioTrack;
    this._localReturnAudioTrack = undefined;
    this._cleanUp();
    if (microphoneTrack) {
      this._retryMicrophoneTrack = microphoneTrack;
      this._fireMicrophoneChanged();
    }
    this._retryTimeout = window.setTimeout(() => {
      this._retryTimeout = undefined;
      const track = this._retryMicrophoneTrack;
      this._retryMicrophoneTrack = undefined;
      this._startWebRtc(track);
    }, RETRY_DELAY);
  }

  private async _dropUnplayableH265(
    peerConnection: RTCPeerConnection
  ): Promise<void> {
    if (
      !navigator.mediaCapabilities?.decodingInfo ||
      typeof RTCRtpTransceiver === "undefined" ||
      !("setCodecPreferences" in RTCRtpTransceiver.prototype)
    ) {
      return;
    }

    const codecs = RTCRtpReceiver.getCapabilities?.("video")?.codecs;
    if (
      !codecs?.some((codec) => codec.mimeType.toLowerCase() === H265_MIME_TYPE)
    ) {
      return;
    }

    let decodingInfo: MediaCapabilitiesDecodingInfo;
    try {
      decodingInfo = await navigator.mediaCapabilities.decodingInfo(
        H265_DECODING_CONFIGURATION
      );
    } catch (err: unknown) {
      this._logEvent("H.265 decodingInfo failed", err);
      return;
    }

    this._logEvent("H.265 decodingInfo", decodingInfo);

    if (decodingInfo.supported && decodingInfo.smooth) {
      return;
    }

    const videoTransceiver = peerConnection
      .getTransceivers()
      .find((transceiver) => transceiver.receiver.track.kind === "video");
    if (!videoTransceiver) {
      return;
    }

    // The capabilities list RTX once for all codecs, without payload types to
    // tie it to H.265, and the browser only offers it for the codecs kept here
    try {
      videoTransceiver.setCodecPreferences(
        codecs.filter(
          (codec) => codec.mimeType.toLowerCase() !== H265_MIME_TYPE
        )
      );
    } catch (err: unknown) {
      // Thrown when only RTX/RED/FEC would remain, keep H.265 then
      this._logEvent("H.265 setCodecPreferences failed", err);
    }
  }

  private async _handleOfferEvent(
    peerConnection: RTCPeerConnection,
    event: WebRtcOfferEvent
  ) {
    // Ignore events of a subscription that belongs to a superseded start
    if (this._peerConnection !== peerConnection || !this.entityid) {
      return;
    }
    if (event.type === "session") {
      this._sessionId = event.session_id;
      this._candidatesList.forEach((candidate) =>
        addWebRtcCandidate(
          this._api.callWS,
          this.entityid!,
          event.session_id,
          // toJSON returns RTCIceCandidateInit
          candidate.toJSON()
        )
      );
      this._candidatesList = [];
    }
    if (event.type === "answer") {
      const iceState = peerConnection.iceConnectionState;
      if (iceState !== "connected" && iceState !== "completed") {
        this._startConnectTimeout(ICE_TIMEOUT);
      }
      this._logEvent("answer", event.answer);

      this._handleAnswer(peerConnection, event);
    }
    if (event.type === "candidate") {
      this._logEvent("remote ice candidate", event.candidate);

      try {
        // The spdMid or sdpMLineIndex is required so set sdpMid="0" if not
        // sent from the backend.
        const candidate =
          event.candidate.sdpMid || event.candidate.sdpMLineIndex != null
            ? new RTCIceCandidate(event.candidate)
            : new RTCIceCandidate({
                candidate: event.candidate.candidate,
                sdpMid: "0",
              });

        await peerConnection.addIceCandidate(candidate);
      } catch (err: any) {
        // eslint-disable-next-line no-console
        console.error(err);
      }
    }
    if (event.type === "error") {
      // Often temporary, like the backend still closing the previous session
      this._retryOrFail({ type: "start_failed", message: event.message });
    }
  }

  private _handleIceCandidate = (event: RTCPeerConnectionIceEvent) => {
    if (!this.entityid || !event.candidate?.candidate) {
      return;
    }

    this._logEvent(
      "local ice candidate",
      event.candidate?.candidate,
      event.candidate?.sdpMLineIndex
    );

    if (this._sessionId) {
      addWebRtcCandidate(
        this._api.callWS,
        this.entityid,
        this._sessionId,
        // toJSON returns RTCIceCandidateInit
        event.candidate.toJSON()
      );
    } else {
      this._candidatesList.push(event.candidate);
    }
  };

  private _addTrack = async (event: RTCTrackEvent) => {
    if (!this._remoteStream) {
      return;
    }
    // Audio is always added, even when muted, so it can be unmuted later
    this._remoteStream.addTrack(event.track);
    if (!this.hasUpdated) {
      await this.updateComplete;
    }
    this._videoEl.srcObject = this._remoteStream;
  };

  private async _handleAnswer(
    peerConnection: RTCPeerConnection,
    event: WebRtcAnswer
  ) {
    if (["stable", "closed"].includes(peerConnection.signalingState)) {
      return;
    }

    // Initiate the stream with the remote device
    const remoteDesc = new RTCSessionDescription({
      type: "answer",
      sdp: event.answer,
    });
    try {
      this._logEvent("start setRemoteDescription", remoteDesc);
      await peerConnection.setRemoteDescription(remoteDesc);
    } catch (err: any) {
      // Closing a superseded connection rejects its pending operations
      if (this._peerConnection !== peerConnection) {
        return;
      }
      this._failStart({ type: "connect_failed", message: err.message });
    }
    this._logEvent("end setRemoteDescription");
  }

  private async _getMicrophoneTrack(): Promise<MediaStreamTrack | undefined> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      return stream.getAudioTracks()[0];
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        this._microphoneDenied = true;
        return undefined;
      }
      // A missing or busy microphone should not replace the running video
      showToast(this, {
        message: this._localize(
          "ui.components.web-rtc-player.microphone_failed",
          { message: err instanceof Error ? err.message : String(err) }
        ),
      });
      return undefined;
    }
  }

  private _failStart(error: WebRtcPlayerError) {
    // The camera can reject the microphone, keep the video running without it.
    // After retries it is the connection that failed, not the microphone.
    if (
      this._localReturnAudioTrack &&
      this._microphoneConnecting &&
      this._retries === 0
    ) {
      showToast(this, {
        message: this._localize(
          "ui.components.web-rtc-player.microphone_connect_failed",
          { message: error.message ?? "" }
        ),
      });
      this._startWebRtc();
      return;
    }
    this._error = error;
    this._reconnectPoster = undefined;
    this._cleanUp();
    // Tell the camera stream this player has no video, so it can fall back
    fireEvent(this, "streams", { hasAudio: false, hasVideo: false });
  }

  private _cleanUp() {
    this._cleanUpCount++;
    this._microphoneRequest++;
    clearTimeout(this._connectTimeout);
    this._connectTimeout = undefined;
    clearTimeout(this._retryTimeout);
    this._retryTimeout = undefined;
    if (this._remoteStream) {
      this._remoteStream.getTracks().forEach((track) => {
        track.stop();
      });

      this._remoteStream = undefined;
    }
    if (
      this._localReturnAudioTrack ||
      this._microphoneConnecting ||
      this._retryMicrophoneTrack
    ) {
      this._localReturnAudioTrack?.stop();
      this._localReturnAudioTrack = undefined;
      this._retryMicrophoneTrack?.stop();
      this._retryMicrophoneTrack = undefined;
      this._microphoneConnecting = false;
      this._fireMicrophoneChanged();
    }
    const videoEl = this._videoEl;
    if (videoEl) {
      videoEl.srcObject = null;
      videoEl.removeAttribute("src");
      videoEl.load();
    }
    if (this._peerConnection) {
      this._peerConnection.close();

      this._peerConnection.onnegotiationneeded = null;
      this._peerConnection.onicecandidate = null;
      this._peerConnection.oniceconnectionstatechange = null;
      this._peerConnection.onicegatheringstatechange = null;
      this._peerConnection.ontrack = null;

      // just for debugging
      this._peerConnection.onsignalingstatechange = null;

      this._peerConnection = undefined;
      this._microphoneSender = undefined;

      this._logEvent("stopped");
      this._stopTimer();
    }
    // A rejected subscription is already handled in _startNegotiation
    this._unsub?.then(
      (unsub) => unsub(),
      () => undefined
    );
    this._unsub = undefined;
    this._sessionId = undefined;
    this._candidatesList = [];
  }

  private _loadedData() {
    const video = this._videoEl;
    const stream = video.srcObject as MediaStream;

    const data = {
      hasAudio: Boolean(stream?.getAudioTracks().length),
      hasVideo: Boolean(stream?.getVideoTracks().length),
    };

    fireEvent(this, "load");
    fireEvent(this, "streams", data);

    this._logEvent("loadedData", data);
    this._stopTimer();
    this._retries = 0;
    this._hasPlayed = true;

    // Without a track the microphone is still waiting for permission
    if (this._microphoneConnecting && this._localReturnAudioTrack) {
      this._microphoneConnecting = false;
      this._fireMicrophoneChanged();
    }
  }

  private _videoResized() {
    if (this._videoEl.videoWidth && this._videoEl.videoHeight) {
      this._reconnectPoster = undefined;
    }
  }

  private _startTimer() {
    if (!__DEV__) {
      return;
    }
    // eslint-disable-next-line no-console
    console.time("WebRTC");
    this._timerRunning = true;
  }

  private _stopTimer() {
    if (!__DEV__) {
      return;
    }
    this._timerRunning = false;
    // eslint-disable-next-line no-console
    console.timeEnd("WebRTC");
  }

  private _logEvent(msg: string, ...args: unknown[]) {
    if (!__DEV__) {
      return;
    }
    if (!this._timerRunning) {
      // eslint-disable-next-line no-console
      console.log("WebRTC:", msg, ...args);
      return;
    }
    // eslint-disable-next-line no-console
    console.timeLog("WebRTC", msg, ...args);
  }

  static styles = css`
    :host,
    video {
      display: block;
    }

    :host {
      position: relative;
    }

    video {
      width: 100%;
      max-height: var(--video-max-height, calc(100vh - 97px));
    }

    /* Scrolls in a player that is only as high as its picture */
    ha-alert {
      display: block;
      max-height: 100%;
      overflow: auto;
    }

    .reconnecting {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: rgba(0, 0, 0, 0.4);
      --ha-spinner-indicator-color: white;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-web-rtc-player": HaWebRtcPlayer;
  }
  interface HASSDomEvents {
    "microphone-changed": { state: WebRtcMicrophoneState };
  }
}
