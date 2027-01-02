import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiCommentEditOutline,
  mdiDelete,
  mdiPlayCircleOutline,
  mdiPlaylistEdit,
  mdiPlusCircleMultipleOutline,
  mdiRename,
  mdiStopCircleOutline,
} from "@mdi/js";
import type { PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { keyed } from "lit/directives/keyed";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";

import { fireEvent } from "../../../../common/dom/fire_event";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../../components/ha-yaml-editor";
import type { OptionSidebarConfig } from "../../../../data/automation";
import { getRowNote } from "../../../../data/automation";
import { isMac } from "../../../../util/is_mac";
import "../ha-automation-note";
import { overflowStyles, sidebarEditorStyles } from "../styles";
import { getUiSupportWarnings, isConfigObject } from "../ui-support";
import "./ha-automation-sidebar-card";
import { renderCtrlOrCmd } from "../../../../common/keyboard/ctrl-or-cmd";

@customElement("ha-automation-sidebar-option")
export default class HaAutomationSidebarOption extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public config!: OptionSidebarConfig;

  @property({ type: Boolean, attribute: "wide" }) public isWide = false;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, attribute: "yaml-mode" }) public yamlMode = false;

  @property({ attribute: "sidebar-key" })
  public sidebarKey?: string;

  @state() private _warnings?: string[];

  @query(".sidebar-editor")
  public editor?: HaYamlEditor;

  protected willUpdate(changedProperties: PropertyValues<this>) {
    if (!changedProperties.has("config")) {
      return;
    }
    this._warnings = undefined;
    this.yamlMode = !!this.config.yamlMode;
    if (this.yamlMode && this.config.config.option) {
      this.editor?.setValue(this.config.config.option);
      this._warnings = this._checkUiSupport(this.config.config.option);
    }
  }

  protected render() {
    const disabled = this.disabled;

    const note = getRowNote(this.config.note);

    const subtitle = this._localize(
      "ui.panel.config.automation.editor.actions.type.choose.label"
    );

    const title = this._localize(
      `ui.panel.config.automation.editor.actions.type.choose.${this.config.defaultOption ? "default_" : ""}option_label`
    );

    const description = this._localize(
      `ui.panel.config.automation.editor.actions.type.choose.${this.config.defaultOption ? "default_" : ""}option_description`
    );

    const alias = this.config.config.option?.alias;
    const optionDisabled = this.config.config.option?.enabled === false;
    const subtitleText = alias
      ? this._localize("ui.panel.config.automation.editor.sidebar_subtitle", {
          name: title,
          type: subtitle,
        })
      : subtitle;

    return html`<ha-automation-sidebar-card
      .isWide=${this.isWide}
      .narrow=${this.narrow}
      .warnings=${this._warnings}
      @wa-select=${this._handleDropdownSelect}
    >
      <span slot="title">${alias || title}</span>
      <span slot="subtitle"
        >${subtitleText}${
          optionDisabled
            ? ` (${this._localize(
                "ui.panel.config.automation.editor.actions.disabled"
              )})`
            : nothing
        }</span
      >
      ${
        this.config.defaultOption
          ? html`<span slot="overflow-menu"></span>`
          : html`
              <ha-dropdown-item
                slot="menu-items"
                value="rename"
                .disabled=${!!disabled}
              >
                <ha-svg-icon slot="icon" .path=${mdiRename}></ha-svg-icon>
                <div class="overflow-label">
                  ${this._localize(
                    "ui.panel.config.automation.editor.triggers.rename"
                  )}
                  <span
                    class="shortcut-placeholder ${isMac ? "mac" : ""}"
                  ></span>
                </div>
              </ha-dropdown-item>
              <ha-dropdown-item
                slot="menu-items"
                value="edit_note"
                .disabled=${!!disabled}
              >
                <ha-svg-icon
                  slot="icon"
                  .path=${mdiCommentEditOutline}
                ></ha-svg-icon>
                <div class="overflow-label">
                  ${this._localize(
                    `ui.panel.config.automation.editor.note.${this.config.note ? "edit" : "add"}`
                  )}
                  <span
                    class="shortcut-placeholder ${isMac ? "mac" : ""}"
                  ></span>
                </div>
              </ha-dropdown-item>

              <ha-dropdown-item
                slot="menu-items"
                value="duplicate"
                .disabled=${this.disabled}
              >
                <ha-svg-icon
                  slot="icon"
                  .path=${mdiPlusCircleMultipleOutline}
                ></ha-svg-icon>
                <div class="overflow-label">
                  ${this._localize(
                    "ui.panel.config.automation.editor.actions.duplicate"
                  )}
                  <span
                    class="shortcut-placeholder ${isMac ? "mac" : ""}"
                  ></span>
                </div>
              </ha-dropdown-item>
              <ha-dropdown-item
                slot="menu-items"
                value="toggle_yaml_mode"
                .disabled=${!this.canToggleYamlMode}
              >
                <ha-svg-icon slot="icon" .path=${mdiPlaylistEdit}></ha-svg-icon>
                <div class="overflow-label">
                  ${this._localize(
                    `ui.panel.config.automation.editor.edit_${!this.yamlMode ? "yaml" : "ui"}`
                  )}
                  ${
                    !this.narrow
                      ? html`<span class="shortcut">
                          <span>${renderCtrlOrCmd(this._localize)}</span>
                          <span>+</span>
                          <span>Shift</span>
                          <span>+</span>
                          <span>Y</span>
                        </span>`
                      : nothing
                  }
                </div>
              </ha-dropdown-item>
              <wa-divider slot="menu-items"></wa-divider>
              <ha-dropdown-item
                slot="menu-items"
                value="disable"
                .disabled=${this.disabled}
              >
                <ha-svg-icon
                  slot="icon"
                  .path=${
                    optionDisabled ? mdiPlayCircleOutline : mdiStopCircleOutline
                  }
                ></ha-svg-icon>
                <div class="overflow-label">
                  ${this._localize(
                    `ui.panel.config.automation.editor.actions.${optionDisabled ? "enable" : "disable"}`
                  )}
                  <span
                    class="shortcut-placeholder ${isMac ? "mac" : ""}"
                  ></span>
                </div>
              </ha-dropdown-item>
              <ha-dropdown-item
                slot="menu-items"
                value="delete"
                .disabled=${this.disabled}
                variant="danger"
              >
                <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
                <div class="overflow-label">
                  ${this._localize(
                    "ui.panel.config.automation.editor.actions.type.choose.remove_option"
                  )}
                  ${
                    !this.narrow
                      ? html`<span class="shortcut">
                          <span>${renderCtrlOrCmd(this._localize)}</span>
                          <span>+</span>
                          <span
                            >${this._localize(
                              "ui.panel.config.automation.editor.del"
                            )}</span
                          >
                        </span>`
                      : nothing
                  }
                </div>
              </ha-dropdown-item>
            `
      }
      ${
        this.yamlMode && this.config.config.option
          ? keyed(
              this.sidebarKey,
              html`<ha-yaml-editor
                class="sidebar-editor"
                .defaultValue=${this.config.config.option}
                .readOnly=${this.disabled}
                @value-changed=${this._yamlChanged}
              ></ha-yaml-editor>`
            )
          : html`<div class="description">${description}</div>`
      }
      ${
        !this.config.defaultOption && note && !this.yamlMode
          ? html`<ha-automation-note
              @edit-note=${this.config.editNote}
              .note=${note}
            ></ha-automation-note>`
          : nothing
      }
    </ha-automation-sidebar-card>`;
  }

  private _yamlChanged(ev: CustomEvent) {
    ev.stopPropagation();
    if (!ev.detail.isValid) {
      return;
    }
    this.config.save(ev.detail.value);
    this._warnings = this._checkUiSupport(ev.detail.value);
  }

  private _checkUiSupport(option: unknown): string[] | undefined {
    if (!isConfigObject(option)) {
      return undefined;
    }
    return getUiSupportWarnings(
      this._localize,
      "ha-automation-option-row",
      option
    );
  }

  public get canToggleYamlMode(): boolean {
    // The default branch has no option to show in YAML
    return !this.config.defaultOption && !this._warnings;
  }

  public toggleYamlMode() {
    if (!this.canToggleYamlMode) {
      return;
    }
    fireEvent(this, "toggle-yaml-mode", { yamlMode: !this.yamlMode });
  }

  public async focusYamlEditor() {
    await this.updateComplete;
    this.editor?.focus();
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;

    if (!action) {
      return;
    }

    switch (action) {
      case "rename":
        this.config.rename();
        break;
      case "edit_note":
        this.config.editNote();
        break;
      case "duplicate":
        this.config.duplicate();
        break;
      case "toggle_yaml_mode":
        this.toggleYamlMode();
        break;
      case "disable":
        this.config.disable();
        break;
      case "delete":
        this.config.delete();
        break;
    }
  }

  static styles = [sidebarEditorStyles, overflowStyles];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-sidebar-option": HaAutomationSidebarOption;
  }
}
