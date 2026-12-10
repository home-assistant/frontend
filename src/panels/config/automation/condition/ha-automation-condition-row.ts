import type { ContextType } from "@lit/context";
import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiCommentEditOutline,
  mdiContentCopy,
  mdiContentCut,
  mdiContentPaste,
  mdiDelete,
  mdiDotsVertical,
  mdiFlask,
  mdiPlayCircleOutline,
  mdiPlaylistEdit,
  mdiPlusCircleMultipleOutline,
  mdiRename,
  mdiStopCircleOutline,
  mdiSwapHorizontal,
} from "@mdi/js";
import deepClone from "deep-clone-simple";
import { dump } from "js-yaml";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { consume } from "../../../../common/decorators/consume";
import "../trigger/ha-automation-trigger-references";
import { ensureArray } from "../../../../common/array/ensure-array";
import { storage } from "../../../../common/decorators/storage";
import { fireEvent } from "../../../../common/dom/fire_event";
import { preventDefaultStopPropagation } from "../../../../common/dom/prevent_default_stop_propagation";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import { capitalizeFirstLetter } from "../../../../common/string/capitalize-first-letter";
import { handleStructError } from "../../../../common/structs/handle-errors";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import "../../../../components/automation/ha-automation-condition-live-test";
import "../../../../components/automation/ha-automation-condition-summary";
import "../../../../components/automation/ha-automation-row";
import type { HaAutomationRow } from "../../../../components/automation/ha-automation-row";
import "../../../../components/automation/ha-automation-row-event-chip";
import "../../../../components/ha-alert";
import "../../../../components/ha-card";
import "../../../../components/ha-condition-icon";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-tooltip";
import type {
  AutomationClipboard,
  Condition,
  ConditionSidebarConfig,
  TriggerCondition,
} from "../../../../data/automation";
import { isCondition, testCondition } from "../../../../data/automation";
import { describeCondition } from "../../../../data/automation_i18n";
import { portCondition } from "../../../../data/automation_replace";
import type { ConditionDescriptions } from "../../../../data/condition";
import { CONDITION_BUILDING_BLOCKS } from "../../../../data/condition";
import {
  validateConfig,
  type InvalidConfig,
  type ValidConfig,
} from "../../../../data/config";
import {
  apiContext,
  areasContext,
  configContext,
  devicesContext,
  entitiesContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { EntityRegistryEntry } from "../../../../data/entity/entity_registry";
import {
  showAlertDialog,
  showPromptDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import type { HomeAssistant, HomeAssistantFormatters } from "../../../../types";
import { isMac } from "../../../../util/is_mac";
import {
  createCondition,
  getConditionPickerKey,
  isConditionReplaceable,
} from "../automation-element-config";
import { showEditorToast, showReplacedToast } from "../editor-toast";
import "../ha-automation-editor-warning";
import { overflowStyles, rowStyles } from "../styles";
import { showAddAutomationElementDialog } from "../show-add-automation-element-dialog";
import { getUiSupportWarnings, isConfigObject } from "../ui-support";
import "./ha-automation-condition-editor";
import type HaAutomationConditionEditor from "./ha-automation-condition-editor";
import "./types/ha-automation-condition-and";
import "./types/ha-automation-condition-device";
import "./types/ha-automation-condition-not";
import "./types/ha-automation-condition-numeric_state";
import "./types/ha-automation-condition-or";
import "./types/ha-automation-condition-state";
import "./types/ha-automation-condition-sun";
import "./types/ha-automation-condition-template";
import "./types/ha-automation-condition-time";
import "./types/ha-automation-condition-trigger";
import "./types/ha-automation-condition-zone";
import { renderCtrlOrCmd } from "../../../../common/keyboard/ctrl-or-cmd";
import { scrollRowIntoView } from "../scroll-row-into-view";
import { AutomationPathController } from "../automation-path";
import { renderRowErrorIcon } from "../automation-error-templates";

export interface ConditionElement extends LitElement {
  condition: Condition;
  expandAll?: () => void;
  collapseAll?: () => void;
}

@customElement("ha-automation-condition-row")
export default class HaAutomationConditionRow extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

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

  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public condition!: Condition;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public root = false;

  @property({ attribute: false }) public index!: number;

  @property({ type: Boolean }) public first?: boolean;

  @property({ type: Boolean }) public last?: boolean;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean }) public highlight?: boolean;

  @property({ type: Boolean, attribute: "sort-selected" })
  public sortSelected = false;

  protected readonly pathController = new AutomationPathController(this, {
    segment: () => [this.index],
    row: () => (this.optionsInSidebar ? this : undefined),
  });

  @state() private _collapsed = true;

  @state() private _isNew = false;

  @state() private _warnings?: string[];

  @property({ attribute: false })
  public conditionDescriptions: ConditionDescriptions = {};

  @property({ type: Boolean, attribute: "sidebar" })
  public optionsInSidebar = false;

  @storage({
    key: "automationClipboard",
    state: false,
    subscribe: true,
    storage: "sessionStorage",
  })
  public _clipboard?: AutomationClipboard;

  @state() private _yamlMode = false;

  @state() private _testing = false;

  @state() private _testingResult?: boolean;

  @state() private _selected = false;

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg: EntityRegistryEntry[] = [];

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @query("ha-automation-condition-editor")
  public conditionEditor?: HaAutomationConditionEditor;

  @query("ha-automation-row")
  private _automationRowElement?: HaAutomationRow;

  private _testingTimeout?: number;

  private _sidebarCondition?: Condition;

  get selected() {
    return this._selected;
  }

  get collapsed() {
    return this._collapsed;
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
    return html`
      ${
        this.optionsInSidebar && this.condition.condition !== "trigger"
          ? html`<ha-automation-condition-live-test
              id="condition-icon"
              slot="leading-icon"
              .condition=${this.condition}
            >
              <ha-condition-icon
                .condition=${this.condition.condition}
              ></ha-condition-icon>
            </ha-automation-condition-live-test>`
          : html`<div
              id="condition-icon"
              class="icon-badge-wrapper"
              slot="leading-icon"
            >
              <ha-condition-icon
                .condition=${this.condition.condition}
              ></ha-condition-icon>
            </div>`
      }
      <ha-automation-condition-summary
        slot="header"
        .label=${capitalizeFirstLetter(
          describeCondition(
            this.condition,
            this._entityReg,
            this._localize,
            this._i18n.locale,
            this._config.config,
            this._states,
            this._entities,
            this._formatters
          )
        )}
        .condition=${this.condition}
        .description=${this.conditionDescriptions[this.condition.condition]}
        .isNew=${this._isNew}
      >
        ${
          this.condition.condition === "trigger"
            ? html`<ha-automation-trigger-references
                slot="references"
                .condition=${this.condition as TriggerCondition}
              ></ha-automation-trigger-references>`
            : nothing
        }
      </ha-automation-condition-summary>
      <ha-automation-row-event-chip
        .show=${this.condition.enabled === false && !this._testing}
        slot="event"
        variant="neutral"
        class="event-chip"
        aria-live="polite"
      >
        ${this._localize("ui.panel.config.automation.editor.actions.disabled")}
      </ha-automation-row-event-chip>

      <ha-automation-row-event-chip
        .show=${this._testing}
        .variant=${this._testingResult ? "success" : "warning"}
        slot="event"
        class="event-chip"
        aria-live="polite"
      >
        ${this._localize(
          `ui.panel.config.automation.editor.conditions.testing_${
            this._testingResult ? "pass" : "error"
          }`
        )}
      </ha-automation-row-event-chip>

      ${renderRowErrorIcon(
        this._localize,
        this.pathController.errors,
        this.pathController.path,
        this._localize("ui.panel.config.automation.editor.errors.label")
      )}
      <slot name="icons" slot="icons"></slot>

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
        >
        </ha-icon-button>

        <ha-dropdown-item value="test">
          <ha-svg-icon slot="icon" .path=${mdiFlask}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize("ui.panel.config.automation.editor.conditions.test")
          )}
        </ha-dropdown-item>
        ${
          isConditionReplaceable(this.condition)
            ? html`<ha-dropdown-item value="replace" .disabled=${this.disabled}>
                <ha-svg-icon
                  slot="icon"
                  .path=${mdiSwapHorizontal}
                ></ha-svg-icon>
                ${this._renderOverflowLabel(
                  this._localize(
                    "ui.panel.config.automation.editor.conditions.replace"
                  )
                )}
              </ha-dropdown-item>`
            : nothing
        }
        <ha-dropdown-item value="rename" .disabled=${this.disabled}>
          <ha-svg-icon slot="icon" .path=${mdiRename}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize(
              "ui.panel.config.automation.editor.conditions.rename"
            )
          )}
        </ha-dropdown-item>
        <ha-dropdown-item value="edit_note">
          <ha-svg-icon slot="icon" .path=${mdiCommentEditOutline}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize(
              `ui.panel.config.automation.editor.note.${this.condition.note ? "edit" : "add"}`
            )
          )}
        </ha-dropdown-item>

        <wa-divider></wa-divider>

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

        <ha-dropdown-item value="copy" .disabled=${this.disabled}>
          <ha-svg-icon slot="icon" .path=${mdiContentCopy}></ha-svg-icon
          >${this._renderOverflowLabel(
            this._localize("ui.panel.config.automation.editor.triggers.copy"),
            html`<span class="shortcut">
              <span>${renderCtrlOrCmd(this._localize)}</span>
              <span>+</span>
              <span>C</span>
            </span>`
          )}
        </ha-dropdown-item>

        <ha-dropdown-item value="cut" .disabled=${this.disabled}>
          <ha-svg-icon slot="icon" .path=${mdiContentCut}></ha-svg-icon
          >${this._renderOverflowLabel(
            this._localize("ui.panel.config.automation.editor.triggers.cut"),
            html`<span class="shortcut">
              <span>${renderCtrlOrCmd(this._localize)}</span>
              <span>+</span>
              <span>X</span>
            </span>`
          )}
        </ha-dropdown-item>

        ${
          this._pasteAvailable()
            ? html`
                <ha-dropdown-item value="paste">
                  <ha-svg-icon
                    slot="icon"
                    .path=${mdiContentPaste}
                  ></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      "ui.panel.config.automation.editor.actions.paste"
                    ),
                    html`<span class="shortcut">
                      <span>${renderCtrlOrCmd(this._localize)}</span>
                      <span>+</span>
                      <span>V</span>
                    </span>`
                  )}
                </ha-dropdown-item>
              `
            : nothing
        }
        ${
          !this.optionsInSidebar
            ? html`
                <ha-dropdown-item
                  value="move_up"
                  .disabled=${this.disabled || !!this.first}
                >
                  ${this._localize("ui.panel.config.automation.editor.move_up")}
                  <ha-svg-icon slot="icon" .path=${mdiArrowUp}></ha-svg-icon
                ></ha-dropdown-item>
                <ha-dropdown-item
                  value="move_down"
                  .disabled=${this.disabled || !!this.last}
                >
                  ${this._localize(
                    "ui.panel.config.automation.editor.move_down"
                  )}
                  <ha-svg-icon slot="icon" .path=${mdiArrowDown}></ha-svg-icon
                ></ha-dropdown-item>
              `
            : nothing
        }

        <ha-dropdown-item value="toggle_yaml_mode">
          <ha-svg-icon slot="icon" .path=${mdiPlaylistEdit}></ha-svg-icon>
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

        <wa-divider></wa-divider>

        <ha-dropdown-item value="disable" .disabled=${this.disabled}>
          <ha-svg-icon
            slot="icon"
            .path=${
              this.condition.enabled === false
                ? mdiPlayCircleOutline
                : mdiStopCircleOutline
            }
          ></ha-svg-icon>

          ${this._renderOverflowLabel(
            this._localize(
              `ui.panel.config.automation.editor.actions.${this.condition.enabled === false ? "enable" : "disable"}`
            )
          )}
        </ha-dropdown-item>
        <ha-dropdown-item
          variant="danger"
          value="delete"
          .disabled=${this.disabled}
        >
          <ha-svg-icon
            class="warning"
            slot="icon"
            .path=${mdiDelete}
          ></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize("ui.panel.config.automation.editor.actions.delete"),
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
      ${
        !this.optionsInSidebar
          ? html`${
                this._warnings
                  ? html`<ha-automation-editor-warning
                      .localize=${this._localize}
                      .warnings=${this._warnings}
                    >
                    </ha-automation-editor-warning>`
                  : nothing
              }
              <ha-automation-condition-editor
                .hass=${this.hass}
                .condition=${this.condition}
                .description=${
                  this.conditionDescriptions[this.condition.condition]
                }
                .disabled=${this.disabled}
                .yamlMode=${this._yamlMode}
                .uiSupported=${this._uiSupported(
                  this._getType(this.condition, this.conditionDescriptions)
                )}
                .narrow=${this.narrow}
                @ui-mode-not-available=${this._handleUiModeNotAvailable}
              ></ha-automation-condition-editor>`
          : nothing
      }
    `;
  }

  protected render() {
    if (!this.condition) {
      return nothing;
    }

    return html`
      <ha-card
        outlined
        class=${classMap({
          selected: this._selected,
          "building-block":
            this.optionsInSidebar &&
            CONDITION_BUILDING_BLOCKS.includes(this.condition.condition) &&
            !this._collapsed,
        })}
      >
        ${
          this.optionsInSidebar
            ? html`<ha-automation-row
                .disabled=${this.condition.enabled === false}
                .leftChevron=${CONDITION_BUILDING_BLOCKS.includes(
                  this.condition.condition
                )}
                .collapsed=${this._collapsed}
                .selected=${this._selected}
                .highlight=${this.highlight}
                .buildingBlock=${CONDITION_BUILDING_BLOCKS.includes(
                  this.condition.condition
                )}
                .sortSelected=${this.sortSelected}
                .error=${this.pathController.errors.length > 0}
                .dim=${this._testing}
                @click=${this._toggleSidebar}
                @toggle-collapsed=${this._toggleCollapse}
                >${this._renderRow()}
              </ha-automation-row>`
            : html`
                <ha-expansion-panel
                  left-chevron
                  @expanded-changed=${this._expansionPanelChanged}
                >
                  ${this._renderRow()}
                </ha-expansion-panel>
              `
        }
      </ha-card>

      ${
        this.optionsInSidebar &&
        CONDITION_BUILDING_BLOCKS.includes(this.condition.condition)
          ? html`<ha-automation-condition-editor
              class=${this._collapsed ? "hidden" : ""}
              .hass=${this.hass}
              .condition=${this.condition}
              .disabled=${this.disabled}
              .uiSupported=${this._uiSupported(
                this._getType(this.condition, this.conditionDescriptions)
              )}
              indent
              .selected=${this._selected}
              .narrow=${this.narrow}
              @value-changed=${this._onValueChange}
            ></ha-automation-condition-editor>`
          : nothing
      }
    `;
  }

  protected firstUpdated(changedProperties: PropertyValues<this>): void {
    super.firstUpdated(changedProperties);

    if (this.root) {
      this._collapsed = false;
    }
  }

  protected willUpdate(changedProperties: PropertyValues) {
    // on yaml toggle --> clear warnings
    if (changedProperties.has("yamlMode")) {
      this._warnings = undefined;
    }
    if (
      changedProperties.has("condition") &&
      this._warnings &&
      this._yamlMode &&
      isConfigObject(this.condition) &&
      typeof this.condition.condition === "string"
    ) {
      this._warnings = getUiSupportWarnings(
        this._localize,
        `ha-automation-condition-${this.condition.condition}`,
        this.condition
      );
    }
  }

  protected updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    // Controller updates (trigger selection, ID migration, or cleanup) bypass the
    // sidebar's save callback. Refresh its snapshot unless it already has this
    // condition, so ordinary sidebar edits do not reopen it and disrupt focus.
    if (
      changedProperties.has("condition") &&
      this._selected &&
      this.optionsInSidebar &&
      this.condition !== this._sidebarCondition
    ) {
      this._refreshSidebar();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    if (this._testingTimeout !== undefined) {
      clearTimeout(this._testingTimeout);
    }
  }

  private _onValueChange(event: CustomEvent) {
    // reload sidebar if sort, deleted,... happend
    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(event.detail.value);
    }
  }

  private _setClipboard() {
    this._clipboard = {
      ...this._clipboard,
      condition: deepClone(this.condition),
    };
    copyToClipboard(dump(this.condition));
  }

  private _onDisable = () => {
    const enabled = !(this.condition.enabled ?? true);
    const value = { ...this.condition, enabled };
    fireEvent(this, "value-changed", { value });

    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(value); // refresh sidebar
    }

    if (this._yamlMode && !this.optionsInSidebar) {
      this.conditionEditor?.yamlEditor?.setValue(value);
    }
  };

  private _replaceCondition = () => {
    // The sidebar keeps its callback when YAML turns the condition into a group.
    if (!isConditionReplaceable(this.condition)) {
      return;
    }
    if (this.narrow) {
      fireEvent(this, "request-close-sidebar");
    }
    const condition = this.condition;
    const key = getConditionPickerKey(condition, this.conditionDescriptions);
    showAddAutomationElementDialog(this, {
      type: "condition",
      clipboardItem: undefined,
      replacingItemKey: key,
      add: (value, target) => {
        if (value === key && !target) {
          return;
        }
        fireEvent(this, "replace-item", {
          value: portCondition(
            condition,
            createCondition(value, target),
            this._states,
            this._entities,
            this._devices,
            this._areas,
            this.conditionDescriptions
          ),
        });
        showReplacedToast(this, this._localize);
      },
    });
  };

  private _onDelete = () => {
    fireEvent(this, "value-changed", { value: null });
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
  };

  private _switchUiMode() {
    this._yamlMode = false;
  }

  private _switchYamlMode() {
    this._yamlMode = true;
  }

  private _testCondition = async () => {
    if (this._testing && this._testingTimeout === undefined) {
      return;
    }

    if (this._testingTimeout !== undefined) {
      clearTimeout(this._testingTimeout);
    }

    const condition = this.condition;
    const { enabled: _enabled, ...testedCondition } = condition;
    requestAnimationFrame(() => {
      // @ts-ignore is supported in all browsers except firefox
      if (this.scrollIntoViewIfNeeded) {
        // @ts-ignore is supported in all browsers except firefox
        this.scrollIntoViewIfNeeded();
        return;
      }
      this.scrollIntoView();
    });

    let validateResult: Record<"conditions", InvalidConfig | ValidConfig>;
    try {
      validateResult = await validateConfig(this._api.callWS, {
        conditions: testedCondition,
      });
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.automation.editor.conditions.validation_failed"
        ),
      });
      // eslint-disable-next-line no-console
      console.error("Error validating condition", err);
      return;
    }

    // Abort if condition changed.
    if (this.condition !== condition) {
      return;
    }

    if (!validateResult.conditions.valid) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.automation.editor.conditions.invalid_condition"
        ),
        text: validateResult.conditions.error,
      });
      return;
    }

    let result: { result: boolean };
    try {
      result = await testCondition(this._api.callWS, testedCondition);
    } catch (err: any) {
      if (this.condition !== condition) {
        return;
      }

      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.automation.editor.conditions.test_failed"
        ),
        text: err.message,
      });
      return;
    }

    this._testingResult = result.result;
    this._testing = true;
    this._testingTimeout = window.setTimeout(() => {
      this._testing = false;
    }, 2500);
  };

  private _renameCondition = async (): Promise<void> => {
    const alias = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.automation.editor.conditions.change_alias"
      ),
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.conditions.alias"
      ),
      inputWithClear: true,
      inputType: "string",
      placeholder: capitalizeFirstLetter(
        describeCondition(
          this.condition,
          this._entityReg,
          this._localize,
          this._i18n.locale,
          this._config.config,
          this._states,
          this._entities,
          this._formatters,
          { ignoreAlias: true }
        )
      ),
      defaultValue: this.condition.alias,
      confirmText: this._localize("ui.common.submit"),
    });
    if (alias !== null) {
      const value = { ...this.condition };
      if (alias === "") {
        delete value.alias;
      } else {
        value.alias = alias;
      }
      fireEvent(this, "value-changed", {
        value,
      });

      if (this._selected && this.optionsInSidebar) {
        this.openSidebar(value); // refresh sidebar
      } else if (this._yamlMode) {
        this.conditionEditor?.yamlEditor?.setValue(value);
      }
    }
  };

  private _editNoteCondition = async (): Promise<void> => {
    const note = await showPromptDialog(this, {
      title: this._localize(
        `ui.panel.config.automation.editor.note.${this.condition.note ? "edit" : "add"}`
      ),
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.note.label"
      ),
      inputType: "string",
      defaultValue: this.condition.note,
      confirmText: this._localize("ui.common.submit"),
      multiline: true,
    });
    if (note !== null) {
      const value = { ...this.condition };
      if (note === "") {
        delete value.note;
      } else {
        value.note = note;
      }
      fireEvent(this, "value-changed", {
        value,
      });

      if (this._selected && this.optionsInSidebar) {
        this.openSidebar(value); // refresh sidebar
      } else if (this._yamlMode) {
        this.conditionEditor?.yamlEditor?.setValue(value);
      }
    }
  };

  private _duplicateCondition = () => {
    fireEvent(this, "duplicate");
  };

  private _insertAfter = (value: Condition | Condition[]) => {
    if (ensureArray(value).some((val) => !isCondition(val))) {
      return false;
    }
    fireEvent(this, "insert-after", { value });
    return true;
  };

  private _copyCondition = () => {
    this._setClipboard();
    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(); // refresh sidebar
    }
    showEditorToast(this, {
      message: this._localize(
        "ui.panel.config.automation.editor.conditions.copied_to_clipboard"
      ),
      duration: 2000,
    });
  };

  private _cutCondition = () => {
    this._setClipboard();
    fireEvent(this, "value-changed", { value: null });
    if (this._selected) {
      fireEvent(this, "close-sidebar");
    }
    showEditorToast(this, {
      message: this._localize(
        "ui.panel.config.automation.editor.conditions.cut_to_clipboard"
      ),
      duration: 4000,
      action: {
        text: this._localize("ui.common.undo"),
        action: () => {
          fireEvent(window, "undo-change");
        },
      },
    });
  };

  private _pasteCondition = () => {
    const condition = this._clipboard?.condition;
    if (!condition) return;

    fireEvent(this, "paste", { item: condition });
  };

  private _pasteAvailable = () => !!this._clipboard?.condition;

  private _moveUp = () => {
    fireEvent(this, "move-up");
  };

  private _moveDown = () => {
    fireEvent(this, "move-down");
  };

  private _toggleYamlMode = (item?: HTMLElement) => {
    if (this._yamlMode) {
      this._switchUiMode();
    } else {
      this._switchYamlMode();
    }

    if (!this.optionsInSidebar) {
      this.expand();
    } else if (item) {
      this.openSidebar();
    }
  };

  public expand() {
    if (this.optionsInSidebar) {
      this._collapsed = false;
      return;
    }

    this.updateComplete.then(() => {
      this.shadowRoot!.querySelector("ha-expansion-panel")!.expanded = true;
    });
  }

  public collapse() {
    this._collapsed = true;
  }

  public expandAll() {
    this.expand();

    this.conditionEditor?.expandAll();
  }

  public collapseAll() {
    this.collapse();

    this.conditionEditor?.collapseAll();
  }

  private _handleUiModeNotAvailable(ev: CustomEvent) {
    this._warnings = handleStructError(this._localize, ev.detail).warnings;
    if (!this._yamlMode) {
      this._yamlMode = true;
    }
  }

  private _toggleSidebar(ev: Event) {
    ev?.stopPropagation();

    if (this._selected) {
      fireEvent(this, "request-close-sidebar");
      return;
    }
    this.openSidebar();
  }

  public markAsNew(): void {
    this._isNew = true;
  }

  private _expansionPanelChanged(ev: CustomEvent) {
    if (!ev.detail.expanded) {
      this._isNew = false;
    }
  }

  private _buildSidebarConfig(
    sidebarCondition: Condition
  ): ConditionSidebarConfig {
    return {
      type: "condition",
      save: (value) => {
        this._sidebarCondition = value;
        fireEvent(this, "value-changed", { value });
      },
      close: (focus?: boolean) => {
        this._selected = false;
        this._isNew = false;
        fireEvent(this, "close-sidebar");
        if (focus) {
          this.focus();
        }
      },
      replace: isConditionReplaceable(sidebarCondition)
        ? this._replaceCondition
        : undefined,
      rename: () => {
        this._renameCondition();
      },
      editNote: this._editNoteCondition,
      toggleYamlMode: (yamlMode?: boolean) => {
        if (yamlMode === undefined || yamlMode !== this._yamlMode) {
          this._toggleYamlMode();
        }
        this.openSidebar();
      },
      disable: this._onDisable,
      delete: this._onDelete,
      duplicate: this._duplicateCondition,
      insertAfter: this._insertAfter,
      copy: this._copyCondition,
      cut: this._cutCondition,
      paste: this._pasteCondition,
      pasteAvailable: this._pasteAvailable,
      test: this._testCondition,
      config: sidebarCondition,
      uiSupported: this._uiSupported(
        this._getType(sidebarCondition, this.conditionDescriptions)
      ),
      description: this.conditionDescriptions[sidebarCondition.condition],
      yamlMode: this._yamlMode,
    };
  }

  private _refreshSidebar(condition?: Condition): void {
    const sidebarCondition = condition || this.condition;
    this._sidebarCondition = sidebarCondition;
    fireEvent(
      this,
      "refresh-sidebar",
      this._buildSidebarConfig(sidebarCondition)
    );
  }

  public openSidebar(condition?: Condition): void {
    const sidebarCondition = condition || this.condition;
    this._sidebarCondition = sidebarCondition;
    fireEvent(this, "open-sidebar", this._buildSidebarConfig(sidebarCondition));
    this._selected = true;
    this._collapsed = false;

    if (this.narrow) {
      window.setTimeout(() => {
        scrollRowIntoView(this);
      }, 180); // duration of transition of added padding for bottom sheet
    }
  }

  private _getType = memoizeOne(
    (condition: Condition, conditionDescriptions: ConditionDescriptions) => {
      if (condition.condition in conditionDescriptions) {
        return "platform";
      }

      return condition.condition;
    }
  );

  private _uiSupported = memoizeOne(
    (type: string) =>
      customElements.get(`ha-automation-condition-${type}`) !== undefined
  );

  private _toggleCollapse() {
    this._collapsed = !this._collapsed;
  }

  public focus() {
    this._automationRowElement?.focus();
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    ev.stopPropagation();
    const action = ev.detail?.item?.value;

    if (!action) {
      return;
    }

    switch (action) {
      case "test":
        this._testCondition();
        break;
      case "replace":
        this._replaceCondition();
        break;
      case "rename":
        this._renameCondition();
        break;
      case "edit_note":
        this._editNoteCondition();
        break;
      case "duplicate":
        this._duplicateCondition();
        break;
      case "copy":
        this._copyCondition();
        break;
      case "cut":
        this._cutCondition();
        break;
      case "paste":
        this._pasteCondition();
        break;
      case "move_up":
        this._moveUp();
        break;
      case "move_down":
        this._moveDown();
        break;
      case "toggle_yaml_mode":
        this._toggleYamlMode(ev.target as HTMLElement);
        break;
      case "disable":
        this._onDisable();
        break;
      case "delete":
        this._onDelete();
        break;
    }
  }

  static get styles(): CSSResultGroup {
    return [rowStyles, overflowStyles];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-condition-row": HaAutomationConditionRow;
  }
}
