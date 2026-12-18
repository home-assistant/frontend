import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-duration-input";
import type { HaDurationData } from "../../../../components/ha-duration-input";
import "../../../../components/ha-select-box";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type { AutomationDisableDialogParams } from "./show-dialog-automation-disable";

type DisableChoice = "30m" | "1h" | "2h" | "4h" | "8h" | "1d" | "custom";

const PRESETS: Record<Exclude<DisableChoice, "custom">, HaDurationData> = {
  "30m": { minutes: 30 },
  "1h": { hours: 1 },
  "2h": { hours: 2 },
  "4h": { hours: 4 },
  "8h": { hours: 8 },
  "1d": { days: 1 },
};

const CUSTOM = "custom";

const CHOICES: DisableChoice[] = [
  ...(Object.keys(PRESETS) as DisableChoice[]),
  CUSTOM,
];

const hasDuration = (duration: HaDurationData) =>
  Object.values(duration).some((value) => Number(value) > 0);

@customElement("ha-dialog-automation-disable")
class DialogAutomationDisable extends DialogMixin<AutomationDisableDialogParams>(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _choice: DisableChoice = "2h";

  @state() private _custom: HaDurationData = { hours: 2 };

  @state() private _submitting = false;

  protected render() {
    if (!this.params) {
      return nothing;
    }

    const duration = this._duration;

    return html`
      <ha-dialog
        open
        header-title=${this._localize(
          "ui.panel.config.automation.editor.disable_for.title"
        )}
        header-subtitle=${this.params.name}
      >
        <ha-select-box
          .options=${CHOICES.map((value) => ({
            label: this._localize(
              `ui.panel.config.automation.editor.disable_for.presets.${value}`
            ),
            value,
          }))}
          .value=${this._choice}
          .maxColumns=${2}
          @value-changed=${this._choiceChanged}
        ></ha-select-box>
        ${
          this._choice === CUSTOM
            ? html`
                <ha-duration-input
                  class="custom"
                  enable-day
                  required
                  .label=${this._localize(
                    "ui.panel.config.automation.editor.disable_for.custom_label"
                  )}
                  .data=${this._custom}
                  @value-changed=${this._customChanged}
                ></ha-duration-input>
              `
            : nothing
        }
        <p class="secondary">
          ${this._localize(
            "ui.panel.config.automation.editor.disable_for.description"
          )}
        </p>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._disable}
            .disabled=${!hasDuration(duration) || this._submitting}
          >
            ${this._localize("ui.common.disable")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private get _duration(): HaDurationData {
    return this._choice === CUSTOM ? this._custom : PRESETS[this._choice];
  }

  private _choiceChanged(ev: CustomEvent<{ value: DisableChoice }>) {
    this._choice = ev.detail.value;
  }

  private _customChanged(
    ev: CustomEvent<{ value: HaDurationData | undefined }>
  ) {
    ev.stopPropagation();
    this._custom = ev.detail.value ?? {};
  }

  private async _disable(): Promise<void> {
    if (!this.params) {
      return;
    }
    this._submitting = true;
    try {
      await this.params.disable(this._duration);
      this.closeDialog();
    } finally {
      this._submitting = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        .custom {
          display: block;
          margin-top: var(--ha-space-4);
        }
        .secondary {
          color: var(--secondary-text-color);
          margin-bottom: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-automation-disable": DialogAutomationDisable;
  }
}
