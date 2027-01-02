import type { ContextType } from "@lit/context";
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiCommentEditOutline,
  mdiCommentTextOutline,
  mdiDelete,
  mdiDotsVertical,
  mdiPlayCircleOutline,
  mdiPlaylistEdit,
  mdiPlusCircleMultipleOutline,
  mdiRename,
  mdiStopCircleOutline,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { assert } from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { ensureArray } from "../../../../common/array/ensure-array";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import { preventDefaultStopPropagation } from "../../../../common/dom/prevent_default_stop_propagation";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import { renderCtrlOrCmd } from "../../../../common/keyboard/ctrl-or-cmd";
import { capitalizeFirstLetter } from "../../../../common/string/capitalize-first-letter";
import { truncateWithEllipsis } from "../../../../common/string/truncate-with-ellipsis";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/automation/ha-automation-row";
import "../../../../components/automation/ha-automation-row-event-chip";
import type { HaAutomationRow } from "../../../../components/automation/ha-automation-row";
import "../../../../components/ha-card";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../../components/ha-yaml-editor";
import type {
  Condition,
  OptionSidebarConfig,
  TriggerCondition,
} from "../../../../data/automation";
import { getRowNote } from "../../../../data/automation";
import { describeCondition } from "../../../../data/automation_i18n";
import {
  configContext,
  entitiesContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  manifestsContext,
  servicesContext,
  statesContext,
} from "../../../../data/context";
import type { EntityRegistryEntry } from "../../../../data/entity/entity_registry";
import type { DomainManifestLookup } from "../../../../data/integration";
import type { Action, Option } from "../../../../data/script";
import { migrateAutomationAction } from "../../../../data/script";
import { describeAction } from "../../../../data/script_i18n";
import { showPromptDialog } from "../../../../dialogs/generic/show-dialog-box";
import type { HomeAssistantFormatters } from "../../../../types";
import { isMac } from "../../../../util/is_mac";
import "../action/ha-automation-action";
import type HaAutomationAction from "../action/ha-automation-action";
import "../condition/ha-automation-condition";
import type HaAutomationCondition from "../condition/ha-automation-condition";
import { showEditorToast } from "../editor-toast";
import "../ha-automation-editor-warning";
import { scrollRowIntoView } from "../scroll-row-into-view";
import { optionStruct } from "../structs";
import {
  editorStyles,
  indentStyle,
  overflowStyles,
  rowStyles,
} from "../styles";
import "../trigger/ha-automation-trigger-references";
import { getUiSupportWarnings, isConfigObject } from "../ui-support";
import { AutomationPathController } from "../automation-path";
import { renderRowErrorIcon } from "../automation-error-templates";

@customElement("ha-automation-option-row")
export default class HaAutomationOptionRow extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @state()
  @consume({ context: manifestsContext, subscribe: true })
  private _manifests?: DomainManifestLookup;

  @property({ attribute: false }) public option?: Option;

  @property({ attribute: false }) public defaultActions?: Action[];

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Number }) public index!: number;

  @property({ type: Boolean }) public first = false;

  @property({ type: Boolean }) public last = false;

  @property({ type: Boolean, attribute: "sidebar" })
  public optionsInSidebar = false;

  @property({ type: Boolean, attribute: "sort-selected" })
  public sortSelected = false;

  protected readonly pathController = new AutomationPathController(this, {
    segment: () => (this.defaultActions ? ["default"] : [this.index]),
    row: () => (this.optionsInSidebar ? this : undefined),
  });

  @state() private _expanded = false;

  @state() private _selected = false;

  @state() private _collapsed = true;

  @state() private _yamlMode = false;

  @state() private _warnings?: string[];

  @query("ha-yaml-editor") private _yamlEditor?: HaYamlEditor;

  // Unknown because sidebar YAML may not be a valid option
  private _sidebarOption?: unknown;

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg: EntityRegistryEntry[] = [];

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @query("ha-automation-condition")
  private _conditionElement?: HaAutomationCondition;

  @query("ha-automation-action")
  private _actionElement?: HaAutomationAction;

  @query("ha-automation-row")
  private _automationRowElement?: HaAutomationRow;

  get selected() {
    return this._selected;
  }

  get collapsed() {
    return this._collapsed;
  }

  public static checkUiSupport(
    _localize: LocalizeFunc,
    option: Option
  ): Error | undefined {
    try {
      assert(option, optionStruct);
    } catch (err: any) {
      return err;
    }
    return undefined;
  }

  protected willUpdate(changedProperties: PropertyValues) {
    // Options the visual editor can't represent, like a templated `enabled`, open in YAML
    if (
      changedProperties.has("option") &&
      !this._yamlMode &&
      isConfigObject(this.option) &&
      HaAutomationOptionRow.checkUiSupport(this._localize, this.option)
    ) {
      this._yamlMode = true;
    }
    if (changedProperties.has("option") || changedProperties.has("_yamlMode")) {
      this._warnings =
        this._yamlMode && isConfigObject(this.option)
          ? getUiSupportWarnings(
              this._localize,
              "ha-automation-option-row",
              this.option
            )
          : undefined;
    }
  }

  protected updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    // Sync the sidebar with inline edits, skip its own saves to keep focus
    if (
      changedProperties.has("option") &&
      this._selected &&
      this.optionsInSidebar &&
      this.option !== this._sidebarOption
    ) {
      this._refreshSidebar();
    }
  }

  private _expandedChanged(ev) {
    // Nested panels bubble their own expanded-changed events
    if (ev.target !== ev.currentTarget) {
      return;
    }
    this._expanded = ev.detail.expanded;
  }

  private _getDescription(withTriggerReferences = false) {
    const conditions = ensureArray<Condition | string>(this.option!.conditions);
    if (!conditions || conditions.length === 0) {
      return this._localize(
        "ui.panel.config.automation.editor.actions.type.choose.no_conditions"
      );
    }
    let str = "";
    if (typeof conditions[0] === "string") {
      str += conditions[0];
    } else {
      str += describeCondition(
        conditions[0],
        this._entityReg,
        this._localize,
        this._i18n.locale,
        this._config.config,
        this._states,
        this._entities,
        this._formatters
      );
    }
    // When chips are rendered, the additional-condition count follows them.
    if (conditions.length > 1 && !withTriggerReferences) {
      str += this._localize(
        "ui.panel.config.automation.editor.actions.type.choose.option_description_additional",
        { numberOfAdditionalConditions: conditions.length - 1 }
      );
    }
    return str;
  }

  private _renderDefaultDescription() {
    const actions = ensureArray(this.defaultActions ?? []);
    if (actions.length === 0) {
      return html`<span class="empty"
        >${this._localize(
          "ui.panel.config.automation.editor.actions.type.choose.no_actions"
        )}</span
      >`;
    }
    let str = capitalizeFirstLetter(
      describeAction(
        actions[0],
        this._entityReg,
        this._localize,
        this._i18n.locale,
        this._config.config,
        this._states,
        this._entities,
        this._services,
        this._formatters,
        undefined,
        undefined,
        this._manifests
      )
    );
    if (actions.length > 1) {
      str += this._localize(
        "ui.panel.config.automation.editor.actions.type.choose.default_description_additional",
        { numberOfAdditionalActions: actions.length - 1 }
      );
    }
    return str;
  }

  private _renderOverflowLabel(label: string, shortcut?: TemplateResult) {
    return html`
      <div class="overflow-label">
        ${label}
        ${
          this.optionsInSidebar && !this.narrow
            ? shortcut ||
              html`<span
                class="shortcut-placeholder ${isMac ? "mac" : ""}"
              ></span>`
            : nothing
        }
      </div>
    `;
  }
  private _renderRow() {
    const conditions = ensureArray<Condition | string>(
      this.option?.conditions ?? []
    );
    const firstCondition = conditions[0];
    const triggerCondition =
      !this.option?.alias &&
      !this._expanded &&
      typeof firstCondition === "object" &&
      firstCondition?.condition === "trigger"
        ? (firstCondition as TriggerCondition)
        : undefined;
    const note = getRowNote(this.option?.note);

    return html`
      <h3 slot="header">
        ${
          this.option
            ? `${this._localize(
                "ui.panel.config.automation.editor.actions.type.choose.option",
                { number: this.index + 1 }
              )}: ${this.option.alias || (this._expanded ? "" : this._getDescription(!!triggerCondition))}`
            : html`<span
                >${this._localize(
                  "ui.panel.config.automation.editor.actions.type.choose.default"
                )}${
                  this._expanded
                    ? nothing
                    : html`: ${this._renderDefaultDescription()}`
                }</span
              >`
        }
        ${
          triggerCondition
            ? html`<ha-automation-trigger-references
                .condition=${triggerCondition}
              ></ha-automation-trigger-references>`
            : nothing
        }
        ${
          triggerCondition && conditions.length > 1
            ? this._localize(
                "ui.panel.config.automation.editor.actions.type.choose.option_description_additional",
                { numberOfAdditionalConditions: conditions.length - 1 }
              )
            : nothing
        }
        ${
          note
            ? html`
                <ha-svg-icon
                  id="note-icon"
                  tabindex="0"
                  .path=${mdiCommentTextOutline}
                  .label=${this._localize(
                    "ui.panel.config.automation.editor.note.label"
                  )}
                  class="note-indicator"
                ></ha-svg-icon>
                <ha-tooltip for="note-icon"
                  ><p>${truncateWithEllipsis(note, 250)}</p></ha-tooltip
                >
              `
            : nothing
        }
      </h3>
      ${
        this.option
          ? html`<ha-automation-row-event-chip
              .show=${this.option.enabled === false}
              slot="event"
              variant="neutral"
              class="event-chip"
              aria-live="polite"
            >
              ${this._localize(
                "ui.panel.config.automation.editor.actions.disabled"
              )}
            </ha-automation-row-event-chip>`
          : nothing
      }
      ${renderRowErrorIcon(
        this._localize,
        this.pathController.errors,
        this.pathController.path,
        this._localize("ui.panel.config.automation.editor.errors.label")
      )}
      <slot name="icons" slot="icons"></slot>

      ${
        this.option
          ? html`
              <ha-dropdown
                slot="icons"
                @click=${preventDefaultStopPropagation}
                @keydown=${stopPropagation}
                @wa-select=${this._handleDropdownSelect}
                placement="bottom-end"
              >
                <ha-icon-button
                  slot="trigger"
                  .label=${this._localize("ui.common.menu")}
                  .path=${mdiDotsVertical}
                ></ha-icon-button>

                <ha-dropdown-item value="rename" .disabled=${this.disabled}>
                  <ha-svg-icon slot="icon" .path=${mdiRename}></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      "ui.panel.config.automation.editor.triggers.rename"
                    )
                  )}
                </ha-dropdown-item>
                <ha-dropdown-item value="edit_note">
                  <ha-svg-icon
                    slot="icon"
                    .path=${mdiCommentEditOutline}
                  ></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      `ui.panel.config.automation.editor.note.${this.option?.note ? "edit" : "add"}`
                    )
                  )}
                </ha-dropdown-item>

                <ha-dropdown-item value="duplicate" .disabled=${this.disabled}>
                  <ha-svg-icon
                    slot="icon"
                    .path=${mdiPlusCircleMultipleOutline}
                  ></ha-svg-icon>

                  ${this._renderOverflowLabel(
                    this._localize(
                      "ui.panel.config.automation.editor.actions.duplicate"
                    )
                  )}
                </ha-dropdown-item>

                <ha-dropdown-item
                  value="toggle_yaml_mode"
                  .disabled=${!!this._warnings}
                >
                  <ha-svg-icon
                    slot="icon"
                    .path=${mdiPlaylistEdit}
                  ></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      `ui.panel.config.automation.editor.edit_${!this._yamlMode ? "yaml" : "ui"}`
                    ),
                    this._selected
                      ? html`<span class="shortcut">
                          <span>${renderCtrlOrCmd(this._localize)}</span>
                          <span>+</span>
                          <span>Shift</span>
                          <span>+</span>
                          <span>Y</span>
                        </span>`
                      : undefined
                  )}
                </ha-dropdown-item>

                ${
                  !this.optionsInSidebar
                    ? html`
                        <ha-dropdown-item
                          value="move_up"
                          .disabled=${this.disabled || !!this.first}
                        >
                          ${this._localize(
                            "ui.panel.config.automation.editor.move_up"
                          )}
                          <ha-svg-icon
                            slot="icon"
                            .path=${mdiArrowUp}
                          ></ha-svg-icon
                        ></ha-dropdown-item>
                        <ha-dropdown-item
                          value="move_down"
                          .disabled=${this.disabled || !!this.last}
                        >
                          ${this._localize(
                            "ui.panel.config.automation.editor.move_down"
                          )}
                          <ha-svg-icon
                            slot="icon"
                            .path=${mdiArrowDown}
                          ></ha-svg-icon
                        ></ha-dropdown-item>
                      `
                    : nothing
                }

                <ha-dropdown-item value="disable" .disabled=${this.disabled}>
                  <ha-svg-icon
                    slot="icon"
                    .path=${
                      this.option.enabled === false
                        ? mdiPlayCircleOutline
                        : mdiStopCircleOutline
                    }
                  ></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      `ui.panel.config.automation.editor.actions.${this.option.enabled === false ? "enable" : "disable"}`
                    )
                  )}
                </ha-dropdown-item>

                <ha-dropdown-item
                  value="delete"
                  variant="danger"
                  .disabled=${this.disabled}
                >
                  <ha-svg-icon
                    class="warning"
                    slot="icon"
                    .path=${mdiDelete}
                  ></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      "ui.panel.config.automation.editor.actions.type.choose.remove_option"
                    ),
                    html`<span class="shortcut">
                      <span>${renderCtrlOrCmd(this._localize)}</span>
                      <span>+</span>
                      <span
                        >${this._localize(
                          "ui.panel.config.automation.editor.del"
                        )}</span
                      >
                    </span>`
                  )}
                </ha-dropdown-item>
              </ha-dropdown>
            `
          : nothing
      }
      ${!this.optionsInSidebar ? this._renderContent() : nothing}
    `;
  }

  private _renderContent() {
    // In sidebar layout, YAML is edited in the sidebar
    if (this._yamlMode && this.option && !this.optionsInSidebar) {
      return html`<div class="card-content card">
        ${
          this._warnings
            ? html`<ha-automation-editor-warning
                .localize=${this._localize}
                .warnings=${this._warnings}
              ></ha-automation-editor-warning>`
            : nothing
        }
        <ha-yaml-editor
          .defaultValue=${this.option}
          .readOnly=${this.disabled}
          @value-changed=${this._onYamlChange}
        ></ha-yaml-editor>
      </div>`;
    }

    // The visual editors can't render options that aren't UI-supported
    if (this._warnings) {
      return nothing;
    }

    return html`<div
      class=${classMap({
        "card-content": true,
        card: !this.optionsInSidebar,
        indent: this.optionsInSidebar,
        selected: this._selected,
        hidden: this.optionsInSidebar && this._collapsed,
      })}
    >
      ${
        this.option
          ? html`
              <h4 class="top">
                ${this._localize(
                  "ui.panel.config.automation.editor.actions.type.choose.conditions"
                )}:
              </h4>
              <ha-automation-condition
                path-key="conditions"
                .conditions=${ensureArray<string | Condition>(
                  this.option.conditions
                )}
                .disabled=${this.disabled}
                .narrow=${this.narrow}
                @value-changed=${this._conditionChanged}
                .optionsInSidebar=${this.optionsInSidebar}
              ></ha-automation-condition>
            `
          : nothing
      }
      <h4 class=${this.option ? "" : "top"}>
        ${this._localize(
          "ui.panel.config.automation.editor.actions.type.choose.sequence"
        )}:
      </h4>
      <ha-automation-action
        .pathKey=${this.option ? "sequence" : undefined}
        .actions=${
          (this.option
            ? ensureArray(this.option.sequence) || []
            : this.defaultActions
              ? ensureArray(this.defaultActions) || []
              : []) as Action[]
        }
        .disabled=${this.disabled}
        .narrow=${this.narrow}
        @value-changed=${this._actionChanged}
        .optionsInSidebar=${this.optionsInSidebar}
      ></ha-automation-action>
    </div>`;
  }

  protected render() {
    if (!this.option && !this.defaultActions) return nothing;

    return html`
      <ha-card outlined class=${this._selected ? "selected" : ""}>
        ${
          this.optionsInSidebar
            ? html`<ha-automation-row
                left-chevron
                .disabled=${this.option?.enabled === false}
                .collapsed=${this._collapsed}
                .selected=${this._selected}
                .sortSelected=${this.sortSelected}
                .error=${this.pathController.errors.length > 0}
                @click=${this._toggleSidebar}
                @toggle-collapsed=${this._toggleCollapse}
                @delete-row=${this._removeOption}
                >${this._renderRow()}</ha-automation-row
              >`
            : html`
                <ha-expansion-panel
                  left-chevron
                  @expanded-changed=${this._expandedChanged}
                >
                  ${this._renderRow()}
                </ha-expansion-panel>
              `
        }
      </ha-card>

      ${this.optionsInSidebar ? this._renderContent() : nothing}
    `;
  }

  private _duplicateOption = () => {
    fireEvent(this, "duplicate");
  };

  private _toggleYamlMode = () => {
    this._yamlMode = !this._yamlMode;
    if (this.optionsInSidebar) {
      // YAML is edited in the sidebar, so open (or refresh) it
      this.openSidebar();
    } else {
      this.expand();
    }
  };

  private _onYamlChange(ev: CustomEvent) {
    ev.stopPropagation();
    if (!ev.detail.isValid) {
      return;
    }
    this._saveYamlOption(ev.detail.value);
  }

  private _saveYamlOption(value: unknown) {
    // YAML can parse to scalars or lists, which are never valid options
    if (!isConfigObject(value)) {
      return;
    }
    const option = value.sequence
      ? {
          ...value,
          sequence: migrateAutomationAction(value.sequence as Action[]),
        }
      : value;
    this._sidebarOption = option;
    fireEvent(this, "value-changed", { value: option });
  }

  private _moveUp() {
    fireEvent(this, "move-up");
  }

  private _moveDown() {
    fireEvent(this, "move-down");
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    ev.stopPropagation();
    const action = ev.detail?.item?.value;

    if (!action) {
      return;
    }

    switch (action) {
      case "rename":
        this._renameOption();
        break;
      case "edit_note":
        this._editNoteOption();
        break;
      case "disable":
        this._onDisable();
        break;
      case "delete":
        this._removeOption();
        break;
      case "duplicate":
        this._duplicateOption();
        break;
      case "toggle_yaml_mode":
        this._toggleYamlMode();
        break;
      case "move_up":
        this._moveUp();
        break;
      case "move_down":
        this._moveDown();
        break;
    }
  }

  private _removeOption = () => {
    if (this.option) {
      fireEvent(this, "value-changed", {
        value: null,
      });
      if (this._selected) {
        fireEvent(this, "close-sidebar");
      }

      showEditorToast(this, {
        message: this._localize("ui.common.successfully_deleted"),
        duration: 4000,
        action: {
          text: this._localize("ui.common.undo"),
          action: () => {
            fireEvent(window, "undo-change");
          },
        },
      });
    }
  };

  private _onDisable = () => {
    if (!this.option) {
      return;
    }
    const value: Option = {
      ...this.option,
      enabled: !(this.option.enabled ?? true),
    };
    fireEvent(this, "value-changed", { value });

    if (this._selected) {
      this.openSidebar(value); // refresh sidebar
    } else if (this._yamlMode) {
      this._yamlEditor?.setValue(value);
    }
  };

  private _renameOption = async () => {
    const alias = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.automation.editor.actions.type.choose.change_alias"
      ),
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.actions.type.choose.alias"
      ),
      inputWithClear: true,
      inputType: "string",
      placeholder: capitalizeFirstLetter(this._getDescription()),
      defaultValue: this.option!.alias,
      confirmText: this._localize("ui.common.submit"),
    });
    if (alias !== null) {
      const value: Option = { ...this.option! };
      if (alias === "") {
        delete value.alias;
      } else {
        value.alias = alias;
      }
      fireEvent(this, "value-changed", {
        value,
      });

      if (this._selected) {
        this.openSidebar(value); // refresh sidebar
      } else if (this._yamlMode) {
        this._yamlEditor?.setValue(value);
      }
    }
  };

  private _editNoteOption = async (): Promise<void> => {
    if (!this.option) {
      return;
    }
    const note = await showPromptDialog(this, {
      title: this._localize(
        `ui.panel.config.automation.editor.note.${this.option.note ? "edit" : "add"}`
      ),
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.note.label"
      ),
      inputType: "string",
      defaultValue: this.option.note,
      confirmText: this._localize("ui.common.submit"),
      multiline: true,
    });
    if (note !== null) {
      const value: Option = { ...this.option };
      if (note === "") {
        delete value.note;
      } else {
        value.note = note;
      }
      fireEvent(this, "value-changed", {
        value,
      });

      if (this._selected) {
        this.openSidebar(value); // refresh sidebar
      } else if (this._yamlMode) {
        this._yamlEditor?.setValue(value);
      }
    }
  };

  private _conditionChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const conditions = ev.detail.value as Condition[];
    const value = { ...this.option, conditions: conditions };
    fireEvent(this, "value-changed", {
      value,
    });
  }

  private _actionChanged(ev: CustomEvent) {
    if (this.defaultActions) {
      return;
    }
    ev.stopPropagation();
    const actions = ev.detail.value as Action[];
    const value = { ...this.option, sequence: actions };
    fireEvent(this, "value-changed", {
      value,
    });
  }

  private _toggleSidebar(ev: Event) {
    ev?.stopPropagation();

    if (this._selected) {
      fireEvent(this, "request-close-sidebar");
      return;
    }
    this.openSidebar();
  }

  private _buildSidebarConfig(sidebarOption?: Option): OptionSidebarConfig {
    return {
      type: "option",
      save: (value) => {
        this._saveYamlOption(value);
      },
      close: (focus?: boolean) => {
        this._selected = false;
        fireEvent(this, "close-sidebar");
        if (focus) {
          this.focus();
        }
      },
      rename: () => {
        this._renameOption();
      },
      editNote: this._editNoteOption,
      disable: this._onDisable,
      delete: this._removeOption,
      duplicate: this._duplicateOption,
      toggleYamlMode: (yamlMode?: boolean) => {
        if (yamlMode === undefined || yamlMode !== this._yamlMode) {
          this._toggleYamlMode();
        }
      },
      yamlMode: this._yamlMode,
      config: {
        option: sidebarOption,
      },
      defaultOption: !!this.defaultActions,
      note: sidebarOption?.note,
    };
  }

  private _refreshSidebar(option?: Option): void {
    const sidebarOption = option ?? this.option;
    this._sidebarOption = sidebarOption;
    fireEvent(this, "refresh-sidebar", this._buildSidebarConfig(sidebarOption));
  }

  public openSidebar(option?: Option): void {
    const sidebarOption = option ?? this.option;
    this._sidebarOption = sidebarOption;
    fireEvent(this, "open-sidebar", this._buildSidebarConfig(sidebarOption));
    this._selected = true;
    this._collapsed = false;

    if (this.narrow) {
      window.setTimeout(() => {
        scrollRowIntoView(this);
      }, 180); // duration of transition of added padding for bottom sheet
    }
  }

  public expand() {
    if (this.optionsInSidebar) {
      this._collapsed = false;
      return;
    }

    this._expanded = true;
    this.updateComplete.then(() => {
      this.shadowRoot!.querySelector("ha-expansion-panel")!.expanded = true;
    });
  }

  public collapse() {
    this._collapsed = true;
  }

  public expandAll() {
    this.expand();

    this._conditionElement?.expandAll();
    this._actionElement?.expandAll();
  }

  public collapseAll() {
    this.collapse();

    this._conditionElement?.collapseAll();
    this._actionElement?.collapseAll();
  }

  private _toggleCollapse() {
    this._collapsed = !this._collapsed;
  }

  public focus() {
    this._automationRowElement?.focus();
  }

  static get styles(): CSSResultGroup {
    return [
      rowStyles,
      editorStyles,
      overflowStyles,
      indentStyle,
      css`
        h4 {
          color: var(--ha-color-text-secondary);
        }
        h4 {
          margin-bottom: 8px;
        }
        h4.top {
          margin-top: 0;
        }
        .empty {
          color: var(--ha-color-text-secondary);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-option-row": HaAutomationOptionRow;
  }
}
