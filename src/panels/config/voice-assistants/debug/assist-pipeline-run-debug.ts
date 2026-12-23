import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { extractSearchParam } from "../../../../common/url/search-params";
import "../../../../components/ha-assist-pipeline-picker";
import "../../../../components/ha-button";
import "../../../../components/ha-checkbox";
import type { HaCheckbox } from "../../../../components/ha-checkbox";
import "../../../../components/ha-secure-connection-alert";
import "../../../../components/input/ha-input";
import type { HaInput } from "../../../../components/input/ha-input";
import type {
  AssistRunRecording,
  PipelineRun,
  PipelineRunOptions,
} from "../../../../data/assist_pipeline";
import {
  getAssistPipelineRun,
  listAssistPipelineRuns,
  runDebugAssistPipeline,
} from "../../../../data/assist_pipeline";
import { apiContext, connectionContext } from "../../../../data/context";
import {
  showAlertDialog,
  showPromptDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConnection,
} from "../../../../types";
import { AudioRecorder } from "../../../../util/audio-recorder";
import { fileDownload } from "../../../../util/file_download";
import "./assist-render-pipeline-run";
import type { ChatLog } from "../../../../data/chat_log";
import { subscribeChatLog } from "../../../../data/chat_log";

@customElement("assist-pipeline-run-debug")
export class AssistPipelineRunDebug extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _pipelineRuns: PipelineRun[] = [];

  // Recordings of finished runs, by the start time of the run
  @state() private _runRecordings: Record<
    number,
    { runId: string; recordings: AssistRunRecording[] }
  > = {};

  private _recordingFetches = new Set<number>();

  @query("#continue-conversation")
  private _continueConversationCheckbox!: HaCheckbox;

  @query("#continue-conversation-text")
  private _continueConversationTextField?: HaInput;

  private _audioBuffer?: Int16Array[];

  @state() private _finished = false;

  @state() private _pipelineId?: string =
    extractSearchParam("pipeline") || undefined;

  @state() private _chatLog?: ChatLog;

  private _chatLogSubscription: {
    conversationId: string;
    unsub: Promise<UnsubscribeFunc>;
  } | null = null;

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/config/voice-assistants/assistants"
        .header=${this._localize(
          "ui.panel.config.voice_assistants.debug.pipeline.header"
        )}
      >
        ${
          this._pipelineRuns.length > 0
            ? html`
                <ha-button
                  slot="toolbar-icon"
                  @click=${this._clearConversation}
                  .disabled=${!this._finished}
                  appearance="plain"
                >
                  ${this._localize("ui.common.clear")}
                </ha-button>
                <ha-button
                  appearance="plain"
                  slot="toolbar-icon"
                  @click=${this._downloadConversation}
                >
                  ${this._localize("ui.common.download")}
                </ha-button>
              `
            : ""
        }

        <div class="content">
          <div class="start-row">
            ${
              this._pipelineRuns.length === 0
                ? html`
                    <ha-assist-pipeline-picker
                      .value=${this._pipelineId}
                      @value-changed=${this._pipelinePicked}
                    ></ha-assist-pipeline-picker>
                    ${
                      !window.isSecureContext
                        ? html`<ha-secure-connection-alert
                            feature="microphone"
                          ></ha-secure-connection-alert>`
                        : nothing
                    }
                    <div class="start-buttons">
                      <ha-button
                        appearance="filled"
                        @click=${this._runTextPipeline}
                      >
                        ${this._localize(
                          "ui.panel.config.voice_assistants.debug.pipeline.run_text_pipeline"
                        )}
                      </ha-button>
                      <ha-button
                        appearance="filled"
                        @click=${this._runAudioPipeline}
                        .disabled=${
                          !window.isSecureContext || !("AudioContext" in window)
                        }
                      >
                        ${this._localize(
                          "ui.panel.config.voice_assistants.debug.pipeline.run_audio_pipeline"
                        )}
                      </ha-button>
                      <ha-button
                        appearance="filled"
                        @click=${this._runAudioWakeWordPipeline}
                        .disabled=${
                          !window.isSecureContext || !("AudioContext" in window)
                        }
                      >
                        ${this._localize(
                          "ui.panel.config.voice_assistants.debug.pipeline.run_audio_with_wake"
                        )}
                      </ha-button>
                    </div>
                  `
                : this._pipelineRuns[0].init_options!.start_stage === "intent"
                  ? html`
                      <ha-input
                        id="continue-conversation-text"
                        .label=${this._localize(
                          "ui.panel.config.voice_assistants.debug.pipeline.response"
                        )}
                        .disabled=${!this._finished}
                        @keydown=${this._handleContinueKeyDown}
                      ></ha-input>
                      <ha-button
                        @click=${this._runTextPipeline}
                        .disabled=${!this._finished}
                      >
                        ${this._localize(
                          "ui.panel.config.voice_assistants.debug.pipeline.send"
                        )}
                      </ha-button>
                    `
                  : this._finished
                    ? this._pipelineRuns[0].init_options!.start_stage ===
                      "wake_word"
                      ? html`
                          <ha-button
                            appearance="filled"
                            @click=${this._runAudioWakeWordPipeline}
                          >
                            ${this._localize(
                              "ui.panel.config.voice_assistants.debug.pipeline.continue_listening"
                            )}
                          </ha-button>
                        `
                      : html`<ha-button
                          appearance="filled"
                          @click=${this._runAudioPipeline}
                        >
                          ${this._localize(
                            "ui.panel.config.voice_assistants.debug.pipeline.continue_talking"
                          )}
                        </ha-button>`
                    : html`
                        <ha-checkbox id="continue-conversation" checked>
                          ${this._localize(
                            "ui.panel.config.voice_assistants.debug.pipeline.continue_conversation"
                          )}
                        </ha-checkbox>
                      `
            }
          </div>

          ${this._pipelineRuns.map((run) =>
            run === null
              ? ""
              : html`
                  <assist-render-pipeline-run
                    .pipelineRun=${run}
                    .chatLog=${this._chatLog}
                    .pipelineId=${
                      this._runRecordings[run.started.getTime()]
                        ? run.run.pipeline
                        : undefined
                    }
                    .runId=${this._runRecordings[run.started.getTime()]?.runId}
                    .recordings=${
                      this._runRecordings[run.started.getTime()]?.recordings ??
                      []
                    }
                  ></assist-render-pipeline-run>
                `
          )}
        </div>
      </hass-subpage>
    `;
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._chatLogSubscription) {
      this._chatLogSubscription.unsub.then((unsub) => unsub());
      this._chatLogSubscription = null;
    }
  }

  private get conversationId(): string | null {
    return this._pipelineRuns.length === 0
      ? null
      : this._pipelineRuns[0].intent?.intent_output?.conversation_id || null;
  }

  private async _runTextPipeline() {
    const textfield = this._continueConversationTextField;

    let text: string | null;

    if (textfield) {
      text = textfield.value ?? null;
    } else {
      text = await showPromptDialog(this, {
        title: this._localize(
          "ui.panel.config.voice_assistants.debug.pipeline.input_text"
        ),
        confirmText: this._localize(
          "ui.panel.config.voice_assistants.debug.pipeline.run"
        ),
      });
    }

    if (!text) {
      return;
    }

    await this._doRunPipeline(
      (run) => {
        if (["done", "error"].includes(run.stage)) {
          this._finished = true;
          if (textfield) {
            textfield.value = "";
          }
        }
      },
      {
        start_stage: "intent",
        end_stage: "intent",
        input: { text },
      }
    );
  }

  private async _startRecorder(audioRecorder: AudioRecorder) {
    const microphoneError = await audioRecorder.start();

    if (!microphoneError) {
      return true;
    }

    this._audioBuffer = undefined;
    this._finished = true;
    showAlertDialog(this, {
      text: this._localize(
        `ui.dialogs.voice_command.microphone_${microphoneError}`
      ),
    });

    return false;
  }

  private async _runAudioWakeWordPipeline() {
    const audioRecorder = new AudioRecorder((data) => {
      if (this._audioBuffer) {
        this._audioBuffer.push(data);
      } else {
        this._sendAudioChunk(data);
      }
    });

    this._audioBuffer = [];

    if (!(await this._startRecorder(audioRecorder))) {
      return;
    }

    let run: PipelineRun | undefined;

    let stopRecording: (() => void) | undefined = () => {
      stopRecording = undefined;
      audioRecorder.close();
      // We're currently STTing, so finish audio
      if (run?.stage === "stt" && run.stt!.done === false) {
        if (this._audioBuffer) {
          for (const chunk of this._audioBuffer) {
            this._sendAudioChunk(chunk);
          }
        }
        // Send empty message to indicate we're done streaming.
        this._sendAudioChunk(new Int16Array());
      }
      this._audioBuffer = undefined;
    };

    await this._doRunPipeline(
      (updatedRun) => {
        run = updatedRun;

        // When we start wake work stage, the WS has a binary handler
        if (updatedRun.stage === "wake_word" && this._audioBuffer) {
          // Send the buffer over the WS to the Wake Word / STT engine.
          for (const buffer of this._audioBuffer) {
            this._sendAudioChunk(buffer);
          }
          this._audioBuffer = undefined;
        }

        // Stop recording if the server is done with STT stage
        if (
          !["ready", "wake_word", "stt"].includes(updatedRun.stage) &&
          stopRecording
        ) {
          stopRecording();
        }

        // Play audio when we're done.
        if (updatedRun.stage === "done" && !updatedRun.error) {
          const url = this._connection.hassUrl(updatedRun.tts!.tts_output!.url);
          const audio = new Audio(url);
          audio.addEventListener("ended", () => {
            if (
              this.isConnected &&
              this._continueConversationCheckbox.checked
            ) {
              this._runAudioWakeWordPipeline();
            } else {
              this._finished = true;
            }
          });
          audio.play();
        } else if (
          (updatedRun.stage === "done" && updatedRun.error) ||
          updatedRun.stage === "error"
        ) {
          this._finished = true;
        }
      },
      {
        start_stage: "wake_word",
        end_stage: "tts",
        input: {
          sample_rate: audioRecorder.sampleRate!,
        },
      }
    );
  }

  private async _runAudioPipeline() {
    const audioRecorder = new AudioRecorder((data) => {
      if (this._audioBuffer) {
        this._audioBuffer.push(data);
      } else {
        this._sendAudioChunk(data);
      }
    });

    this._audioBuffer = [];

    if (!(await this._startRecorder(audioRecorder))) {
      return;
    }

    let run: PipelineRun | undefined;

    let stopRecording: (() => void) | undefined = () => {
      stopRecording = undefined;
      audioRecorder.close();
      // We're currently STTing, so finish audio
      if (run?.stage === "stt" && run.stt!.done === false) {
        if (this._audioBuffer) {
          for (const chunk of this._audioBuffer) {
            this._sendAudioChunk(chunk);
          }
        }
        // Send empty message to indicate we're done streaming.
        this._sendAudioChunk(new Int16Array());
      }
      this._audioBuffer = undefined;
    };

    await this._doRunPipeline(
      (updatedRun) => {
        run = updatedRun;

        // When we start STT stage, the WS has a binary handler
        if (updatedRun.stage === "stt" && this._audioBuffer) {
          // Send the buffer over the WS to the STT engine.
          for (const buffer of this._audioBuffer) {
            this._sendAudioChunk(buffer);
          }
          this._audioBuffer = undefined;
        }

        // Stop recording if the server is done with STT stage
        if (!["ready", "stt"].includes(updatedRun.stage) && stopRecording) {
          stopRecording();
        }

        // Play audio when we're done.
        if (updatedRun.stage === "done") {
          const url = this._connection.hassUrl(updatedRun.tts!.tts_output!.url);
          const audio = new Audio(url);
          audio.addEventListener("ended", () => {
            if (
              this.isConnected &&
              this._continueConversationCheckbox.checked
            ) {
              this._runAudioPipeline();
            } else {
              this._finished = true;
            }
          });
          audio.play();
        } else if (updatedRun.stage === "error") {
          this._finished = true;
        }
      },
      {
        start_stage: "stt",
        end_stage: "tts",
        input: {
          sample_rate: audioRecorder.sampleRate!,
        },
      }
    );
  }

  private async _doRunPipeline(
    callback: (event: PipelineRun) => void,
    options: PipelineRunOptions
  ) {
    this._finished = false;
    let added = false;
    try {
      await runDebugAssistPipeline(
        this._connection.connection,
        (updatedRun) => {
          if (added) {
            this._pipelineRuns = [updatedRun, ...this._pipelineRuns.slice(1)];
          } else {
            this._pipelineRuns = [updatedRun, ...this._pipelineRuns];
            added = true;
          }
          callback(updatedRun);

          if (updatedRun.finished) {
            this._fetchRecordings(updatedRun);
          }

          const conversationId = this.conversationId;
          if (
            !this._chatLog &&
            conversationId &&
            (!this._chatLogSubscription ||
              this._chatLogSubscription.conversationId !== conversationId)
          ) {
            if (this._chatLogSubscription) {
              this._chatLogSubscription.unsub.then((unsub) => unsub());
            }
            this._chatLogSubscription = {
              conversationId,
              unsub: subscribeChatLog(
                this._connection.connection,
                conversationId,
                (chatLog) => {
                  if (chatLog) {
                    this._chatLog = chatLog;
                  } else {
                    this._chatLogSubscription?.unsub.then((unsub) => unsub());
                    this._chatLogSubscription = null;
                  }
                }
              ),
            };
            this._chatLogSubscription.unsub.catch(() => {
              this._chatLogSubscription = null;
            });
          }
        },
        {
          ...options,
          pipeline: this._pipelineId,
          conversation_id: this.conversationId,
        }
      );
    } catch (err: any) {
      await showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.voice_assistants.debug.pipeline.error_starting"
        ),
        text: err.message || err,
      });
    }
  }

  private _sendAudioChunk(chunk: Int16Array) {
    this._connection.connection.socket!.binaryType = "arraybuffer";
    // Turn into 8 bit so we can prefix our handler ID.
    const data = new Uint8Array(1 + chunk.length * 2);
    data[0] = this._pipelineRuns[0].run.runner_data.stt_binary_handler_id!;
    data.set(new Uint8Array(chunk.buffer), 1);

    this._connection.connection.socket!.send(data);
  }

  private _handleContinueKeyDown(ev) {
    if (ev.key === "Enter") {
      this._runTextPipeline();
    }
  }

  private async _fetchRecordings(run: PipelineRun) {
    const key = run.started.getTime();
    if (this._recordingFetches.has(key)) {
      return;
    }
    this._recordingFetches.add(key);
    try {
      // The run that just finished is the newest one of its pipeline
      const runs = (
        await listAssistPipelineRuns(this._api.callWS, run.run.pipeline)
      ).pipeline_runs;
      const runId = runs[runs.length - 1].pipeline_run_id;
      const { recordings } = await getAssistPipelineRun(
        this._api.callWS,
        run.run.pipeline,
        runId
      );
      this._runRecordings = {
        ...this._runRecordings,
        [key]: { runId, recordings },
      };
    } catch {
      // Without the run details there is nothing to play back
    }
  }

  private _clearConversation() {
    this._pipelineRuns = [];
    this._runRecordings = {};
    this._recordingFetches.clear();
  }

  private _downloadConversation() {
    fileDownload(
      `data:text/plain;charset=utf-8,${encodeURIComponent(
        JSON.stringify(this._pipelineRuns, null, 2)
      )}`,
      `conversation.json`
    );
  }

  private _pipelinePicked(ev) {
    this._pipelineId = ev.detail.value;
  }

  static styles = [
    haStyle,
    css`
      .content {
        padding: 24px 0 32px;
        max-width: var(--ha-content-width-narrow);
        margin: 0 auto;
        direction: ltr;
      }
      .start-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: var(--ha-space-2);
        align-items: center;
        justify-content: center;
      }
      .start-row {
        display: flex;
        justify-content: space-around;
        align-items: center;
        flex-wrap: wrap;
        margin: 0 16px 16px;
        direction: var(--direction);
      }
      ha-assist-pipeline-picker {
        display: block;
        width: 100%;
        margin-bottom: 16px;
      }
      ha-secure-connection-alert {
        width: 100%;
        margin-bottom: 16px;
      }
      .start-row ha-input {
        flex: 1;
      }
      assist-render-pipeline-run {
        padding-top: 16px;
      }
      assist-render-pipeline-run + assist-render-pipeline-run {
        border-top: 1px solid var(--divider-color);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "assist-pipeline-run-debug": AssistPipelineRunDebug;
  }
}
