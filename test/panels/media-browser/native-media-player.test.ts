import { describe, expect, it, vi } from "vitest";
import { supportsFeature } from "../../../src/common/entity/supports-feature";
import {
  MediaPlayerEntityFeature,
  NATIVE_PLAYER,
} from "../../../src/data/media-player";
import type {
  NativeAudioBridge,
  NativeAudioState,
} from "../../../src/external_app/native_audio";
import {
  NativeMediaPlayer,
  nativeAudioStateToEntity,
} from "../../../src/panels/media-browser/native-media-player";

const state: NativeAudioState = {
  session_id: "session-a",
  sequence: 1,
  queue_revision: 1,
  queue_length: 2,
  current_item: { id: "a", title: "Track A", artist: "Artist" },
  state: "playing",
  position: 15,
  volume: 0.8,
  can_next: true,
  can_previous: false,
};

describe("Native media player", () => {
  it("maps live playback without inventing seek support", () => {
    const entity = nativeAudioStateToEntity(state);
    expect(entity.entity_id).toBe(NATIVE_PLAYER);
    expect(entity.state).toBe("playing");
    expect(entity.attributes.media_title).toBe("Track A");
    expect(entity.attributes.media_artist).toBe("Artist");
    expect(supportsFeature(entity, MediaPlayerEntityFeature.SEEK)).toBe(false);
    expect(supportsFeature(entity, MediaPlayerEntityFeature.NEXT_TRACK)).toBe(
      true
    );
    const finite = nativeAudioStateToEntity({ ...state, duration: 60 });
    expect(supportsFeature(finite, MediaPlayerEntityFeature.SEEK)).toBe(true);
  });

  it("surfaces missing-resource errors once and detaches without stopping playback", async () => {
    let emit!: (value: NativeAudioState) => void;
    const unsubscribe = vi.fn();
    const bridge: NativeAudioBridge = {
      request: async () => {
        throw new Error("Missing mock response");
      },
      subscribe: (listener) => {
        emit = listener;
        return unsubscribe;
      },
    };
    const request = vi.spyOn(bridge, "request").mockResolvedValue(state);
    const onError = vi.fn();
    const player = new NativeMediaPlayer(bridge, vi.fn(), onError);
    await vi.waitFor(() => expect(player.toStateObj().state).toBe("playing"));
    emit({
      ...state,
      sequence: 2,
      state: "resource_required",
      error: {
        code: "resource_required",
        message: "Refresh resource",
        item_id: "a",
      },
    });
    emit({
      ...state,
      sequence: 3,
      state: "resource_required",
      error: {
        code: "resource_required",
        message: "Refresh resource",
        item_id: "a",
      },
    });
    expect(onError).toHaveBeenCalledOnce();
    expect(player.toStateObj().state).toBe("paused");
    emit({
      ...state,
      sequence: 4,
      state: "resource_required",
      error: {
        code: "resource_required",
        message: "Refresh resource",
        item_id: "b",
      },
    });
    expect(onError).toHaveBeenCalledTimes(2);
    player.remove();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledExactlyOnceWith("state", {});
  });

  it("requests HA control only after the setting is enabled", async () => {
    const bridge: NativeAudioBridge = {
      request: async () => {
        throw new Error("Missing mock response");
      },
      subscribe: () => () => undefined,
    };
    const request = vi.spyOn(bridge, "request").mockResolvedValue(state);
    const player = new NativeMediaPlayer(bridge, vi.fn(), vi.fn());
    await vi.waitFor(() => expect(player.toStateObj().state).toBe("playing"));
    expect(request).not.toHaveBeenCalledWith("remote/authorize", {});

    player.setRemoteControlAllowed(true);
    await vi.waitFor(() =>
      expect(request).toHaveBeenCalledWith("remote/authorize", {})
    );
    player.remove();
  });

  it("reauthorizes HA control when the native session changes", async () => {
    let emit!: (value: NativeAudioState) => void;
    const bridge: NativeAudioBridge = {
      request: async () => {
        throw new Error("Missing mock response");
      },
      subscribe: (listener) => {
        emit = listener;
        return () => undefined;
      },
    };
    const request = vi.spyOn(bridge, "request").mockResolvedValue(state);
    const player = new NativeMediaPlayer(bridge, vi.fn(), vi.fn(), true);

    await vi.waitFor(() =>
      expect(
        request.mock.calls.filter(([command]) => command === "remote/authorize")
      ).toHaveLength(1)
    );
    emit({ ...state, session_id: "session-b", sequence: 2 });
    await vi.waitFor(() =>
      expect(
        request.mock.calls.filter(([command]) => command === "remote/authorize")
      ).toHaveLength(2)
    );

    player.remove();
  });
});
