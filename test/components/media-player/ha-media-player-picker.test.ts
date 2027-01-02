import { describe, expect, it } from "vitest";
import { getRemoteMediaPlayers } from "../../../src/components/media-player/ha-media-player-picker";
import type { MediaPlayerEntity } from "../../../src/data/media-player";
import { MediaPlayerEntityFeature } from "../../../src/data/media-player";

const remotePlayer = {
  entity_id: "media_player.iphone_native_audio",
  state: "playing",
  attributes: {
    supported_features: MediaPlayerEntityFeature.BROWSE_MEDIA,
  },
} as MediaPlayerEntity;

const nativeRemotePlayer = {
  ...remotePlayer,
  entity_id: "media_player.this_phone_native_audio",
  attributes: {
    ...remotePlayer.attributes,
    session_id: "phone-session",
    native_audio_state: "playing",
  },
} as MediaPlayerEntity;

const anotherNativePlayer = {
  ...nativeRemotePlayer,
  entity_id: "media_player.another_phone_native_audio",
  attributes: {
    ...nativeRemotePlayer.attributes,
    session_id: "another-session",
  },
} as MediaPlayerEntity;

describe("media player picker", () => {
  it("hides only the native player for this Companion session", () => {
    expect(
      getRemoteMediaPlayers(
        [nativeRemotePlayer, anotherNativePlayer, remotePlayer],
        {},
        "phone-session"
      )
    ).toEqual([anotherNativePlayer, remotePlayer]);
  });

  it("keeps all remote players when there is no native Companion session", () => {
    expect(
      getRemoteMediaPlayers([nativeRemotePlayer, remotePlayer], {}, undefined)
    ).toEqual([nativeRemotePlayer, remotePlayer]);
  });
});
