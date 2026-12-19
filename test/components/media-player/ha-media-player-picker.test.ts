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

describe("media player picker", () => {
  it("hides remote players when only the local Companion output should be shown", () => {
    expect(getRemoteMediaPlayers([remotePlayer], {}, true)).toEqual([]);
    expect(getRemoteMediaPlayers([remotePlayer], {}, false)).toEqual([
      remotePlayer,
    ]);
  });
});
