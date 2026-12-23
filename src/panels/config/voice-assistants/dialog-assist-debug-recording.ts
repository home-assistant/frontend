import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-form/ha-form";
import { haStyle, haStyleDialog } from "../../../resources/styles";
import { DEBUG_RECORDING_DURATIONS } from "./assist-debug-recording-controller";
import type { AssistDebugRecordingDialogParams } from "./show-dialog-assist-debug-recording";

const DEFAULT_DURATION = "30m";

@customElement("dialog-assist-debug-recording")
class DialogAssistDebugRecording extends LitElement {
  @state() private _params?: AssistDebugRecordingDialogParams;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _duration = DEFAULT_DURATION;

  @state() private _open = false;

  public showDialog(params: AssistDebugRecordingDialogParams): void {
    this._params = params;
    this._duration = DEFAULT_DURATION;
    this._open = true;
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _schema() {
    return [
      {
        name: "duration",
        required: true,
        selector: {
          select: {
            mode: "dropdown" as const,
            options: DEBUG_RECORDING_DURATIONS.map(({ key }) => ({
              value: key,
              label: this._localize(
                `ui.panel.config.voice_assistants.debug.recording.dialog.durations.${key}`
              ),
            })),
          },
        },
      },
    ] as const;
  }

  private _computeLabel = (): string =>
    this._localize(
      "ui.panel.config.voice_assistants.debug.recording.dialog.duration"
    );

  private _valueChanged(ev: CustomEvent<{ value: { duration: string } }>) {
    this._duration = ev.detail.value.duration;
  }

  private _start(): void {
    const minutes = DEBUG_RECORDING_DURATIONS.find(
      ({ key }) => key === this._duration
    )!.minutes;
    this._params!.startRecording(minutes);
    this.closeDialog();
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.voice_assistants.debug.recording.dialog.title"
        )}
        @closed=${this._dialogClosed}
      >
        <p>
          ${this._localize(
            "ui.panel.config.voice_assistants.debug.recording.dialog.description",
            { directory: this._params.directory }
          )}
        </p>
        <ha-form
          .schema=${this._schema()}
          .data=${{ duration: this._duration }}
          .computeLabel=${this._computeLabel}
          @value-changed=${this._valueChanged}
        ></ha-form>
        <ha-alert alert-type="warning">
          ${this._localize(
            "ui.panel.config.voice_assistants.debug.recording.dialog.restart_warning"
          )}
        </ha-alert>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button slot="primaryAction" @click=${this._start}>
            ${this._localize(
              "ui.panel.config.voice_assistants.debug.recording.dialog.start"
            )}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        p {
          margin-top: 0;
        }
        ha-alert {
          display: block;
          margin-top: var(--ha-space-4);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-assist-debug-recording": DialogAssistDebugRecording;
  }
}
