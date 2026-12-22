import type { TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type {
  AssistRunRecording,
  PipelineRun,
  PipelineRunEvent,
} from "../../../../data/assist_pipeline";
import { processEvent } from "../../../../data/assist_pipeline";
import "./assist-render-pipeline-run";
import type { ChatLog } from "../../../../data/chat_log";

@customElement("assist-render-pipeline-events")
export class AssistPipelineEvents extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public events!: PipelineRunEvent[];

  @property({ attribute: false }) public chatLog?: ChatLog;

  @property({ attribute: false }) public pipelineId?: string;

  @property({ attribute: false }) public runId?: string;

  @property({ attribute: false })
  public recordings: AssistRunRecording[] = [];

  private _processEvents = memoizeOne(
    (events: PipelineRunEvent[]): PipelineRun | undefined => {
      let run: PipelineRun | undefined;
      events.forEach((event) => {
        run = processEvent(run, event);
      });
      return run;
    }
  );

  protected render(): TemplateResult {
    const run = this._processEvents(this.events);
    if (!run) {
      if (this.events.length) {
        return html`<ha-alert alert-type="error"
            >${this._localize(
              "ui.panel.config.voice_assistants.debug.error.showing_run"
            )}</ha-alert
          >
          <ha-card>
            <ha-expansion-panel>
              <span slot="header"
                >${this._localize(
                  "ui.panel.config.voice_assistants.debug.raw"
                )}</span
              >
              <pre>${JSON.stringify(this.events, null, 2)}</pre>
            </ha-expansion-panel>
          </ha-card>`;
      }
      return html`<ha-alert alert-type="warning"
        >${this._localize(
          "ui.panel.config.voice_assistants.debug.no_events"
        )}</ha-alert
      >`;
    }
    return html`
      <assist-render-pipeline-run
        .pipelineRun=${run}
        .chatLog=${this.chatLog}
        .pipelineId=${this.pipelineId}
        .runId=${this.runId}
        .recordings=${this.recordings}
      ></assist-render-pipeline-run>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "assist-render-pipeline-events": AssistPipelineEvents;
  }
}
