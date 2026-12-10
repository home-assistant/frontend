import "@home-assistant/webawesome/dist/components/divider/divider";
import type { ContextType } from "@lit/context";
import { mdiHelpCircleOutline } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-select-box";
import "../../../../components/input/ha-input";
import type { HaInput } from "../../../../components/input/ha-input";
import {
  AUTOMATION_DEFAULT_MAX,
  AUTOMATION_DEFAULT_MODE,
} from "../../../../data/automation";
import { configContext } from "../../../../data/context";
import { MODES, isMaxMode } from "../../../../data/script";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import { documentationUrl } from "../../../../util/documentation-url";
import type { AutomationModeDialog } from "./show-dialog-automation-mode";

interface AutomationModeState {
  mode: (typeof MODES)[number];
  max?: number;
}

@customElement("ha-dialog-automation-mode")
class DialogAutomationMode extends DirtyStateProviderMixin<AutomationModeState>()(
  DialogMixin<AutomationModeDialog>(LitElement)
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state() private _newMode: (typeof MODES)[number] = AUTOMATION_DEFAULT_MODE;

  @state() private _newMax?: number;

  public connectedCallback(): void {
    super.connectedCallback();
    if (!this.params) {
      return;
    }
    this._newMode = this.params.config.mode || AUTOMATION_DEFAULT_MODE;
    this._newMax = isMaxMode(this._newMode)
      ? this.params.config.max || AUTOMATION_DEFAULT_MAX
      : undefined;
    this._initDirtyTracking(
      { type: "shallow" },
      { mode: this._newMode, max: this._newMax }
    );
  }

  public disconnectedCallback(): void {
    this.params?.onClose();
    super.disconnectedCallback();
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }

    const title = this._localize(
      "ui.panel.config.automation.editor.change_mode"
    );

    return html`
      <ha-dialog
        open
        header-title=${title}
        .preventScrimClose=${this.isDirtyState}
      >
        <ha-icon-button
          .label=${this._localize(
            "ui.panel.config.automation.editor.modes.learn_more"
          )}
          .path=${mdiHelpCircleOutline}
          href=${documentationUrl(this._config, "/docs/automation/modes/")}
          slot="headerActionItems"
          target="_blank"
          rel="noopener noreferrer"
        ></ha-icon-button>
        <ha-select-box
          .options=${MODES.map((mode) => ({
            label: this._localize(
              `ui.panel.config.automation.editor.modes.${mode}`
            ),
            description: this._localize(
              `ui.panel.config.automation.editor.modes.${mode}_description`
            ),
            value: mode,
          }))}
          .value=${this._newMode}
          @value-changed=${this._modeChanged}
          .maxColumns=${1}
        ></ha-select-box>

        ${
          isMaxMode(this._newMode)
            ? html`
                <div class="max-value">
                  <wa-divider></wa-divider>
                  <ha-input
                    .label=${this._localize(
                      `ui.panel.config.automation.editor.max.${this._newMode}`
                    )}
                    type="number"
                    name="max"
                    .value=${this._newMax?.toString() ?? ""}
                    @input=${this._valueChanged}
                  >
                  </ha-input>
                </div>
              `
            : nothing
        }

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
            @click=${this._save}
            .disabled=${!this.isDirtyState}
          >
            ${this._localize("ui.panel.config.automation.editor.change_mode")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _modeChanged(ev) {
    const mode = ev.detail.value;
    this._newMode = mode;
    if (!isMaxMode(mode)) {
      this._newMax = undefined;
    } else if (!this._newMax) {
      this._newMax = AUTOMATION_DEFAULT_MAX;
    }
    this._updateDirtyState({ mode: this._newMode, max: this._newMax });
  }

  private _valueChanged(ev: InputEvent) {
    ev.stopPropagation();
    const target = ev.target as HaInput;
    if (target.name === "max") {
      this._newMax = Number(target.value);
      this._updateDirtyState({ mode: this._newMode, max: this._newMax });
    }
  }

  private _save(): void {
    if (!this.params) {
      return;
    }
    this.params.updateConfig({
      ...this.params.config,
      mode: this._newMode,
      max: this._newMax,
    });
    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        .max-value {
          margin-top: var(--ha-space-3);
        }
        ha-wa-dialog ha-icon-button[slot="headerActionItems"] {
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-automation-mode": DialogAutomationMode;
  }
}
