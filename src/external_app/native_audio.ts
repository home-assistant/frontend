import type { HomeAssistantConfig } from "../types";
import { BROWSER_PLAYER, NATIVE_PLAYER } from "../data/media-player";

export interface NativeAudioCapabilities {
  version: 1;
  queue: true;
  remote_control?: true;
  prefer_native_player?: boolean;
  allow_remote_control?: boolean;
}

export interface NativeAudioResource {
  url: string;
  mime_type: string;
  /** Unix time in seconds. Omission does not guarantee a permanent URL. */
  expires_at?: number;
}

export interface NativeAudioQueueItem {
  /** Unique queue-entry ID, not necessarily the provider's track ID. */
  id: string;
  title: string;
  artist?: string;
  album?: string;
  resource?: NativeAudioResource;
}

export interface NativeAudioState {
  session_id: string | null;
  /** Monotonic across sessions for this app process, including stopped sessions. */
  sequence: number;
  queue_revision: number;
  queue_length: number;
  current_item?: Omit<NativeAudioQueueItem, "resource">;
  state:
    | "idle"
    | "buffering"
    | "playing"
    | "paused"
    | "ended"
    | "resource_required"
    | "error";
  position: number;
  duration?: number;
  volume: number;
  can_next: boolean;
  can_previous: boolean;
  error?: {
    code: string;
    message: string;
    item_id?: string;
  };
}

interface SessionPayload {
  session_id: string;
}

interface QueueMutationPayload extends SessionPayload {
  expected_revision: number;
}

export interface NativeAudioPayloads {
  capabilities: Record<string, never>;
  state: Record<string, never>;
  authorize: Record<string, never>;
  "remote/authorize": Record<string, never>;
  "remote/revoke": Record<string, never>;
  "queue/get": SessionPayload;
  "queue/replace": {
    items: NativeAudioQueueItem[];
    start_id?: string;
    autoplay?: boolean;
  };
  "queue/append": QueueMutationPayload & { items: NativeAudioQueueItem[] };
  "queue/remove": QueueMutationPayload & { ids: string[] };
  "queue/reorder": QueueMutationPayload & { ids: string[] };
  "queue/resource": QueueMutationPayload & {
    item_id: string;
    resource: NativeAudioResource;
  };
  select: SessionPayload & { item_id: string };
  pause: SessionPayload;
  resume: SessionPayload;
  stop: SessionPayload;
  next: SessionPayload;
  previous: SessionPayload;
  seek: SessionPayload & { position: number };
  volume: SessionPayload & { volume: number };
}

export type NativeAudioStateCommand = Exclude<
  keyof NativeAudioPayloads,
  "capabilities" | "queue/get"
>;

export type NativeAudioResponses = Record<
  NativeAudioStateCommand,
  NativeAudioState
> & {
  capabilities: NativeAudioCapabilities;
  "queue/get": {
    session_id: string;
    revision: number;
    items: Omit<NativeAudioQueueItem, "resource">[];
    current_id: string | null;
  };
};

/** Injected by Companion in each document; does not replace browser audio APIs. */
export interface NativeAudioBridge {
  request<Command extends keyof NativeAudioPayloads>(
    command: Command,
    payload: NativeAudioPayloads[Command]
  ): Promise<NativeAudioResponses[Command]>;
  subscribe(listener: (state: NativeAudioState) => void): () => void;
}

declare global {
  interface Window {
    companionAudio?: NativeAudioBridge;
  }
}

export const supportsNativeAudio = (auth: HomeAssistantConfig["auth"]) =>
  auth.external?.config.nativeAudio?.version === 1 &&
  auth.external.config.nativeAudio.queue === true &&
  !!window.companionAudio;

export const prefersNativeAudio = (auth: HomeAssistantConfig["auth"]) =>
  supportsNativeAudio(auth) &&
  auth.external?.config.nativeAudio?.prefer_native_player === true;

export const allowsHomeAssistantPlaybackControl = (
  auth: HomeAssistantConfig["auth"]
) =>
  supportsNativeAudio(auth) &&
  auth.external?.config.nativeAudio?.allow_remote_control === true;

export const localMediaPlayerForPreference = (
  nativeAudioAvailable: boolean,
  preferNativePlayer: boolean
) =>
  nativeAudioAvailable && preferNativePlayer ? NATIVE_PLAYER : BROWSER_PLAYER;

export class NativeAudioClient {
  private _state?: NativeAudioState;

  private _listeners = new Set<(state: NativeAudioState) => void>();

  private _unsubscribe: () => void;

  private _disposed = false;

  constructor(private _bridge: NativeAudioBridge) {
    this._unsubscribe = _bridge.subscribe((state) => this._acceptState(state));
  }

  public get state(): NativeAudioState | undefined {
    return this._state;
  }

  public subscribe(listener: (state: NativeAudioState) => void): () => void {
    this._listeners.add(listener);
    if (this._state) {
      listener(this._state);
    }
    return () => this._listeners.delete(listener);
  }

  public refresh() {
    return this._update("state", {});
  }

  public authorize() {
    return this._update("authorize", {});
  }

  public authorizeRemote() {
    this._session();
    return this._update("remote/authorize", {});
  }

  public revokeRemote() {
    return this._update("remote/revoke", {});
  }

  public replace(
    items: NativeAudioQueueItem[],
    startId?: string,
    autoplay = true
  ) {
    return this._update("queue/replace", {
      items,
      start_id: startId,
      autoplay,
    });
  }

  public append(items: NativeAudioQueueItem[]) {
    return this._update("queue/append", { ...this._mutation(), items });
  }

  public remove(ids: string[]) {
    return this._update("queue/remove", { ...this._mutation(), ids });
  }

  public reorder(ids: string[]) {
    return this._update("queue/reorder", { ...this._mutation(), ids });
  }

  public updateResource(itemId: string, resource: NativeAudioResource) {
    return this._update("queue/resource", {
      ...this._mutation(),
      item_id: itemId,
      resource,
    });
  }

  public select(itemId: string) {
    return this._update("select", {
      ...this._session(),
      item_id: itemId,
    });
  }

  public control(command: "pause" | "resume" | "stop" | "next" | "previous") {
    return this._update(command, this._session());
  }

  public seek(position: number) {
    return this._update("seek", { ...this._session(), position });
  }

  public setVolume(volume: number) {
    return this._update("volume", { ...this._session(), volume });
  }

  public dispose() {
    this._disposed = true;
    this._unsubscribe();
    this._listeners.clear();
  }

  private _session(): SessionPayload {
    if (!this._state?.session_id) {
      throw new Error("No native audio session");
    }
    return { session_id: this._state.session_id };
  }

  private _mutation(): QueueMutationPayload {
    return {
      ...this._session(),
      expected_revision: this._state!.queue_revision,
    };
  }

  private async _update<Command extends NativeAudioStateCommand>(
    command: Command,
    payload: NativeAudioPayloads[Command]
  ): Promise<NativeAudioState> {
    if (this._disposed) {
      throw new Error("Native audio client is disposed");
    }
    const state = await this._bridge.request(command, payload);
    this._acceptState(state);
    return state;
  }

  private _acceptState(state: NativeAudioState) {
    if (
      this._disposed ||
      (this._state && state.sequence <= this._state.sequence)
    ) {
      return;
    }
    this._state = state;
    this._listeners.forEach((listener) => listener(state));
  }
}
