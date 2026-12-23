import {
  mdiMicrophoneMessage,
  mdiRayEndArrow,
  mdiRayStartArrow,
  mdiRecord,
  mdiRecordCircleOutline,
} from "@mdi/js";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import type { HassConfig, UnsubscribeFunc } from "home-assistant-js-websocket";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  formatDateTime,
  formatDateTimeWithSeconds,
} from "../../../../common/datetime/format_date_time";
import "../../../../components/ha-control-select-menu";
import type { SelectOption } from "../../../../components/ha-control-select-menu";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import type { FrontendLocaleData } from "../../../../data/translation";
import type {
  PipelineRunEvent,
  AssistRunListing,
  AssistRunRecording,
} from "../../../../data/assist_pipeline";
import {
  getAssistPipelineRun,
  listAssistPipelineRuns,
} from "../../../../data/assist_pipeline";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
} from "../../../../data/context";
import { showAlertDialog } from "../../../../dialogs/generic/show-dialog-box";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConnection,
  HomeAssistantInternationalization,
  Route,
} from "../../../../types";
import { AssistDebugRecordingController } from "../assist-debug-recording-controller";
import { showAssistDebugRecordingDialog } from "../show-dialog-assist-debug-recording";
import "./assist-render-pipeline-events";
import type { ChatLog } from "../../../../data/chat_log";
import { subscribeChatLog } from "../../../../data/chat_log";

@customElement("assist-pipeline-debug")
export class AssistPipelineDebug extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public pipelineId!: string;

  @state() private _runId?: string;

  @state() private _runs?: AssistRunListing[];

  @state() private _recordings: AssistRunRecording[] = [];

  @state() private _events?: PipelineRunEvent[];

  @state() private _chatLog?: ChatLog;

  private _debugRecording = new AssistDebugRecordingController(
    this,
    () => this._api.callWS
  );

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _config!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  private _unsubRefreshEventsID?: number;

  private _unsubChatLogUpdates?: Promise<UnsubscribeFunc>;

  protected render() {
    return html`<hass-subpage
      .narrow=${this.narrow}
      back-path="/config/voice-assistants/debug"
      .header=${this._i18n.localize(
        "ui.panel.config.voice_assistants.debug.header"
      )}
    >
      ${this._renderRecordingButton()}
      <ha-icon-button
        .path=${mdiMicrophoneMessage}
        .label=${this._i18n.localize(
          "ui.panel.config.voice_assistants.debug.start_debug_run"
        )}
        href="/config/voice-assistants/debug?pipeline=${this.pipelineId}"
        slot="toolbar-icon"
      ></ha-icon-button>
      <div class="toolbar">
        ${
          this._runs?.length
            ? html`
                <ha-icon-button
                  .disabled=${
                    this._runs[this._runs.length - 1].pipeline_run_id ===
                    this._runId
                  }
                  .label=${this._i18n.localize(
                    "ui.panel.config.voice_assistants.debug.older_run"
                  )}
                  @click=${this._pickOlderRun}
                  .path=${mdiRayEndArrow}
                ></ha-icon-button>
                <ha-control-select-menu
                  .label=${this._i18n.localize(
                    "ui.panel.config.voice_assistants.debug.run"
                  )}
                  hide-label
                  show-arrow
                  .value=${this._runId}
                  .options=${this._runOptions(
                    this._runs,
                    this._i18n.locale,
                    this._config
                  )}
                  @wa-select=${this._pickRun}
                ></ha-control-select-menu>
                <ha-icon-button
                  .disabled=${this._runs[0].pipeline_run_id === this._runId}
                  .label=${this._i18n.localize(
                    "ui.panel.config.voice_assistants.debug.newer_run"
                  )}
                  @click=${this._pickNewerRun}
                  .path=${mdiRayStartArrow}
                ></ha-icon-button>
              `
            : ""
        }
      </div>
      ${
        this._runs?.length === 0
          ? html`<div class="container">
              ${this._i18n.localize(
                "ui.panel.config.voice_assistants.debug.no_runs_found"
              )}
            </div>`
          : ""
      }
      <div class="content">
        ${
          this._events
            ? html`<assist-render-pipeline-events
                .events=${this._events}
                .chatLog=${this._chatLog}
                .pipelineId=${this.pipelineId}
                .runId=${this._runId}
                .recordings=${this._recordings}
              ></assist-render-pipeline-events>`
            : ""
        }
      </div>
    </hass-subpage>`;
  }

  private _renderRecordingButton() {
    if (!this._debugRecording.state) {
      return nothing;
    }
    const recording = this._debugRecording;
    const expires = recording.expiresAt(this.pipelineId);
    const isRecording = recording.isRecording(this.pipelineId);
    let label: string;
    if (recording.configuredInYaml) {
      label = this._i18n.localize(
        "ui.panel.config.voice_assistants.debug.recording.yaml"
      );
    } else if (expires) {
      label = this._i18n.localize(
        "ui.panel.config.voice_assistants.debug.recording.stop",
        {
          time: formatDateTime(expires, this._i18n.locale, this._config),
        }
      );
    } else {
      label = this._i18n.localize(
        "ui.panel.config.voice_assistants.debug.recording.start"
      );
    }
    return html`<ha-icon-button
      slot="toolbar-icon"
      class=${isRecording ? "recording" : ""}
      .path=${isRecording ? mdiRecord : mdiRecordCircleOutline}
      .label=${label}
      .disabled=${recording.configuredInYaml}
      @click=${this._toggleRecording}
    ></ha-icon-button>`;
  }

  private async _toggleRecording() {
    if (this._debugRecording.isRecording(this.pipelineId)) {
      await this._changeRecording(() =>
        this._debugRecording.stop(this.pipelineId)
      );
      return;
    }
    showAssistDebugRecordingDialog(this, {
      startRecording: (minutes) =>
        this._changeRecording(() =>
          this._debugRecording.start(this.pipelineId, minutes)
        ),
    });
  }

  private async _changeRecording(change: () => Promise<void>) {
    try {
      await change();
    } catch {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.voice_assistants.debug.recording.error"
        ),
      });
    }
  }

  protected willUpdate(changedProperties: PropertyValues) {
    let clearRefresh = false;

    if (changedProperties.has("pipelineId")) {
      this._fetchRuns();
      clearRefresh = true;
    }
    if (changedProperties.has("_runId")) {
      if (this._unsubChatLogUpdates) {
        this._unsubChatLogUpdates.then((unsub) => unsub());
        this._unsubChatLogUpdates = undefined;
      }
      this._fetchEvents();
      clearRefresh = true;
    }
    if (clearRefresh && this._unsubRefreshEventsID) {
      clearTimeout(this._unsubRefreshEventsID);
      this._unsubRefreshEventsID = undefined;
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._debugRecording.refresh();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._unsubRefreshEventsID) {
      clearTimeout(this._unsubRefreshEventsID);
      this._unsubRefreshEventsID = undefined;
    }
    if (this._unsubChatLogUpdates) {
      this._unsubChatLogUpdates.then((unsub) => unsub());
      this._unsubChatLogUpdates = undefined;
    }
  }

  private async _fetchRuns() {
    if (!this.pipelineId) {
      this._runs = undefined;
      return;
    }
    try {
      this._runs = (
        await listAssistPipelineRuns(this._api.callWS, this.pipelineId)
      ).pipeline_runs.reverse();
    } catch (e: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.voice_assistants.debug.error.fetch_runs"
        ),
        text: e.message,
      });
      return;
    }
    if (!this._runs.length) {
      return;
    }
    if (
      !this._runId ||
      !this._runs.find((run) => run.pipeline_run_id === this._runId)
    ) {
      this._runId = this._runs[0].pipeline_run_id;
      this._fetchEvents();
    }
  }

  private async _fetchEvents() {
    if (!this._runId) {
      this._events = undefined;
      return;
    }
    try {
      const run = await getAssistPipelineRun(
        this._api.callWS,
        this.pipelineId,
        this._runId
      );
      this._events = run.events;
      this._recordings = run.recordings;
    } catch (e: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.voice_assistants.debug.error.fetch_events"
        ),
        text: e.message,
      });
      return;
    }
    if (!this._events!.length) {
      return;
    }
    if (!this._unsubChatLogUpdates && this._events[0].type === "run-start") {
      this._unsubChatLogUpdates = subscribeChatLog(
        this._connection.connection,
        this._events[0].data.conversation_id,
        (chatLog) => {
          if (chatLog) {
            this._chatLog = chatLog;
          } else {
            this._unsubChatLogUpdates?.then((unsub) => unsub());
            this._unsubChatLogUpdates = undefined;
          }
        }
      );
      this._unsubChatLogUpdates.catch(() => {
        this._unsubChatLogUpdates = undefined;
      });
    }
    if (
      // If the last event is not a finish run event, the run is still ongoing.
      // Refresh events automatically.
      !["run-end", "error"].includes(this._events[this._events.length - 1].type)
    ) {
      this._unsubRefreshEventsID = window.setTimeout(() => {
        this._fetchEvents();
      }, 2000);
    }
  }

  private _pickOlderRun() {
    const curIndex = this._runs!.findIndex(
      (run) => run.pipeline_run_id === this._runId
    );
    this._runId = this._runs![curIndex + 1].pipeline_run_id;
  }

  private _pickNewerRun() {
    const curIndex = this._runs!.findIndex(
      (run) => run.pipeline_run_id === this._runId
    );
    this._runId = this._runs![curIndex - 1].pipeline_run_id;
  }

  private _runOptions = memoizeOne(
    (
      runs: AssistRunListing[],
      locale: FrontendLocaleData,
      config: HassConfig
    ): SelectOption[] =>
      runs.map((run) => ({
        value: run.pipeline_run_id,
        label: formatDateTimeWithSeconds(
          new Date(run.timestamp),
          locale,
          config
        ),
      }))
  );

  private _pickRun(ev: HaDropdownSelectEvent) {
    const runId = ev.detail.item?.value;
    if (runId) {
      this._runId = runId;
    }
  }

  static styles = [
    haStyle,
    css`
      ha-icon-button.recording {
        color: var(--error-color);
      }
      .toolbar {
        display: flex;
        align-items: center;
        justify-content: center;
        height: var(--header-height);
        color: var(--app-header-text-color, white);
        border-bottom: var(--app-header-border-bottom, none);
        box-sizing: border-box;
      }
      .toolbar ha-control-select-menu {
        min-width: min(
          240px,
          calc(100% - 2 * var(--ha-icon-button-size, 48px))
        );
        --control-select-menu-height: 40px;
      }
      .content {
        padding: 24px 0 32px;
        max-width: var(--ha-content-width-narrow);
        margin: 0 auto;
        direction: ltr;
      }
      .container {
        padding: 16px;
      }
      assist-render-pipeline-run {
        padding-top: 16px;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "assist-pipeline-debug": AssistPipelineDebug;
  }
}
