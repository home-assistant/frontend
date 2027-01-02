import type { ContextType } from "@lit/context";
import { html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { dynamicElement } from "../../../../common/dom/dynamic-element-directive";
import { fireEvent } from "../../../../common/dom/fire_event";
import {
  ACTION_ROW_CONFIG_KEYS,
  pickRowConfig,
} from "../../../../data/automation";
import "../../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../../components/ha-yaml-editor";
import {
  COLLAPSIBLE_ACTION_ELEMENTS,
  getAutomationActionType,
} from "../../../../data/action";
import {
  conditionDescriptionsContext,
  servicesContext,
  triggerDescriptionsContext,
} from "../../../../data/context";
import { migrateAutomationAction, type Action } from "../../../../data/script";
import { actionYamlSchema } from "../automation-yaml-schema";
import "../ha-automation-editor-warning";
import { editorStyles, indentStyle } from "../styles";
import type { ActionElement } from "./ha-automation-action-row";

@customElement("ha-automation-action-editor")
export default class HaAutomationActionEditor extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services?: ContextType<typeof servicesContext>;

  @state()
  @consume({ context: triggerDescriptionsContext, subscribe: true })
  private _triggerDescriptions?: ContextType<typeof triggerDescriptionsContext>;

  @state()
  @consume({ context: conditionDescriptionsContext, subscribe: true })
  private _conditionDescriptions?: ContextType<
    typeof conditionDescriptionsContext
  >;

  @property({ attribute: false }) action!: Action;

  @property({ type: Boolean }) public disabled = false;

  @property({ attribute: false }) public yamlMode = false;

  @property({ type: Boolean }) public indent = false;

  @property({ type: Boolean, reflect: true }) public selected = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, attribute: "sidebar" }) public inSidebar = false;

  @property({ type: Boolean, attribute: "supported" }) public uiSupported =
    false;

  @query("ha-yaml-editor") public yamlEditor?: HaYamlEditor;

  @query(COLLAPSIBLE_ACTION_ELEMENTS.join(", "))
  private _collapsibleElement?: ActionElement;

  protected render() {
    const yamlMode = this.yamlMode || !this.uiSupported;
    const type = getAutomationActionType(this.action);

    return html`
      <div
        class=${classMap({
          "card-content": true,
          disabled: !this.indent && this.disabled,
          yaml: yamlMode,
          indent: this.indent,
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
                            "ui.panel.config.automation.editor.actions.unsupported_action"
                          )}
                          .localize=${this._localize}
                        ></ha-automation-editor-warning>
                      `
                    : nothing
                }
                <ha-yaml-editor
                  .defaultValue=${this.action}
                  .yamlFieldSchema=${actionYamlSchema(
                    this._localize,
                    this._services,
                    this._triggerDescriptions,
                    this._conditionDescriptions
                  )}
                  @value-changed=${this._onYamlChange}
                  .readOnly=${this.disabled}
                ></ha-yaml-editor>
              `
            : html`
                <div @value-changed=${this._onUiChanged}>
                  ${dynamicElement(`ha-automation-action-${type}`, {
                    action: this.action,
                    disabled: this.disabled,
                    narrow: this.narrow,
                    optionsInSidebar: this.indent,
                    indent: this.indent,
                    inSidebar: this.inSidebar,
                  })}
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
      value: migrateAutomationAction(ev.detail.value),
    });
  }

  private _onUiChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const value = {
      ...ev.detail.value,
      ...pickRowConfig(this.action, ACTION_ROW_CONFIG_KEYS),
    };
    fireEvent(this, "value-changed", { value });
  }

  public expandAll() {
    this._collapsibleElement?.expandAll?.();
  }

  public collapseAll() {
    this._collapsibleElement?.collapseAll?.();
  }

  static styles = [editorStyles, indentStyle];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-action-editor": HaAutomationActionEditor;
  }
}
