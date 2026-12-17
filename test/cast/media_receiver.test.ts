import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const handlers: Record<string, (arg: unknown) => void> = {};
  const sent: Record<string, unknown>[] = [];
  const on = (name: string) => (_type: string, cb: (arg: unknown) => void) => {
    handlers[name] = cb;
  };
  const castContext = {
    addCustomMessageListener: on("message"),
    sendCustomMessage: (_ns: string, _id: string, msg: never) => sent.push(msg),
    getPlayerManager: () => ({
      getPlayerState: () => "IDLE",
      stop: vi.fn(),
      addEventListener: on("status"),
      setMessageInterceptor: on("load"),
    }),
    start: vi.fn(),
    stop: vi.fn(),
  };
  return { handlers, sent, castContext };
});

vi.mock("../../cast/src/receiver/cast_context", () => ({
  castContext: h.castContext,
}));

const pcs: FakePeerConnection[] = [];

class FakePeerConnection {
  close = vi.fn();
  addTransceiver = vi.fn();
  createOffer = async () => ({ sdp: "sdp" });
  setLocalDescription = async () => undefined;
  setRemoteDescription = vi.fn(async () => undefined);
  addIceCandidate = vi.fn(async () => undefined);
  constructor() {
    pcs.push(this);
  }
}

const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const MIN = 60_000;

const message = (type: string, session_id: string, extra = {}) =>
  h.handlers.message({ senderId: "tv", data: { type, session_id, ...extra } });
const start = async (id: string) => {
  message("start", id);
  await advance(0);
};
const failed = () =>
  h.sent
    .filter((m) => m.type === "failed")
    .map((m) => `${m.reason}@${m.session_id}`);
const status = (playerState: string) =>
  h.handlers.status({ mediaStatus: { playerState } });

describe("media receiver", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal("RTCPeerConnection", FakePeerConnection);
    vi.stubGlobal("MediaStream", vi.fn());
    document.body.innerHTML = "<cast-media-player></cast-media-player>";
    h.sent.length = 0;
    pcs.length = 0;
    h.castContext.stop.mockClear();
    vi.resetModules();
    await import("../../cast/src/media/entrypoint");
  });

  it("fails a session that never plays after 20 s", async () => {
    await start("a");
    await advance(19_999);
    expect(failed()).toEqual([]);
    await advance(1);
    expect(failed()).toEqual(["timeout@a"]);
    expect(document.querySelector("video")).toBeNull();
  });

  it("gives a replacing start its own 20 s", async () => {
    await start("a");
    await advance(15_000);
    await start("b");
    await advance(15_000);
    expect(failed()).toEqual([]);
    await advance(5_000);
    expect(failed()).toEqual(["timeout@b"]);
  });

  it("ends a session on LOAD and tells core once", async () => {
    await start("a");
    h.handlers.load({ media: {} });
    h.handlers.load({ media: {} });
    expect(failed()).toEqual(["media_loaded@a"]);
    expect(document.querySelector("video")).toBeNull();
  });

  it("closes an idle receiver after 5 minutes", async () => {
    await advance(5 * MIN);
    expect(h.castContext.stop).toHaveBeenCalledOnce();
  });

  it("closes paused media after 20 minutes, never while playing", async () => {
    status("PLAYING");
    await advance(60 * MIN);
    status("PAUSED");
    await advance(19 * MIN);
    status("PAUSED");
    await advance(MIN - 1);
    expect(h.castContext.stop).not.toHaveBeenCalled();
    await advance(1);
    expect(h.castContext.stop).toHaveBeenCalledOnce();
  });

  it("stays open while a camera plays", async () => {
    await start("a");
    document.querySelector("video")!.dispatchEvent(new Event("loadeddata"));
    await advance(60 * MIN);
    expect(h.castContext.stop).not.toHaveBeenCalled();
    expect(failed()).toEqual([]);
  });

  it("pauses and plays the video of the current session only", async () => {
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, "pause")
      .mockImplementation(() => undefined);
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue();
    await start("a");
    message("pause", "other");
    message("play", "other");
    expect(pause).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    message("pause", "a");
    message("play", "a");
    expect(pause).toHaveBeenCalledOnce();
    expect(play).toHaveBeenCalledOnce();
  });

  it("closes a paused camera after 20 minutes, not a resumed one", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(
      () => undefined
    );
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    await start("a");
    document.querySelector("video")!.dispatchEvent(new Event("loadeddata"));
    message("pause", "a");
    await advance(19 * MIN);
    message("play", "a");
    await advance(60 * MIN);
    expect(h.castContext.stop).not.toHaveBeenCalled();
    message("pause", "a");
    await advance(20 * MIN);
    expect(h.castContext.stop).toHaveBeenCalledOnce();
  });

  it("applies a candidate that arrives before the answer after it", async () => {
    await start("a");
    const { setRemoteDescription, addIceCandidate } = pcs[0];
    message("candidate", "a", { candidate: { candidate: "c1", sdpMid: "0" } });
    expect(addIceCandidate).not.toHaveBeenCalled();
    message("answer", "a", { answer: "sdp" });
    await advance(0);
    expect(addIceCandidate).toHaveBeenCalledOnce();
    expect(setRemoteDescription.mock.invocationCallOrder[0]).toBeLessThan(
      addIceCandidate.mock.invocationCallOrder[0]
    );
    message("candidate", "a", { candidate: { candidate: "c2", sdpMid: "0" } });
    expect(addIceCandidate).toHaveBeenCalledTimes(2);
  });
});
