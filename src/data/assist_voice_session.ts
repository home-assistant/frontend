import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { HomeAssistantConnection } from "../types";
import { AudioRecorder, type MicrophoneError } from "../util/audio-recorder";
import { runAssistPipeline, type PipelineRunEvent } from "./assist_pipeline";

export interface AssistVoiceTurnOptions {
  connection: HomeAssistantConnection;
  pipeline?: string;
  conversationId: string | null;
  // The pipeline run ends with a spoken response
  speechOutput: boolean;
}

export interface AssistVoiceTurnCallbacks {
  // The microphone is open and the pipeline run starts
  started: () => void;
  // The microphone closed because the response starts
  responseStarted: () => void;
  // An event of the pipeline run
  event: (event: PipelineRunEvent) => void;
  // The turn is over. Every turn gets this once, and no other callback follows.
  ended: (continueConversation: boolean) => void;
  playbackError: () => void;
}

interface VoiceTurn {
  connection: HomeAssistantConnection;
  callbacks: AssistVoiceTurnCallbacks;
  unsub?: UnsubscribeFunc;
  audio?: HTMLAudioElement;
  binaryHandlerId?: number;
  // Audio recorded before the pipeline run has a binary handler
  audioBuffer?: Int16Array[];
  responseStarted: boolean;
  speechStarted: boolean;
  audioFailed: boolean;
  runEnded: boolean;
  audioEnded: boolean;
  continueConversation: boolean;
}

/**
 * Runs voice turns with an Assist pipeline. It owns the microphone, the audio
 * of the spoken response and the pipeline run.
 *
 * - One turn is current. Events of every other turn are dropped.
 * - `start()` and `end()` end the current turn.
 * - A microphone error and an error of the pipeline run end the turn.
 * - The microphone closes at the first of `stt-end` and `intent-start`. A
 *   conversation entity that handles audio can send `stt-end` late or never.
 * - A turn with a spoken response ends when both the audio and the pipeline
 *   run have ended. The audio can end first.
 * - An audio error is reported only when the response has speech. The audio
 *   can fail before the speech starts.
 */
export class AssistVoiceSession {
  private _recorder?: AudioRecorder;

  private _turn?: VoiceTurn;

  private _listeningChanged: () => void;

  constructor(listeningChanged: () => void) {
    this._listeningChanged = listeningChanged;
  }

  public get listening(): boolean {
    return !!this._recorder?.active;
  }

  public async start(
    options: AssistVoiceTurnOptions,
    callbacks: AssistVoiceTurnCallbacks
  ): Promise<MicrophoneError | undefined> {
    this.end();
    const turn: VoiceTurn = {
      connection: options.connection,
      callbacks,
      audioBuffer: [],
      responseStarted: false,
      speechStarted: false,
      audioFailed: false,
      runEnded: false,
      audioEnded: false,
      continueConversation: false,
    };
    this._turn = turn;

    if (!this._recorder) {
      this._recorder = new AudioRecorder((chunk) => {
        const current = this._turn;
        if (current?.audioBuffer) {
          current.audioBuffer.push(chunk);
        } else if (current) {
          this._sendAudioChunk(current, chunk);
        }
      });
    }
    const recorder = this._recorder;
    const microphoneError = await recorder.start();

    if (turn !== this._turn) {
      // The turn ended while the microphone opened
      if (recorder !== this._recorder) {
        recorder.close();
      } else if (!this._turn) {
        this._closeMicrophone();
      }
      return undefined;
    }
    if (microphoneError) {
      this._endTurn(turn);
      return microphoneError;
    }
    this._listeningChanged();
    callbacks.started();

    try {
      const unsub = await runAssistPipeline(
        options.connection.connection,
        (event) => this._handleEvent(turn, event),
        {
          start_stage: "stt",
          end_stage: options.speechOutput ? "tts" : "intent",
          input: { sample_rate: recorder.sampleRate! },
          pipeline: options.pipeline,
          conversation_id: options.conversationId,
        }
      );
      if (turn === this._turn) {
        turn.unsub = unsub;
      } else {
        unsub();
      }
    } catch (err) {
      this._endTurn(turn);
      throw err;
    }
    return undefined;
  }

  /** Close the microphone. The pipeline run continues with the recorded audio. */
  public stopListening(): void {
    const turn = this._turn;
    this._closeMicrophone();
    if (!turn) {
      return;
    }
    if (turn.binaryHandlerId !== undefined) {
      for (const chunk of turn.audioBuffer ?? []) {
        this._sendAudioChunk(turn, chunk);
      }
      // An empty chunk tells the pipeline run that the audio is complete
      this._sendAudioChunk(turn, new Int16Array());
      turn.binaryHandlerId = undefined;
    }
    turn.audioBuffer = undefined;
  }

  /** End the current turn. */
  public end(): void {
    if (this._turn) {
      this._endTurn(this._turn);
    }
  }

  /** End the current turn and release the microphone. */
  public close(): void {
    this.end();
    this._recorder?.close();
    this._recorder = undefined;
  }

  private _handleEvent(turn: VoiceTurn, event: PipelineRunEvent): void {
    if (turn !== this._turn) {
      return;
    }
    turn.callbacks.event(event);

    if (
      !turn.speechStarted &&
      (event.type === "tts-start" ||
        (event.type === "intent-progress" && event.data.tts_start_streaming))
    ) {
      turn.speechStarted = true;
      if (turn.audioFailed) {
        turn.callbacks.playbackError();
      }
    }

    if (event.type === "run-start") {
      turn.binaryHandlerId =
        event.data.runner_data.stt_binary_handler_id ?? undefined;
      if (event.data.tts_output) {
        this._playAudio(turn, event.data.tts_output.url);
      }
    } else if (event.type === "stt-start") {
      for (const chunk of turn.audioBuffer ?? []) {
        this._sendAudioChunk(turn, chunk);
      }
      turn.audioBuffer = undefined;
    } else if (event.type === "stt-end" || event.type === "intent-start") {
      if (!turn.responseStarted) {
        turn.responseStarted = true;
        turn.binaryHandlerId = undefined;
        turn.audioBuffer = undefined;
        this._closeMicrophone();
        turn.callbacks.responseStarted();
      }
    } else if (event.type === "intent-end") {
      turn.continueConversation =
        event.data.intent_output.continue_conversation;
    } else if (event.type === "run-end") {
      turn.runEnded = true;
      turn.binaryHandlerId = undefined;
      turn.unsub?.();
      turn.unsub = undefined;
      this._endTurnIfDone(turn);
    } else if (event.type === "error") {
      this._endTurn(turn);
    }
  }

  private _endTurnIfDone(turn: VoiceTurn): void {
    // Wait for both the pipeline run and the audio of the response
    if (turn.runEnded && !turn.audio) {
      // Only a spoken response that played to its end starts a new turn
      this._endTurn(turn, turn.audioEnded && turn.continueConversation);
    }
  }

  private _endTurn(turn: VoiceTurn, continueConversation = false): void {
    if (turn !== this._turn) {
      return;
    }
    this._turn = undefined;
    turn.unsub?.();
    this._unloadAudio(turn);
    this._closeMicrophone();
    turn.callbacks.ended(continueConversation);
  }

  private _closeMicrophone(): void {
    if (this._recorder?.active) {
      this._recorder.stop();
      this._listeningChanged();
    }
  }

  private _playAudio(turn: VoiceTurn, url: string): void {
    const audio = new Audio(turn.connection.hassUrl(url));
    turn.audio = audio;
    audio.play();
    const stopped = (playedToEnd: boolean) => {
      if (turn !== this._turn || turn.audio !== audio) {
        return;
      }
      turn.audioEnded = playedToEnd;
      this._unloadAudio(turn);
      this._endTurnIfDone(turn);
    };
    audio.addEventListener("ended", () => stopped(true));
    // The browser also sends pause just before ended
    audio.addEventListener("pause", () => {
      if (!audio.ended) {
        stopped(false);
      }
    });
    audio.addEventListener("canplaythrough", () => turn.audio?.play());
    audio.addEventListener("error", () => {
      if (turn === this._turn && turn.audio === audio) {
        turn.audioFailed = true;
        if (turn.speechStarted) {
          turn.callbacks.playbackError();
        }
        stopped(false);
      }
    });
  }

  private _unloadAudio(turn: VoiceTurn): void {
    const audio = turn.audio;
    if (!audio) {
      return;
    }
    turn.audio = undefined;
    audio.pause();
    audio.removeAttribute("src");
  }

  private _sendAudioChunk(turn: VoiceTurn, chunk: Int16Array): void {
    if (turn.binaryHandlerId === undefined) {
      return;
    }
    const socket = turn.connection.connection.socket!;
    socket.binaryType = "arraybuffer";
    // Turn into 8 bit so we can prefix our handler ID.
    const data = new Uint8Array(1 + chunk.length * 2);
    data[0] = turn.binaryHandlerId;
    data.set(new Uint8Array(chunk.buffer), 1);
    socket.send(data);
  }
}
