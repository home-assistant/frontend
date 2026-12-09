import type { ContextType } from "@lit/context";
import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiCheckboxBlankOutline,
  mdiCheckboxOutline,
  mdiCommentEditOutline,
  mdiContentCopy,
  mdiContentCut,
  mdiContentPaste,
  mdiDelete,
  mdiPlay,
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
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import { consume } from "../../../../common/decorators/consume";
import { servicesContext } from "../../../../data/context";
import { STRINGS_SEPARATOR_DOT } from "../../../../common/const";
import { fireEvent } from "../../../../common/dom/fire_event";
import { handleStructError } from "../../../../common/structs/handle-errors";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import {
  ACTION_BUILDING_BLOCKS,
  getAutomationActionType,
} from "../../../../data/action";
import type { ActionSidebarConfig } from "../../../../data/automation";
import { getRowNote } from "../../../../data/automation";
import type { DomainManifestLookup } from "../../../../data/integration";
import { domainToName } from "../../../../data/integration";
import type {
  Action,
  NonConditionAction,
  RepeatAction,
  ServiceAction,
} from "../../../../data/script";
import type { HomeAssistant } from "../../../../types";
import { isMac } from "../../../../util/is_mac";
import type HaAutomationConditionEditor from "../action/ha-automation-action-editor";
import { getRepeatType } from "../action/types/ha-automation-action-repeat";
import "../ha-automation-note";
import { overflowStyles, sidebarEditorStyles } from "../styles";
import { getUiSupportWarnings, isConfigObject } from "../ui-support";
import "./ha-automation-sidebar-card";
import "../action/ha-automation-action-editor";
import { renderCtrlOrCmd } from "../../../../common/keyboard/ctrl-or-cmd";

@customElement("ha-automation-sidebar-action")
export default class HaAutomationSidebarAction extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @property({ attribute: false }) public config!: ActionSidebarConfig;

  @property({ attribute: false }) public manifests?: DomainManifestLookup;

  @property({ type: Boolean, attribute: "wide" }) public isWide = false;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean, attribute: "yaml-mode" }) public yamlMode = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "sidebar-key" })
  public sidebarKey?: string;

  @state() private _warnings?: string[];

  @query(".sidebar-editor")
  public editor?: HaAutomationConditionEditor;

  protected willUpdate(changedProperties: PropertyValues<this>) {
    if (changedProperties.has("config")) {
      this._warnings = undefined;
      if (this.config) {
        this.yamlMode = this.config.yamlMode;
        if (this.yamlMode) {
          this.editor?.yamlEditor?.setValue(this.config.config.action);
          this._warnings = this._checkUiSupport(this.config.config.action);
        }
      }
    }
  }

  protected render() {
    const actionConfig = this.config.config.action;

    const note = getRowNote(actionConfig.note);

    const rowDisabled =
      "enabled" in actionConfig && actionConfig.enabled === false;

    const actionType = getAutomationActionType(actionConfig);

    const type =
      actionType !== "repeat"
        ? actionType
        : `repeat_${getRepeatType((actionConfig as RepeatAction).repeat)}`;

    const isBuildingBlock = ACTION_BUILDING_BLOCKS.includes(type || "");

    const subtitle = this._localize(
      "ui.panel.config.automation.editor.actions.action"
    );

    let title =
      this._localize(
        `ui.panel.config.automation.editor.actions.type.${type}.label` as LocalizeKeys
      ) || type;

    if (type === "service" && (actionConfig as ServiceAction).action) {
      const [domain, service] = (actionConfig as ServiceAction).action!.split(
        ".",
        2
      );

      const serviceName =
        this._localize(
          `component.${domain}.services.${service}.name`,
          this._services[domain]?.[service]?.description_placeholders
        ) ||
        this._services[domain]?.[service]?.name ||
        title;

      const manifest = this.manifests?.[domain];
      const showDomainPrefix =
        !this.manifests ||
        !manifest ||
        manifest.integration_type !== "entity" ||
        !manifest.is_built_in;

      title = showDomainPrefix
        ? `${domainToName(this._localize, domain)}: ${serviceName}`
        : serviceName;
    }

    const description = isBuildingBlock
      ? this._localize(
          `ui.panel.config.automation.editor.actions.type.${type}.description.picker` as LocalizeKeys
        )
      : "";

    const alias = actionConfig.alias;
    const subtitleText = alias
      ? this._localize("ui.panel.config.automation.editor.sidebar_subtitle", {
          name: title,
          type: subtitle,
        })
      : subtitle;

    return html`<ha-automation-sidebar-card
      .isWide=${this.isWide}
      .yamlMode=${this.yamlMode}
      .warnings=${this._warnings}
      .narrow=${this.narrow}
      @wa-select=${this._handleDropdownSelect}
    >
      <span slot="title">${alias || title}</span>
      <span slot="subtitle"
        >${subtitleText}${
          rowDisabled
            ? html` (${this._localize(
                "ui.panel.config.automation.editor.actions.disabled"
              )})`
            : ""
        }${
          type !== "condition" &&
          (this.config.config.action as NonConditionAction).continue_on_error
            ? `${STRINGS_SEPARATOR_DOT}${this._localize(
                "ui.panel.config.automation.editor.actions.continue_on_error"
              )}`
            : nothing
        }</span
      >

      <ha-dropdown-item slot="menu-items" value="run">
        <ha-svg-icon slot="icon" .path=${mdiPlay}></ha-svg-icon>
        <div class="overflow-label">
          ${this._localize("ui.panel.config.automation.editor.actions.run")}
          <span class="shortcut-placeholder ${isMac ? "mac" : ""}"></span>
        </div>
      </ha-dropdown-item>
      ${
        this.config.replace
          ? html`<ha-dropdown-item
              slot="menu-items"
              value="replace"
              .disabled=${this.disabled}
            >
              <ha-svg-icon slot="icon" .path=${mdiSwapHorizontal}></ha-svg-icon>
              <div class="overflow-label">
                ${this._localize(
                  "ui.panel.config.automation.editor.actions.replace"
                )}
                <span class="shortcut-placeholder ${isMac ? "mac" : ""}"></span>
              </div>
            </ha-dropdown-item>`
          : nothing
      }
      <ha-dropdown-item
        slot="menu-items"
        value="rename"
        .disabled=${this.disabled}
      >
        <ha-svg-icon slot="icon" .path=${mdiRename}></ha-svg-icon>
        <div class="overflow-label">
          ${this._localize("ui.panel.config.automation.editor.triggers.rename")}
          <span class="shortcut-placeholder ${isMac ? "mac" : ""}"></span>
        </div>
      </ha-dropdown-item>
      <ha-dropdown-item slot="menu-items" value="edit_note">
        <ha-svg-icon slot="icon" .path=${mdiCommentEditOutline}></ha-svg-icon>
        <div class="overflow-label">
          ${this._localize(
            `ui.panel.config.automation.editor.note.${this.config.config.action.note ? "edit" : "add"}`
          )}
          <span class="shortcut-placeholder ${isMac ? "mac" : ""}"></span>
        </div>
      </ha-dropdown-item>

      <wa-divider slot="menu-items"></wa-divider>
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
          <span class="shortcut-placeholder ${isMac ? "mac" : ""}"></span>
        </div>
      </ha-dropdown-item>
      <ha-dropdown-item slot="menu-items" value="copy">
        <ha-svg-icon slot="icon" .path=${mdiContentCopy}></ha-svg-icon>
        <div class="overflow-label">
          ${this._localize("ui.panel.config.automation.editor.triggers.copy")}
          ${
            !this.narrow
              ? html`<span class="shortcut">
                  <span>${renderCtrlOrCmd(this._localize)}</span>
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
          ${this._localize("ui.panel.config.automation.editor.triggers.cut")}
          ${
            !this.narrow
              ? html`<span class="shortcut">
                  <span>${renderCtrlOrCmd(this._localize)}</span>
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
                <ha-svg-icon slot="icon" .path=${mdiContentPaste}></ha-svg-icon>
                <div class="overflow-label">
                  ${this._localize(
                    "ui.panel.config.automation.editor.actions.paste"
                  )}
                  ${
                    !this.narrow
                      ? html`<span class="shortcut">
                          <span>${renderCtrlOrCmd(this._localize)}</span>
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
          .path=${rowDisabled ? mdiPlayCircleOutline : mdiStopCircleOutline}
        ></ha-svg-icon>
        <div class="overflow-label">
          ${this._localize(
            `ui.panel.config.automation.editor.actions.${rowDisabled ? "enable" : "disable"}`
          )}
          <span class="shortcut-placeholder ${isMac ? "mac" : ""}"></span>
        </div>
      </ha-dropdown-item>
      ${
        type !== "condition"
          ? html`<ha-dropdown-item
                slot="menu-items"
                value="continue_on_error"
                .disabled=${this.disabled}
              >
                <ha-svg-icon
                  slot="icon"
                  .path=${
                    (this.config.config.action as NonConditionAction)
                      .continue_on_error
                      ? mdiCheckboxOutline
                      : mdiCheckboxBlankOutline
                  }
                ></ha-svg-icon>
                <div class="overflow-label">
                  ${this._localize(
                    `ui.panel.config.automation.editor.actions.continue_on_error`
                  )}
                  <span
                    class="shortcut-placeholder ${isMac ? "mac" : ""}"
                  ></span>
                </div>
              </ha-dropdown-item>
              <wa-divider slot="menu-items"></wa-divider>`
          : nothing
      }
      <ha-dropdown-item
        slot="menu-items"
        value="delete"
        variant="danger"
        .disabled=${this.disabled}
      >
        <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
        <div class="overflow-label">
          ${this._localize("ui.panel.config.automation.editor.actions.delete")}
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
      ${
        description && !this.yamlMode
          ? html`<div class="description">${description}</div>`
          : keyed(
              this.sidebarKey,
              html`<ha-automation-action-editor
                class="sidebar-editor"
                .hass=${this.hass}
                .action=${actionConfig}
                .yamlMode=${this.yamlMode}
                .uiSupported=${this.config.uiSupported}
                @value-changed=${this._valueChangedSidebar}
                @yaml-changed=${this._yamlChangedSidebar}
                sidebar
                narrow
                .disabled=${this.disabled}
                @ui-mode-not-available=${this._handleUiModeNotAvailable}
              ></ha-automation-action-editor>`
            )
      }
      ${
        note && !this.yamlMode
          ? html`<ha-automation-note
              @edit-note=${this.config.editNote}
              .note=${note}
            ></ha-automation-note>`
          : nothing
      }
    </ha-automation-sidebar-card>`;
  }

  private _handleUiModeNotAvailable(ev: CustomEvent) {
    this._warnings = handleStructError(this._localize, ev.detail).warnings;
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
          config: {
            action: ev.detail.value,
          },
        },
      });
    }
  }

  private _yamlChangedSidebar(ev: CustomEvent) {
    ev.stopPropagation();

    this.config?.save?.(ev.detail.value);
    this._warnings = this._checkUiSupport(ev.detail.value);
  }

  private _checkUiSupport(action: Action): string[] | undefined {
    if (!this.config.uiSupported || !isConfigObject(action)) {
      return undefined;
    }
    const type = getAutomationActionType(action);
    if (!type) {
      return undefined;
    }
    return getUiSupportWarnings(
      this._localize,
      `ha-automation-action-${type}`,
      action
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
      case "run":
        this.config.run();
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
      case "continue_on_error":
        this.config.continueOnError();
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
    "ha-automation-sidebar-action": HaAutomationSidebarAction;
  }
}
