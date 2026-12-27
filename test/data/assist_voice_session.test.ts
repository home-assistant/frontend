import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PipelineRunEvent } from "../../src/data/assist_pipeline";
import {
  AssistVoiceSession,
  type AssistVoiceTurnCallbacks,
} from "../../src/data/assist_voice_session";
import type { HomeAssistantConnection } from "../../src/types";

// The rules of a voice turn depend on the order of events from three sources:
// the pipeline run, the audio of the response and the user. These tests keep
// each order working.

const recorder = vi.hoisted(() => ({
  active: false,
  startError: undefined as string | undefined,
}));

vi.mock("../../src/util/audio-recorder", () => ({
  AudioRecorder: class {
    public sampleRate = 16000;

    public get active() {
      return recorder.active;
    }

    public async start() {
      if (recorder.startError) {
        return recorder.startError;
      }
      recorder.active = true;
      return undefined;
    }

    public stop() {
      recorder.active = false;
    }

    public close() {
      recorder.active = false;
    }
  },
}));

interface FakeRun {
  send: (event: PipelineRunEvent) => void;
  unsub: ReturnType<typeof vi.fn>;
}

const runs = vi.hoisted(() => [] as FakeRun[]);

vi.mock("../../src/data/assist_pipeline", () => ({
  runAssistPipeline: async (
    _connection: unknown,
    callback: (event: PipelineRunEvent) => void
  ) => {
    const unsub = vi.fn();
    runs.push({ send: callback, unsub });
    return unsub;
  },
}));

class FakeAudio extends EventTarget {
  public play = vi.fn();

  public pause = vi.fn();

  public removeAttribute = vi.fn();

  public ended = false;
}

let audios: FakeAudio[];

const listeningChanged = vi.fn();

const connection = {
  hassUrl: (path: string) => path,
  connection: { socket: { send: vi.fn() } },
} as unknown as HomeAssistantConnection;

const event = (type: string, data: unknown = {}) =>
  ({ type, data }) as PipelineRunEvent;

const runStart = event("run-start", {
  runner_data: { stt_binary_handler_id: 1 },
  tts_output: { url: "/audio.mp3" },
});

const intentEnd = (continueConversation: boolean) =>
  event("intent-end", {
    intent_output: { continue_conversation: continueConversation },
  });

const startTurn = async (session: AssistVoiceSession, speechOutput = true) => {
  const callbacks = {
    started: vi.fn(),
    responseStarted: vi.fn(),
    event: vi.fn(),
    ended: vi.fn(),
    playbackError: vi.fn(),
  } satisfies AssistVoiceTurnCallbacks;
  const result = await session.start(
    { connection, conversationId: null, speechOutput },
    callbacks
  );
  return { callbacks, result, run: runs[runs.length - 1] };
};

describe("AssistVoiceSession", () => {
  beforeEach(() => {
    runs.length = 0;
    audios = [];
    recorder.active = false;
    recorder.startError = undefined;
    vi.stubGlobal(
      "Audio",
      class extends FakeAudio {
        constructor() {
          super();
          audios.push(this);
        }
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the microphone error and starts no pipeline run", async () => {
    recorder.startError = "permission_denied";
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, result } = await startTurn(session);

    expect(result).toBe("permission_denied");
    expect(callbacks.started).not.toHaveBeenCalled();
    expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(false);
    expect(runs).toHaveLength(0);
  });

  it("closes the microphone once, at the first of stt-end and intent-start", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session);
    run.send(runStart);
    expect(session.listening).toBe(true);

    listeningChanged.mockClear();
    run.send(event("intent-start"));
    expect(session.listening).toBe(false);
    expect(listeningChanged).toHaveBeenCalledTimes(1);
    run.send(event("stt-end", { stt_output: { text: "hello" } }));

    expect(callbacks.responseStarted).toHaveBeenCalledTimes(1);
  });

  it("continues when the audio ends after the pipeline run", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session);
    run.send(runStart);
    run.send(intentEnd(true));
    run.send(event("run-end"));
    expect(callbacks.ended).not.toHaveBeenCalled();

    audios[0].dispatchEvent(new Event("ended"));

    expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("continues when the audio ends before the pipeline run", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session);
    run.send(runStart);
    audios[0].dispatchEvent(new Event("ended"));
    expect(callbacks.ended).not.toHaveBeenCalled();

    run.send(intentEnd(true));
    run.send(event("run-end"));

    expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("does not continue when the conversation does not continue", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session);
    run.send(runStart);
    run.send(intentEnd(false));
    run.send(event("run-end"));
    audios[0].dispatchEvent(new Event("ended"));

    expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("ends without continuing when the turn has no spoken response", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session, false);
    run.send(event("run-start", { runner_data: { stt_binary_handler_id: 1 } }));
    run.send(intentEnd(true));
    run.send(event("run-end"));

    expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each(["error", "pause"])(
    "ends without continuing when the audio stops with %s after the pipeline run",
    async (type) => {
      const session = new AssistVoiceSession(listeningChanged);
      const { callbacks, run } = await startTurn(session);
      run.send(runStart);
      run.send(intentEnd(true));
      run.send(event("run-end"));

      audios[0].dispatchEvent(new Event(type));

      expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(false);
    }
  );

  it("continues when the browser sends pause before ended", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session);
    run.send(runStart);
    run.send(intentEnd(true));
    run.send(event("run-end"));

    audios[0].ended = true;
    audios[0].dispatchEvent(new Event("pause"));
    audios[0].dispatchEvent(new Event("ended"));

    expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("ends the turn on a pipeline error", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session);
    run.send(runStart);
    run.send(event("error", { message: "failed" }));

    expect(session.listening).toBe(false);
    expect(audios[0].pause).toHaveBeenCalled();
    expect(run.unsub).toHaveBeenCalled();
    expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each([
    ["the run has no speech", ["text-delta", "audio-error", "run-end"], 0],
    ["the run fails during speech", ["tts-start", "error", "audio-error"], 0],
    ["the audio fails during speech", ["tts-start", "audio-error"], 1],
    ["the audio fails while streaming", ["stream-start", "audio-error"], 1],
    [
      "the audio fails before speech",
      ["audio-error", "stream-start", "tts-start"],
      1,
    ],
  ])("reports the audio error when %s", async (_name, steps, expected) => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session);
    run.send(runStart);
    for (const step of steps) {
      if (step === "audio-error") {
        audios[0].dispatchEvent(new Event("error"));
      } else if (step === "text-delta") {
        run.send(
          event("intent-progress", { chat_log_delta: { role: "assistant" } })
        );
      } else if (step === "stream-start") {
        run.send(event("intent-progress", { tts_start_streaming: true }));
      } else {
        run.send(event(step, { message: "failed" }));
      }
    }

    expect(callbacks.playbackError).toHaveBeenCalledTimes(expected);
  });

  it("drops the events of a turn that ended", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const { callbacks, run } = await startTurn(session);
    run.send(runStart);
    run.send(intentEnd(true));
    audios[0].dispatchEvent(new Event("ended"));

    session.end();
    expect(callbacks.ended).toHaveBeenCalledExactlyOnceWith(false);
    expect(run.unsub).toHaveBeenCalled();
    callbacks.event.mockClear();

    run.send(event("run-end"));

    expect(callbacks.event).not.toHaveBeenCalled();
    expect(callbacks.ended).toHaveBeenCalledTimes(1);
  });

  it("keeps an older turn away from the newer turn", async () => {
    const session = new AssistVoiceSession(listeningChanged);
    const first = await startTurn(session);
    first.run.send(runStart);
    first.run.send(event("stt-end", { stt_output: { text: "hello" } }));

    const second = await startTurn(session);
    second.run.send(runStart);
    expect(first.callbacks.ended).toHaveBeenCalledExactlyOnceWith(false);

    first.run.send(event("run-end"));
    first.run.send(event("error", { message: "failed" }));
    audios[0].dispatchEvent(new Event("ended"));

    expect(session.listening).toBe(true);
    expect(audios[1].pause).not.toHaveBeenCalled();
    expect(second.callbacks.ended).not.toHaveBeenCalled();
  });
});
