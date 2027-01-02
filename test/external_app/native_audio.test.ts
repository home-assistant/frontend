import { describe, expect, it, vi } from "vitest";
import {
  localMediaPlayerForPreference,
  NativeAudioClient,
  allowsHomeAssistantPlaybackControl,
  prefersNativeAudio,
  type NativeAudioBridge,
  type NativeAudioState,
} from "../../src/external_app/native_audio";
import type { HomeAssistantConfig } from "../../src/types";

const state = (
  sequence: number,
  sessionId = "session-a",
  queueRevision = 1
): NativeAudioState => ({
  session_id: sessionId,
  sequence,
  queue_revision: queueRevision,
  queue_length: 1,
  current_item: { id: "a", title: "Track A" },
  state: "playing",
  position: 0,
  volume: 0.8,
  can_next: false,
  can_previous: false,
});

const setup = () => {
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
  const request = vi.spyOn(bridge, "request");
  const client = new NativeAudioClient(bridge);
  return { client, request, emit, unsubscribe };
};

describe("Native audio player preference", () => {
  it("defaults to browser playback and prefers native only when enabled and available", () => {
    expect(localMediaPlayerForPreference(true, false)).toBe("browser");
    expect(localMediaPlayerForPreference(true, true)).toBe("native");
    expect(localMediaPlayerForPreference(false, true)).toBe("browser");
  });

  it("uses the Companion preference only when the native player is available", () => {
    const auth = {
      external: {
        config: {
          nativeAudio: {
            version: 1,
            queue: true,
            prefer_native_player: true,
          },
        },
      },
    } as HomeAssistantConfig["auth"];
    const previousBridge = window.companionAudio;
    window.companionAudio = { request: vi.fn(), subscribe: vi.fn() };
    try {
      expect(prefersNativeAudio(auth)).toBe(true);
      expect(
        prefersNativeAudio({
          external: {
            config: {
              nativeAudio: {
                version: 1,
                queue: true,
                prefer_native_player: false,
              },
            },
          },
        } as HomeAssistantConfig["auth"])
      ).toBe(false);
      window.companionAudio = undefined;
      expect(prefersNativeAudio(auth)).toBe(false);
    } finally {
      window.companionAudio = previousBridge;
    }
  });

  it("allows HA control only when Companion enables it and the bridge is available", () => {
    const auth = {
      external: {
        config: {
          nativeAudio: {
            version: 1,
            queue: true,
            allow_remote_control: true,
          },
        },
      },
    } as HomeAssistantConfig["auth"];
    const previousBridge = window.companionAudio;
    window.companionAudio = { request: vi.fn(), subscribe: vi.fn() };
    try {
      expect(allowsHomeAssistantPlaybackControl(auth)).toBe(true);
      window.companionAudio = undefined;
      expect(allowsHomeAssistantPlaybackControl(auth)).toBe(false);
    } finally {
      window.companionAudio = previousBridge;
    }
  });
});

describe("NativeAudioClient", () => {
  it("requests explicit server authorization and propagates unsupported-server failures", async () => {
    const { client, request, emit } = setup();
    expect(() => client.authorizeRemote()).toThrow("No native audio session");
    emit(state(1));
    const failure = {
      code: "unknown_command",
      message: "Server does not support native audio",
    };
    request.mockRejectedValueOnce(failure);
    await expect(client.authorizeRemote()).rejects.toBe(failure);
    expect(request).toHaveBeenLastCalledWith("remote/authorize", {});
    request.mockResolvedValueOnce(state(2));
    await client.revokeRemote();
    expect(request).toHaveBeenLastCalledWith("remote/revoke", {});
    client.dispose();
  });

  it("does not restore an old session when its request completes late", async () => {
    const { client, request, emit } = setup();
    let resolve!: (value: NativeAudioState) => void;
    request.mockImplementationOnce(
      () =>
        new Promise<NativeAudioState>((done) => {
          resolve = done;
        })
    );
    const pending = client.refresh();
    emit(state(3, "session-b"));
    resolve(state(2));
    await pending;
    expect(client.state?.session_id).toBe("session-b");
    emit(state(1));
    expect(client.state?.sequence).toBe(3);
    client.dispose();
  });

  it("uses the latest queue revision and propagates stale-writer errors", async () => {
    const { client, request, emit } = setup();
    emit(state(1));
    emit(state(2, "session-a", 7));
    const failure = { code: "stale_queue", message: "Refresh the queue" };
    request.mockRejectedValueOnce(failure);
    await expect(client.remove(["a"])).rejects.toBe(failure);
    expect(request).toHaveBeenLastCalledWith("queue/remove", {
      session_id: "session-a",
      expected_revision: 7,
      ids: ["a"],
    });
    expect(client.state?.queue_revision).toBe(7);
    client.dispose();
  });

  it("stops observing without stopping native playback", async () => {
    const { client, request, emit, unsubscribe } = setup();
    const observer = vi.fn();
    client.subscribe(observer);
    emit(state(1));
    client.dispose();
    emit(state(2));
    expect(observer).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
    await expect(client.refresh()).rejects.toThrow("disposed");
  });

  it("submits a thousand logical entries without resolving their media", async () => {
    const { client, request } = setup();
    const items = Array.from({ length: 1000 }, (_, index) => ({
      id: String(index),
      title: `Track ${index}`,
    }));
    request.mockResolvedValueOnce(state(1));
    await client.replace(items, "500");
    expect(request).toHaveBeenCalledExactlyOnceWith("queue/replace", {
      items,
      start_id: "500",
      autoplay: true,
    });
    expect(client.state?.session_id).toBe("session-a");
    client.dispose();
  });
});
