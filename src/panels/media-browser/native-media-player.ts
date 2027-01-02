import type {
  MediaPlayerEntity,
  MediaPlayerItem,
} from "../../data/media-player";
import {
  MediaPlayerEntityFeature,
  NATIVE_PLAYER,
} from "../../data/media-player";
import { generateUuidV4 } from "../../common/util/uuid";
import type { ResolvedMediaSource } from "../../data/media_source";
import {
  NativeAudioClient,
  type NativeAudioBridge,
  type NativeAudioState,
} from "../../external_app/native_audio";

export class NativeMediaPlayer {
  public item?: MediaPlayerItem;

  private _client: NativeAudioClient;

  private _removed = false;

  private _error?: string;

  private _remoteControlAllowed: boolean;

  private _remoteSessionId?: string;

  private _remoteAttemptedSessionId?: string;

  private _remoteAuthorizationInProgress = false;

  constructor(
    bridge: NativeAudioBridge,
    private _onChange: () => void,
    private _onError: () => void,
    allowRemoteControl = false,
    private _onRemoteControlError: () => void = _onError
  ) {
    this._remoteControlAllowed = allowRemoteControl;
    this._client = new NativeAudioClient(bridge);
    this._client.subscribe((state) => {
      if (state.session_id !== this._remoteSessionId) {
        this._remoteSessionId = state.session_id ?? undefined;
        this._remoteAttemptedSessionId = undefined;
      }
      const errorID = state.error
        ? JSON.stringify([
            state.session_id,
            state.error.code,
            state.error.item_id,
          ])
        : undefined;
      if (errorID && errorID !== this._error) {
        this._onError();
      }
      this._error = errorID;
      this._onChange();
      this._authorizeRemoteIfAllowed();
    });
    this._run(() => this._client.refresh());
  }

  public async playItem(item: MediaPlayerItem, resolved: ResolvedMediaSource) {
    this.item = item;
    await this._client.replace([
      {
        id: generateUuidV4(),
        title: item.title,
        resource: {
          url: new URL(resolved.url, document.baseURI).href,
          mime_type: resolved.mime_type,
        },
      },
    ]);
    this._authorizeRemoteIfAllowed();
  }

  public setRemoteControlAllowed(allowed: boolean) {
    if (this._remoteControlAllowed === allowed) {
      return;
    }
    this._remoteControlAllowed = allowed;
    if (!allowed) {
      this._remoteAttemptedSessionId = undefined;
      return;
    }
    this._authorizeRemoteIfAllowed();
  }

  public play() {
    this._run(() => this._client.control("resume"));
  }

  public pause() {
    this._run(() => this._client.control("pause"));
  }

  public seek(position: number) {
    this._run(() => this._client.seek(position));
  }

  public setVolume(volume: number) {
    this._run(() => this._client.setVolume(volume));
  }

  public control(action: string) {
    const command = {
      media_play: "resume",
      media_pause: "pause",
      media_stop: "stop",
      media_next_track: "next",
      media_previous_track: "previous",
    } as const;
    if (!(action in command)) {
      this._onError();
      return;
    }
    this._run(() =>
      this._client.control(command[action as keyof typeof command])
    );
  }

  public remove() {
    this._removed = true;
    this._client.dispose();
  }

  private _run(operation: () => Promise<NativeAudioState>) {
    void (async () => {
      try {
        await operation();
      } catch {
        if (!this._removed) {
          this._onError();
        }
      }
    })();
  }

  private _authorizeRemoteIfAllowed() {
    const sessionId = this._client.state?.session_id;
    if (
      this._removed ||
      !this._remoteControlAllowed ||
      !sessionId ||
      this._remoteAuthorizationInProgress ||
      this._remoteAttemptedSessionId === sessionId
    ) {
      return;
    }
    this._remoteAttemptedSessionId = sessionId;
    this._remoteAuthorizationInProgress = true;
    void this._client
      .authorizeRemote()
      .catch(() => {
        if (
          !this._removed &&
          this._remoteControlAllowed &&
          this._client.state?.session_id === sessionId
        ) {
          this._onRemoteControlError();
        }
      })
      .finally(() => {
        this._remoteAuthorizationInProgress = false;
        if (!this._removed && this._client.state?.session_id !== sessionId) {
          this._authorizeRemoteIfAllowed();
        }
      });
  }

  public toStateObj(): MediaPlayerEntity {
    return nativeAudioStateToEntity(this._client.state);
  }
}

export const nativeAudioStateToEntity = (
  state?: NativeAudioState
): MediaPlayerEntity => {
  const now = new Date().toISOString();
  let features =
    // eslint-disable-next-line no-bitwise
    MediaPlayerEntityFeature.PLAY |
    MediaPlayerEntityFeature.PAUSE |
    MediaPlayerEntityFeature.STOP |
    MediaPlayerEntityFeature.VOLUME_SET;
  if (state?.duration !== undefined) {
    // eslint-disable-next-line no-bitwise
    features |= MediaPlayerEntityFeature.SEEK;
  }
  if (state?.can_next) {
    // eslint-disable-next-line no-bitwise
    features |= MediaPlayerEntityFeature.NEXT_TRACK;
  }
  if (state?.can_previous) {
    // eslint-disable-next-line no-bitwise
    features |= MediaPlayerEntityFeature.PREVIOUS_TRACK;
  }
  return {
    entity_id: NATIVE_PLAYER,
    state: !state?.session_id
      ? "idle"
      : state.state === "error" ||
          state.state === "resource_required" ||
          state.state === "ended"
        ? "paused"
        : state.state,
    attributes: {
      media_title: state?.current_item?.title,
      media_artist: state?.current_item?.artist,
      media_album_name: state?.current_item?.album,
      media_position: state?.position,
      media_position_updated_at: now,
      media_duration: state?.duration,
      volume_level: state?.volume,
      supported_features: state?.session_id ? features : 0,
    },
    last_changed: now,
    last_updated: now,
    context: { id: "", user_id: null, parent_id: null },
  };
};
