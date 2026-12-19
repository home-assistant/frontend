import type { ContextType } from "@lit/context";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { dynamicElement } from "../../../../common/dom/dynamic-element-directive";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../../components/ha-yaml-editor";
import type { Trigger } from "../../../../data/automation";
import {
  TRIGGER_ROW_CONFIG_KEYS,
  migrateAutomationTrigger,
  pickRowConfig,
} from "../../../../data/automation";
import { triggerDescriptionsContext } from "../../../../data/context";
import type { TriggerDescription } from "../../../../data/trigger";
import { isTriggerList } from "../../../../data/trigger";
import { haStyle } from "../../../../resources/styles";
import { triggerYamlSchema } from "../automation-yaml-schema";
import "../ha-automation-editor-warning";
import "./types/ha-automation-trigger-platform";

@customElement("ha-automation-trigger-editor")
export default class HaAutomationTriggerEditor extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: triggerDescriptionsContext, subscribe: true })
  private _triggerDescriptions?: ContextType<typeof triggerDescriptionsContext>;

  @property({ attribute: false }) public trigger!: Trigger;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean, attribute: "yaml" }) public yamlMode = false;

  @property({ type: Boolean, attribute: "supported" }) public uiSupported =
    false;

  @property({ type: Boolean, attribute: "sidebar" }) public inSidebar = false;

  @property({ attribute: false }) public description?: TriggerDescription;

  @query("ha-yaml-editor") public yamlEditor?: HaYamlEditor;

  protected render() {
    const type = isTriggerList(this.trigger) ? "list" : this.trigger.trigger;

    const yamlMode = this.yamlMode || !this.uiSupported;

    return html`
      <div
        class=${classMap({
          "card-content": true,
          disabled: this.disabled,
          yaml: yamlMode,
          card: !this.inSidebar,
        })}
      >
        ${
          yamlMode
            ? html`
                ${
                  !this.uiSupported
                    ? html`
                        <ha-automation-editor-warning
                          .alertTitle=${this._localize(
                            "ui.panel.config.automation.editor.triggers.unsupported_platform",
                            { platform: type }
                          )}
                          .localize=${this._localize}
                        ></ha-automation-editor-warning>
                      `
                    : nothing
                }
                <ha-yaml-editor
                  .defaultValue=${this.trigger}
                  .yamlFieldSchema=${triggerYamlSchema(
                    this._localize,
                    this._triggerDescriptions
                  )}
                  .readOnly=${this.disabled}
                  @value-changed=${this._onYamlChange}
                ></ha-yaml-editor>
              `
            : html`
                <div @value-changed=${this._onUiChanged}>
                  ${
                    this.description
                      ? html`<ha-automation-trigger-platform
                          .trigger=${this.trigger}
                          .description=${this.description}
                          .disabled=${this.disabled}
                        ></ha-automation-trigger-platform>`
                      : dynamicElement(`ha-automation-trigger-${type}`, {
                          trigger: this.trigger,
                          disabled: this.disabled,
                        })
                  }
                </div>
              `
        }
      </div>
    `;
  }

  private _onYamlChange(ev: CustomEvent) {
    ev.stopPropagation();
    if (!ev.detail.isValid) {
      return;
    }
    fireEvent(this, this.inSidebar ? "yaml-changed" : "value-changed", {
      value: migrateAutomationTrigger(ev.detail.value),
    });
  }

  private _onUiChanged(ev: CustomEvent) {
    if (isTriggerList(this.trigger)) return;
    ev.stopPropagation();
    const value = {
      ...ev.detail.value,
      ...pickRowConfig(this.trigger, TRIGGER_ROW_CONFIG_KEYS),
    };
    fireEvent(this, "value-changed", { value });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .disabled {
          pointer-events: none;
        }

        .card-content.yaml {
          padding: 0 1px;
          border-top: 1px solid var(--divider-color);
          border-bottom: 1px solid var(--divider-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-trigger-editor": HaAutomationTriggerEditor;
  }
}
