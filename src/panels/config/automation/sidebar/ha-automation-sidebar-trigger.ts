import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiCommentEditOutline,
  mdiContentCopy,
  mdiContentCut,
  mdiContentPaste,
  mdiDelete,
  mdiIdentifier,
  mdiPlayCircleOutline,
  mdiPlaylistEdit,
  mdiPlusCircleMultipleOutline,
  mdiRename,
  mdiStopCircleOutline,
  mdiSwapHorizontal,
} from "@mdi/js";
import type { PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { keyed } from "lit/directives/keyed";
import { fireEvent } from "../../../../common/dom/fire_event";
import { handleStructError } from "../../../../common/structs/handle-errors";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import type {
  LegacyTrigger,
  Trigger,
  TriggerList,
  TriggerSidebarConfig,
} from "../../../../data/automation";
import { getRowNote } from "../../../../data/automation";
import {
  getTriggerDomain,
  getTriggerObjectId,
  isTriggerList,
} from "../../../../data/trigger";
import type { HomeAssistant } from "../../../../types";
import { isMac } from "../../../../util/is_mac";
import "../ha-automation-note";
import { overflowStyles, sidebarEditorStyles } from "../styles";
import "../trigger/ha-automation-trigger-editor";
import type HaAutomationTriggerEditor from "../trigger/ha-automation-trigger-editor";
import { getUiSupportWarnings, isConfigObject } from "../ui-support";
import "./ha-automation-sidebar-card";
import { renderCtrlOrCmd } from "../../../../common/keyboard/ctrl-or-cmd";

@customElement("ha-automation-sidebar-trigger")
export default class HaAutomationSidebarTrigger extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public config!: TriggerSidebarConfig;

  @property({ type: Boolean, attribute: "wide" }) public isWide = false;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean, attribute: "yaml-mode" }) public yamlMode = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Number, attribute: "sidebar-key" })
  public sidebarKey?: number;

  @state() private _warnings?: string[];

  @query(".sidebar-editor")
  public editor?: HaAutomationTriggerEditor;

  protected willUpdate(changedProperties: PropertyValues<this>) {
    if (changedProperties.has("config")) {
      this._warnings = undefined;
      if (this.config) {
        this.yamlMode = this.config.yamlMode;
        if (this.yamlMode) {
          this.editor?.yamlEditor?.setValue(this.config.config);
          this._warnings = this._checkUiSupport(this.config.config);
        }
      }
    }
  }

  protected render() {
    const rowDisabled =
      "enabled" in this.config.config && this.config.config.enabled === false;
    const type = isTriggerList(this.config.config)
      ? "list"
      : this.config.config.trigger;

    const note = !isTriggerList(this.config.config)
      ? getRowNote(this.config.config.note)
      : undefined;

    const subtitle = this.hass.localize(
      "ui.panel.config.automation.editor.triggers.trigger"
    );

    const platform =
      "trigger" in this.config.config &&
      typeof this.config.config.trigger === "string" &&
      this.config.config.trigger;
    const domain = platform && getTriggerDomain(platform);
    const triggerName = platform && getTriggerObjectId(platform);

    const typeTitle =
      this.hass.localize(
        `ui.panel.config.automation.editor.triggers.type.${type as LegacyTrigger["trigger"]}.label`
      ) ||
      this.hass.localize(`component.${domain}.triggers.${triggerName}.name`);

    const alias = !isTriggerList(this.config.config)
      ? this.config.config.alias
      : undefined;
    const title = alias || typeTitle;
    const subtitleText = alias
      ? this.hass.localize(
          "ui.panel.config.automation.editor.sidebar_subtitle",
          {
            name: typeTitle,
            type: subtitle,
          }
        )
      : subtitle;

    return html`
      <ha-automation-sidebar-card
        .hass=${this.hass}
        .isWide=${this.isWide}
        .yamlMode=${this.yamlMode}
        .warnings=${this._warnings}
        .narrow=${this.narrow}
        @wa-select=${this._handleDropdownSelect}
      >
        <span slot="title">${title}</span>
        <span slot="subtitle"
          >${subtitleText}${
            rowDisabled
              ? ` (${this.hass.localize("ui.panel.config.automation.editor.actions.disabled")})`
              : ""
          }</span
        >
        ${
          this.config.replace
            ? html`<ha-dropdown-item
                slot="menu-items"
                value="replace"
                .disabled=${this.disabled}
              >
                <ha-svg-icon
                  slot="icon"
                  .path=${mdiSwapHorizontal}
                ></ha-svg-icon>
                <div class="overflow-label">
                  ${this.hass.localize(
                    "ui.panel.config.automation.editor.triggers.replace"
                  )}
                  <span
                    class="shortcut-placeholder ${isMac ? "mac" : ""}"
                  ></span>
                </div>
              </ha-dropdown-item>`
            : nothing
        }
        <ha-dropdown-item
          slot="menu-items"
          value="rename"
          .disabled=${this.disabled || type === "list"}
        >
          <ha-svg-icon slot="icon" .path=${mdiRename}></ha-svg-icon>
          <div class="overflow-label">
            ${this.hass.localize(
              "ui.panel.config.automation.editor.triggers.rename"
            )}
            <span class="shortcut-placeholder ${isMac ? "mac" : ""}"></span>
          </div>
        </ha-dropdown-item>
        ${
          type !== "list"
            ? html`<ha-dropdown-item
                  slot="menu-items"
                  value="edit_note"
                  .disabled=${this.disabled}
                >
                  <ha-svg-icon
                    slot="icon"
                    .path=${mdiCommentEditOutline}
                  ></ha-svg-icon>
                  <div class="overflow-label">
                    ${this.hass.localize(
                      `ui.panel.config.automation.editor.note.${(this.config.config as Exclude<Trigger, TriggerList>).note ? "edit" : "add"}`
                    )}
                    <span
                      class="shortcut-placeholder ${isMac ? "mac" : ""}"
                    ></span>
                  </div>
                </ha-dropdown-item>
                <ha-dropdown-item
                  slot="menu-items"
                  value="edit_id"
                  .disabled=${this.disabled}
                >
                  <ha-svg-icon slot="icon" .path=${mdiIdentifier}></ha-svg-icon>
                  <div class="overflow-label">
                    ${this.hass.localize(
                      "ui.panel.config.automation.editor.triggers.edit_id"
                    )}
                    <span
                      class="shortcut-placeholder ${isMac ? "mac" : ""}"
                    ></span>
                  </div>
                </ha-dropdown-item>`
            : nothing
        }
        <wa-divider slot="menu-items"></wa-divider>

        <ha-dropdown-item
          slot="menu-items"
          value="duplicate"
          .disabled=${this.disabled}
        >
          ${this.hass.localize(
            "ui.panel.config.automation.editor.triggers.duplicate"
          )}
          <ha-svg-icon
            slot="icon"
            .path=${mdiPlusCircleMultipleOutline}
          ></ha-svg-icon>
        </ha-dropdown-item>

        <ha-dropdown-item slot="menu-items" value="copy">
          <ha-svg-icon slot="icon" .path=${mdiContentCopy}></ha-svg-icon>
          <div class="overflow-label">
            ${this.hass.localize(
              "ui.panel.config.automation.editor.triggers.copy"
            )}
            ${
              !this.narrow
                ? html`<span class="shortcut">
                    <span>${renderCtrlOrCmd(this.hass.localize)}</span>
                    <span>+</span>
                    <span>C</span>
                  </span>`
                : nothing
            }
          </div>
        </ha-dropdown-item>

        <ha-dropdown-item
          slot="menu-items"
          value="cut"
          .disabled=${this.disabled}
        >
          <ha-svg-icon slot="icon" .path=${mdiContentCut}></ha-svg-icon>
          <div class="overflow-label">
            ${this.hass.localize(
              "ui.panel.config.automation.editor.triggers.cut"
            )}
            ${
              !this.narrow
                ? html`<span class="shortcut">
                    <span>${renderCtrlOrCmd(this.hass.localize)}</span>
                    <span>+</span>
                    <span>X</span>
                  </span>`
                : nothing
            }
          </div>
        </ha-dropdown-item>
        ${
          this.config.pasteAvailable()
            ? html`
                <ha-dropdown-item
                  slot="menu-items"
                  value="paste"
                  .disabled=${this.disabled}
                >
                  <ha-svg-icon
                    slot="icon"
                    .path=${mdiContentPaste}
                  ></ha-svg-icon>
                  <div class="overflow-label">
                    ${this.hass.localize(
                      "ui.panel.config.automation.editor.actions.paste"
                    )}
                    ${
                      !this.narrow
                        ? html`<span class="shortcut">
                            <span>${renderCtrlOrCmd(this.hass.localize)}</span>
                            <span>+</span>
                            <span>V</span>
                          </span>`
                        : nothing
                    }
                  </div>
                </ha-dropdown-item>
              `
            : nothing
        }
        <ha-dropdown-item
          slot="menu-items"
          value="toggle_yaml_mode"
          .disabled=${!this.canToggleYamlMode}
        >
          <ha-svg-icon slot="icon" .path=${mdiPlaylistEdit}></ha-svg-icon>
          <div class="overflow-label">
            ${this.hass.localize(
              `ui.panel.config.automation.editor.edit_${!this.yamlMode ? "yaml" : "ui"}`
            )}
            ${
              !this.narrow
                ? html`<span class="shortcut">
                    <span>${renderCtrlOrCmd(this.hass.localize)}</span>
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
          .disabled=${this.disabled || type === "list"}
        >
          <ha-svg-icon
            slot="icon"
            .path=${rowDisabled ? mdiPlayCircleOutline : mdiStopCircleOutline}
          ></ha-svg-icon>
          <div class="overflow-label">
            ${this.hass.localize(
              `ui.panel.config.automation.editor.actions.${rowDisabled ? "enable" : "disable"}`
            )}
            <span class="shortcut-placeholder ${isMac ? "mac" : ""}"></span>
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
            ${this.hass.localize(
              "ui.panel.config.automation.editor.actions.delete"
            )}
            ${
              !this.narrow
                ? html`<span class="shortcut">
                    <span>${renderCtrlOrCmd(this.hass.localize)}</span>
                    <span>+</span>
                    <span
                      >${this.hass.localize(
                        "ui.panel.config.automation.editor.del"
                      )}</span
                    >
                  </span>`
                : nothing
            }
          </div>
        </ha-dropdown-item>
        ${keyed(
          this.sidebarKey,
          html`<ha-automation-trigger-editor
            class="sidebar-editor"
            .hass=${this.hass}
            .trigger=${this.config.config}
            .description=${this.config.description}
            @value-changed=${this._valueChangedSidebar}
            @yaml-changed=${this._yamlChangedSidebar}
            .uiSupported=${this.config.uiSupported}
            .yamlMode=${this.yamlMode}
            .disabled=${this.disabled}
            @ui-mode-not-available=${this._handleUiModeNotAvailable}
            sidebar
          ></ha-automation-trigger-editor>`
        )}
        ${
          note && !this.yamlMode
            ? html`<ha-automation-note
                @edit-note=${this.config.editNote}
                .note=${note}
              ></ha-automation-note>`
            : nothing
        }
      </ha-automation-sidebar-card>
    `;
  }

  private _handleUiModeNotAvailable(ev: CustomEvent) {
    this._warnings = handleStructError(this.hass.localize, ev.detail).warnings;
    if (!this.yamlMode) {
      this.yamlMode = true;
    }
  }

  private _valueChangedSidebar(ev: CustomEvent) {
    ev.stopPropagation();

    this.config?.save?.(ev.detail.value);

    if (this.config) {
      fireEvent(this, "value-changed", {
        value: {
          ...this.config,
          config: ev.detail.value,
        },
      });
    }
  }

  private _yamlChangedSidebar(ev: CustomEvent) {
    ev.stopPropagation();

    this.config?.save?.(ev.detail.value);
    this._warnings = this._checkUiSupport(ev.detail.value);
  }

  private _checkUiSupport(trigger: Trigger): string[] | undefined {
    if (
      !this.config.uiSupported ||
      !isConfigObject(trigger) ||
      isTriggerList(trigger)
    ) {
      return undefined;
    }
    return getUiSupportWarnings(
      this.hass.localize,
      `ha-automation-trigger-${trigger.trigger}`,
      trigger
    );
  }

  public get canToggleYamlMode(): boolean {
    return this.config.uiSupported && !this._warnings;
  }

  public toggleYamlMode() {
    if (!this.canToggleYamlMode) {
      return;
    }
    fireEvent(this, "toggle-yaml-mode", { yamlMode: !this.yamlMode });
  }

  public async focusYamlEditor() {
    await this.updateComplete;
    await this.editor?.updateComplete;
    this.editor?.yamlEditor?.focus();
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;

    if (!action) {
      return;
    }

    switch (action) {
      case "replace":
        this.config.replace?.();
        break;
      case "rename":
        this.config.rename();
        break;
      case "edit_note":
        this.config.editNote();
        break;
      case "edit_id":
        this.config.editId();
        break;
      case "duplicate":
        this.config.duplicate();
        break;
      case "copy":
        this.config.copy();
        break;
      case "cut":
        this.config.cut();
        break;
      case "paste":
        this.config.paste();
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
    "ha-automation-sidebar-trigger": HaAutomationSidebarTrigger;
  }
}
