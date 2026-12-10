import type { ContextType } from "@lit/context";
import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiAlertCircleCheck,
  mdiArrowDown,
  mdiArrowUp,
  mdiCheckboxBlankOutline,
  mdiCheckboxOutline,
  mdiCommentEditOutline,
  mdiCommentTextOutline,
  mdiContentCopy,
  mdiContentCut,
  mdiContentPaste,
  mdiDelete,
  mdiDotsVertical,
  mdiPlay,
  mdiPlayCircleOutline,
  mdiPlaylistEdit,
  mdiPlusCircleMultipleOutline,
  mdiRename,
  mdiStopCircleOutline,
  mdiSwapHorizontal,
} from "@mdi/js";
import { provide } from "@lit/context";
import deepClone from "deep-clone-simple";
import type { HassServiceTarget } from "home-assistant-js-websocket";
import { dump } from "js-yaml";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { consume } from "../../../../common/decorators/consume";
import "../trigger/ha-automation-trigger-references";
import { targetExpandGroupContext } from "../../../../components/target-picker/target-expand-group-context";
import { ensureArray } from "../../../../common/array/ensure-array";
import { storage } from "../../../../common/decorators/storage";
import { fireEvent } from "../../../../common/dom/fire_event";
import { preventDefaultStopPropagation } from "../../../../common/dom/prevent_default_stop_propagation";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeObjectId } from "../../../../common/entity/compute_object_id";
import { capitalizeFirstLetter } from "../../../../common/string/capitalize-first-letter";
import { truncateWithEllipsis } from "../../../../common/string/truncate-with-ellipsis";
import { handleStructError } from "../../../../common/structs/handle-errors";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import "../../../../components/automation/ha-automation-condition-live-test";
import "../../../../components/automation/ha-automation-row";
import type { HaAutomationRow } from "../../../../components/automation/ha-automation-row";
import "../../../../components/automation/ha-automation-row-event-chip";
import "../../../../components/ha-card";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-service-icon";
import "../../../../components/ha-tooltip";
import {
  ACTION_BUILDING_BLOCKS,
  ACTION_COMBINED_BLOCKS,
  ACTION_ICONS,
  getAutomationActionType,
  YAML_ONLY_ACTION_TYPES,
} from "../../../../data/action";
import type {
  ActionSidebarConfig,
  AutomationClipboard,
  Condition,
  TriggerCondition,
} from "../../../../data/automation";
import { getRowNote } from "../../../../data/automation";
import type { ConditionDescriptions } from "../../../../data/condition";
import { CONDITION_BUILDING_BLOCKS } from "../../../../data/condition";
import { validateConfig } from "../../../../data/config";
import {
  apiContext,
  areasContext,
  conditionDescriptionsContext,
  configContext,
  devicesContext,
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
import type {
  Action,
  DeviceAction,
  NonConditionAction,
  RepeatAction,
  ServiceAction,
} from "../../../../data/script";
import { isAction } from "../../../../data/script";
import { describeAction } from "../../../../data/script_i18n";
import { portAction } from "../../../../data/automation_replace";
import type { TargetSelector } from "../../../../data/selector";
import { callExecuteScript } from "../../../../data/service";
import {
  showAlertDialog,
  showPromptDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import type { HomeAssistant, HomeAssistantFormatters } from "../../../../types";
import { isMac } from "../../../../util/is_mac";
import {
  createAction,
  getActionPickerKey,
  isActionReplaceable,
} from "../automation-element-config";
import { showEditorToast, showReplacedToast } from "../editor-toast";
import "../ha-automation-editor-warning";
import "../ha-automation-row-options";
import { overflowStyles, rowStyles } from "../styles";
import { showAddAutomationElementDialog } from "../show-add-automation-element-dialog";
import { getUiSupportWarnings } from "../ui-support";
import { getDeviceTarget } from "../target/get_device_target";
import { getEntityTarget } from "../target/get_entity_target";
import "../target/ha-automation-row-targets";
import "./ha-automation-action-editor";
import type HaAutomationActionEditor from "./ha-automation-action-editor";
import "./types/ha-automation-action-choose";
import "./types/ha-automation-action-condition";
import "./types/ha-automation-action-delay";
import "./types/ha-automation-action-device_id";
import "./types/ha-automation-action-event";
import "./types/ha-automation-action-if";
import "./types/ha-automation-action-parallel";
import { getRepeatType } from "./types/ha-automation-action-repeat";
import "./types/ha-automation-action-sequence";
import "./types/ha-automation-action-service";
import "./types/ha-automation-action-set_conversation_response";
import "./types/ha-automation-action-stop";
import "./types/ha-automation-action-wait_for_trigger";
import "./types/ha-automation-action-wait_template";
import { renderCtrlOrCmd } from "../../../../common/keyboard/ctrl-or-cmd";
import { scrollRowIntoView } from "../scroll-row-into-view";
import { AutomationPathController } from "../automation-path";
import { renderRowErrorIcon } from "../automation-error-templates";

export interface ActionElement extends LitElement {
  action: Action;
  expandAll?: () => void;
  collapseAll?: () => void;
}

export const handleChangeEvent = (element: ActionElement, ev: CustomEvent) => {
  ev.stopPropagation();
  const name = (ev.target as any)?.name;
  if (!name) {
    return;
  }
  const newVal = ev.detail?.value || (ev.target as any).value;

  if ((element.action[name] || "") === newVal) {
    return;
  }

  let newAction: Action;
  if (!newVal) {
    newAction = { ...element.action };
    delete newAction[name];
  } else {
    newAction = { ...element.action, [name]: newVal };
  }
  fireEvent(element, "value-changed", { value: newAction });
};

const getWaitTemplateCondition = (template: unknown): Condition | undefined =>
  typeof template === "string" && template.trim()
    ? {
        condition: "template",
        value_template: template,
      }
    : undefined;

@customElement("ha-automation-action-row")
export default class HaAutomationActionRow extends LitElement {
  // Conditions don't expand the groups their targets name; other actions do.
  @provide({ context: targetExpandGroupContext })
  @state()
  protected _targetExpandGroup = true;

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

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @property({ attribute: false }) public action!: Action;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public root = false;

  @property({ attribute: false }) public index!: number;

  @property({ type: Boolean }) public first?: boolean;

  @property({ type: Boolean }) public last?: boolean;

  @property({ type: Boolean }) public highlight?: boolean;

  @property({ type: Boolean, attribute: "sidebar" })
  public optionsInSidebar = false;

  @property({ type: Boolean, attribute: "sort-selected" })
  public sortSelected = false;

  protected readonly pathController = new AutomationPathController(this, {
    segment: () => [this.index],
    row: () => (this.optionsInSidebar ? this : undefined),
  });

  @storage({
    key: "automationClipboard",
    state: false,
    subscribe: true,
    storage: "sessionStorage",
  })
  public _clipboard?: AutomationClipboard;

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg: EntityRegistryEntry[] = [];

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state() private _uiModeAvailable = true;

  @state() private _yamlMode = false;

  @state() private _selected = false;

  @state() private _collapsed = true;

  @state() private _isNew = false;

  @state() private _warnings?: string[];

  @state()
  @consume({ context: manifestsContext, subscribe: true })
  private _manifests?: DomainManifestLookup;

  @state()
  @consume({ context: conditionDescriptionsContext, subscribe: true })
  private _conditionDescriptions?: ConditionDescriptions;

  @state() private _running = false;

  @state() private _runResult?: {
    variant: "success" | "danger" | "neutral";
    title: string;
    details?: string;
  };

  @query("ha-automation-action-editor")
  private _actionEditor?: HaAutomationActionEditor;

  @query("ha-automation-row")
  private _automationRowElement?: HaAutomationRow;

  private _runResultTimeout?: number;

  private _sidebarAction?: Action;

  get selected() {
    return this._selected;
  }

  get collapsed() {
    return this._collapsed;
  }

  protected firstUpdated(changedProperties: PropertyValues<this>): void {
    super.firstUpdated(changedProperties);

    if (this.root) {
      this._collapsed = false;
    }
  }

  protected willUpdate(changedProperties: PropertyValues) {
    if (changedProperties.has("yamlMode")) {
      this._warnings = undefined;
    }
    if (!changedProperties.has("action")) {
      return;
    }
    const type = getAutomationActionType(this.action);
    this._targetExpandGroup = type !== "condition";
    if (this._warnings && this._yamlMode && type) {
      this._warnings = getUiSupportWarnings(
        this._localize,
        `ha-automation-action-${type}`,
        this.action
      );
    }
    this._uiModeAvailable =
      type !== undefined && !YAML_ONLY_ACTION_TYPES.has(type as any);
    if (!this._uiModeAvailable && !this._yamlMode) {
      this._yamlMode = true;
    }
  }

  protected updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    // Controller updates (trigger selection, ID migration, or cleanup) bypass the
    // sidebar's save callback. Refresh its snapshot unless it already has this
    // action, so ordinary sidebar edits do not reopen it and disrupt focus.
    if (
      changedProperties.has("action") &&
      this._selected &&
      this.optionsInSidebar &&
      this.action !== this._sidebarAction
    ) {
      this._refreshSidebar();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();

    if (this._runResultTimeout) {
      clearTimeout(this._runResultTimeout);
    }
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
    const type = getAutomationActionType(this.action);

    const action = type === "service" && (this.action as ServiceAction).action;

    const actionHasTarget =
      action &&
      "target" in
        (this._services?.[computeDomain(action)]?.[computeObjectId(action)] ||
          {}) &&
      // special case for reload config entry as it has an optional target but mainly uses entry_id
      ((this.action as ServiceAction).action !==
        "homeassistant.reload_config_entry" ||
        !(this.action as ServiceAction).data?.entry_id);

    const target = actionHasTarget
      ? this._extractTargets(this.action as ServiceAction)
      : type === "device_id" && (this.action as DeviceAction).device_id
        ? { device_id: (this.action as DeviceAction).device_id }
        : type === "condition"
          ? this._extractConditionTarget(this.action as Condition)
          : undefined;

    const waitTemplateCondition =
      type === "wait_template" && "wait_template" in this.action
        ? this._waitTemplateCondition(this.action.wait_template)
        : undefined;

    const serviceTargetSpec =
      type === "condition"
        ? this._conditionDescriptions?.[(this.action as Condition).condition]
            ?.target
        : type === "service" && action
          ? this._services?.[computeDomain(action)]?.[computeObjectId(action)]
              ?.target
          : undefined;

    const note = getRowNote(this.action.note);

    const liveTestCondition = !this.optionsInSidebar
      ? undefined
      : waitTemplateCondition ||
        (type === "condition" &&
        (this.action as Condition).condition !== "trigger"
          ? (this.action as Condition)
          : undefined);

    return html`
      ${
        type === "service" && "action" in this.action && this.action.action
          ? html`
              <ha-service-icon
                slot="leading-icon"
                class="action-icon"
                .service=${this.action.action}
              ></ha-service-icon>
            `
          : liveTestCondition
            ? html`<ha-automation-condition-live-test
                id="condition-icon"
                slot="leading-icon"
                .condition=${liveTestCondition}
              >
                <ha-svg-icon
                  class="action-icon"
                  .path=${ACTION_ICONS[type!]}
                ></ha-svg-icon>
              </ha-automation-condition-live-test>`
            : html`
                <ha-svg-icon
                  slot="leading-icon"
                  class="action-icon"
                  .path=${ACTION_ICONS[type!]}
                ></ha-svg-icon>
              `
      }
      <h3 slot="header">
        ${capitalizeFirstLetter(
          describeAction(
            this.action,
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
        )}
        ${
          target !== undefined || (actionHasTarget && !this._isNew)
            ? this._renderTargets(
                target,
                actionHasTarget && !this._isNew,
                serviceTargetSpec,
                type !== "device_id"
              )
            : nothing
        }
        ${
          type === "wait_template" || type === "wait_for_trigger"
            ? html`<ha-automation-row-options
                .config=${this.action}
              ></ha-automation-row-options>`
            : nothing
        }
        ${
          this._isTriggerConditionAction(type)
            ? html` <ha-automation-trigger-references
                .condition=${this.action as TriggerCondition}
              ></ha-automation-trigger-references>`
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
                ></ha-svg-icon
                ><ha-tooltip for="note-icon"
                  ><p>${truncateWithEllipsis(note, 250)}</p></ha-tooltip
                >
              `
            : nothing
        }
        ${
          type !== "condition" &&
          (this.action as NonConditionAction).continue_on_error === true
            ? html`<ha-svg-icon
                  id="svg-icon"
                  .path=${mdiAlertCircleCheck}
                ></ha-svg-icon>
                <ha-tooltip for="svg-icon">
                  ${this._localize(
                    "ui.panel.config.automation.editor.actions.continue_on_error_description"
                  )}
                </ha-tooltip>`
            : nothing
        }
      </h3>
      <ha-automation-row-event-chip
        .show=${this.action.enabled === false && !this._running}
        slot="event"
        variant="neutral"
        class="event-chip"
        aria-live="polite"
      >
        ${this._localize("ui.panel.config.automation.editor.actions.disabled")}
      </ha-automation-row-event-chip>

      <ha-automation-row-event-chip
        .show=${this._running}
        .variant=${this._runResult?.variant}
        slot="event"
        aria-live="polite"
        .interactive=${!!this._runResult?.details}
        class="event-chip"
        @click=${this._showRunResultDetails}
        @keydown=${this._showRunResultDetails}
      >
        ${this._runResult?.title}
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
        ></ha-icon-button>

        <ha-dropdown-item value="run">
          <ha-svg-icon slot="icon" .path=${mdiPlay}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize("ui.panel.config.automation.editor.actions.run")
          )}
        </ha-dropdown-item>
        ${
          isActionReplaceable(this.action)
            ? html`<ha-dropdown-item value="replace" .disabled=${this.disabled}>
                <ha-svg-icon
                  slot="icon"
                  .path=${mdiSwapHorizontal}
                ></ha-svg-icon>
                ${this._renderOverflowLabel(
                  this._localize(
                    "ui.panel.config.automation.editor.actions.replace"
                  )
                )}
              </ha-dropdown-item>`
            : nothing
        }
        <ha-dropdown-item value="rename" .disabled=${this.disabled}>
          <ha-svg-icon slot="icon" .path=${mdiRename}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize("ui.panel.config.automation.editor.triggers.rename")
          )}
        </ha-dropdown-item>
        <ha-dropdown-item value="edit_note">
          <ha-svg-icon slot="icon" .path=${mdiCommentEditOutline}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize(
              `ui.panel.config.automation.editor.note.${this.action.note ? "edit" : "add"}`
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
          <ha-svg-icon slot="icon" .path=${mdiContentCopy}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize("ui.panel.config.automation.editor.triggers.copy"),
            html`<span class="shortcut">
              <span>${renderCtrlOrCmd(this._localize)}</span>
              <span>+</span>
              <span>C</span>
            </span>`
          )}
        </ha-dropdown-item>

        <ha-dropdown-item value="cut" .disabled=${this.disabled}>
          <ha-svg-icon slot="icon" .path=${mdiContentCut}></ha-svg-icon>
          ${this._renderOverflowLabel(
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

        <ha-dropdown-item
          value="toggle_yaml_mode"
          .disabled=${!this._uiModeAvailable || !!this._warnings}
        >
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
              this.action.enabled === false
                ? mdiPlayCircleOutline
                : mdiStopCircleOutline
            }
          ></ha-svg-icon>

          ${this._renderOverflowLabel(
            this._localize(
              `ui.panel.config.automation.editor.actions.${this.action.enabled === false ? "enable" : "disable"}`
            )
          )}
        </ha-dropdown-item>

        ${
          type !== "condition"
            ? html`<ha-dropdown-item
                  value="continue_on_error"
                  .disabled=${this.disabled}
                >
                  <ha-svg-icon
                    slot="icon"
                    .path=${
                      (this.action as NonConditionAction).continue_on_error
                        ? mdiCheckboxOutline
                        : mdiCheckboxBlankOutline
                    }
                  ></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      `ui.panel.config.automation.editor.actions.continue_on_error`
                    )
                  )}
                </ha-dropdown-item>
                <wa-divider></wa-divider>`
            : nothing
        }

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
              <ha-automation-action-editor
                .hass=${this.hass}
                .action=${this.action}
                .disabled=${this.disabled}
                .yamlMode=${this._yamlMode}
                .narrow=${this.narrow}
                .uiSupported=${this._uiSupported(type!)}
                @ui-mode-not-available=${this._handleUiModeNotAvailable}
              ></ha-automation-action-editor>`
          : nothing
      }
    `;
  }

  private _isTriggerConditionAction(
    type: ReturnType<typeof getAutomationActionType>
  ) {
    return (
      type === "condition" && (this.action as Condition).condition === "trigger"
    );
  }

  protected render() {
    if (!this.action) return nothing;

    const type = getAutomationActionType(this.action);

    const blockType =
      type === "repeat"
        ? `repeat_${getRepeatType((this.action as RepeatAction).repeat)}`
        : type;

    return html`
      <ha-card outlined>
        ${
          this.optionsInSidebar
            ? html`<ha-automation-row
                .disabled=${this.action.enabled === false}
                .leftChevron=${
                  [
                    ...ACTION_BUILDING_BLOCKS,
                    ...ACTION_COMBINED_BLOCKS,
                  ].includes(blockType!) ||
                  (blockType === "condition" &&
                    CONDITION_BUILDING_BLOCKS.includes(
                      (this.action as Condition).condition
                    ))
                }
                .collapsed=${this._collapsed}
                .selected=${this._selected}
                .highlight=${this.highlight}
                .buildingBlock=${[
                  ...ACTION_BUILDING_BLOCKS,
                  ...ACTION_COMBINED_BLOCKS,
                ].includes(blockType!)}
                .sortSelected=${this.sortSelected}
                .error=${this.pathController.errors.length > 0}
                .dim=${this._running}
                @click=${this._toggleSidebar}
                @toggle-collapsed=${this._toggleCollapse}
                >${this._renderRow()}</ha-automation-row
              >`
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
        ([...ACTION_BUILDING_BLOCKS, ...ACTION_COMBINED_BLOCKS].includes(
          blockType!
        ) ||
          (blockType === "condition" &&
            CONDITION_BUILDING_BLOCKS.includes(
              (this.action as Condition).condition
            )))
          ? html`<ha-automation-action-editor
              class=${this._collapsed ? "hidden" : ""}
              .hass=${this.hass}
              .action=${this.action}
              .narrow=${this.narrow}
              .disabled=${this.disabled}
              .uiSupported=${this._uiSupported(type!)}
              indent
              .selected=${this._selected}
              @value-changed=${this._onValueChange}
            ></ha-automation-action-editor>`
          : nothing
      }
    `;
  }

  private _extractTargets(action: ServiceAction): HassServiceTarget {
    if (action.target) {
      return action.target;
    }

    // legacy support for entity_id
    if (action.entity_id) {
      return { entity_id: action.entity_id };
    }
    return {};
  }

  private _extractConditionTarget(
    condition: Condition
  ): HassServiceTarget | undefined {
    if (typeof condition !== "object") {
      return undefined;
    }
    if ("target" in condition && condition.target) {
      return condition.target;
    }
    if (
      (condition.condition === "state" ||
        condition.condition === "numeric_state") &&
      "entity_id" in condition
    ) {
      return getEntityTarget(condition.entity_id);
    }
    if (condition.condition === "device" && "device_id" in condition) {
      return getDeviceTarget(condition.device_id as string);
    }
    return undefined;
  }

  private _renderTargets = memoizeOne(
    (
      target?: HassServiceTarget,
      targetRequired = false,
      targetSpec?: TargetSelector["target"],
      interactive = false
    ) =>
      html`<ha-automation-row-targets
        .target=${target}
        .targetRequired=${targetRequired}
        .selector=${targetSpec ? { target: targetSpec } : undefined}
        .interactive=${interactive}
      ></ha-automation-row-targets>`
  );

  private _onValueChange(event: CustomEvent) {
    // reload sidebar if sort, deleted,... happend
    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(event.detail.value);
    }
  }

  private _setClipboard() {
    this._clipboard = {
      ...this._clipboard,
      action: deepClone(this.action),
    };
    let action = this.action;
    if ("sequence" in action) {
      action = { ...this.action, metadata: {} };
    }
    copyToClipboard(dump(action));
  }

  private _waitTemplateCondition = memoizeOne(getWaitTemplateCondition);

  private _onDisable = () => {
    const enabled = !(this.action.enabled ?? true);
    const value = { ...this.action, enabled };
    fireEvent(this, "value-changed", { value });

    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(value); // refresh sidebar
    }

    if (this._yamlMode && !this.optionsInSidebar) {
      this._actionEditor?.yamlEditor?.setValue(value);
    }
  };

  private _continueOnError = () => {
    const value = { ...this.action };

    if ((value as NonConditionAction).continue_on_error) {
      delete (value as NonConditionAction).continue_on_error;
    } else {
      (value as NonConditionAction).continue_on_error = true;
    }

    fireEvent(this, "value-changed", { value });

    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(value); // refresh sidebar
    }
    if (this._yamlMode && !this.optionsInSidebar) {
      this._actionEditor?.yamlEditor?.setValue(value);
    }
  };

  private _runAction = async () => {
    if (this._runResultTimeout) {
      clearTimeout(this._runResultTimeout);
    }

    requestAnimationFrame(() => {
      // @ts-ignore is supported in all browsers except firefox
      if (this.scrollIntoViewIfNeeded) {
        // @ts-ignore is supported in all browsers except firefox
        this.scrollIntoViewIfNeeded();
        return;
      }
      this.scrollIntoView();
    });

    this._running = false;
    this._runResult = undefined;

    const { enabled: _enabled, ...action } = this.action;

    const validated = await validateConfig(this._api.callWS, {
      actions: action,
    });

    if (!validated.actions.valid) {
      this._runResult = {
        variant: "danger",
        title: this._localize(
          "ui.panel.config.automation.editor.actions.invalid_action"
        ),
        details: validated.actions.error,
      };
    } else {
      const runTimeout = setTimeout(() => {
        this._runResult = {
          variant: "neutral",
          title: `${this._localize(
            "ui.panel.config.automation.editor.actions.running_action"
          )}...`,
        };

        this._running = true;
      }, 500);

      try {
        await callExecuteScript(this._api.callWS, action);
        clearTimeout(runTimeout);
      } catch (err: any) {
        clearTimeout(runTimeout);
        this._runResult = {
          variant: "danger",
          title: this._localize(
            "ui.panel.config.automation.editor.actions.run_action_error"
          ),
          details: err.message || err,
        };
      }
    }

    if (!this._runResult || this._runResult.variant === "neutral") {
      this._runResult = {
        variant: "success",
        title: this._localize(
          "ui.panel.config.automation.editor.actions.run_action_success"
        ),
      };
    }

    this._running = true;

    this._runResultTimeout = window.setTimeout(() => {
      this._running = false;
    }, 2500);
  };

  private _showRunResultDetails = (ev: Event) => {
    if (!this._runResult?.details) {
      return;
    }

    if (ev instanceof KeyboardEvent) {
      if (ev.key !== "Enter" && ev.key !== " ") {
        return;
      }
    }
    ev.stopPropagation();

    showAlertDialog(this, {
      title: this._runResult!.title,
      text: this._runResult!.details,
    });
  };

  private _replaceAction = () => {
    // The sidebar keeps its callback when YAML turns the action into a block.
    if (!isActionReplaceable(this.action)) {
      return;
    }
    if (this.narrow) {
      fireEvent(this, "request-close-sidebar");
    }
    const action = this.action;
    const key = getActionPickerKey(action);
    showAddAutomationElementDialog(this, {
      type: "action",
      clipboardItem: undefined,
      replacingItemKey: key,
      add: (value, target) => {
        if (value === key && !target) {
          return;
        }
        fireEvent(this, "replace-item", {
          value: portAction(
            action,
            createAction(value, target),
            this._states,
            this._entities,
            this._devices,
            this._areas,
            this._services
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

  private _renameAction = async (): Promise<void> => {
    const alias = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.automation.editor.actions.change_alias"
      ),
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.actions.alias"
      ),
      inputWithClear: true,
      inputType: "string",
      placeholder: capitalizeFirstLetter(
        describeAction(
          this.action,
          this._entityReg,
          this._localize,
          this._i18n.locale,
          this._config.config,
          this._states,
          this._entities,
          this._services,
          this._formatters,
          undefined,
          { ignoreAlias: true },
          this._manifests
        )
      ),
      defaultValue: this.action.alias,
      confirmText: this._localize("ui.common.submit"),
    });
    if (alias !== null) {
      const value = { ...this.action };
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
        this._actionEditor?.yamlEditor?.setValue(value);
      }
    }
  };

  private _editNoteAction = async (): Promise<void> => {
    const note = await showPromptDialog(this, {
      title: this._localize(
        `ui.panel.config.automation.editor.note.${this.action.note ? "edit" : "add"}`
      ),
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.note.label"
      ),
      inputType: "string",
      defaultValue: this.action.note,
      confirmText: this._localize("ui.common.submit"),
      multiline: true,
    });
    if (note !== null) {
      const value = { ...this.action };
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
        this._actionEditor?.yamlEditor?.setValue(value);
      }
    }
  };

  private _duplicateAction = () => {
    fireEvent(this, "duplicate");
  };

  private _insertAfter = (value: Action | Action[]) => {
    if (ensureArray(value).some((val) => !isAction(val))) {
      return false;
    }
    fireEvent(this, "insert-after", { value });
    return true;
  };

  private _copyAction = () => {
    this._setClipboard();
    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(); // refresh sidebar
    }
    showEditorToast(this, {
      message: this._localize(
        "ui.panel.config.automation.editor.actions.copied_to_clipboard"
      ),
      duration: 2000,
    });
  };

  private _cutAction = () => {
    this._setClipboard();
    fireEvent(this, "value-changed", { value: null });
    if (this._selected) {
      fireEvent(this, "close-sidebar");
    }
    showEditorToast(this, {
      message: this._localize(
        "ui.panel.config.automation.editor.actions.cut_to_clipboard"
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

  private _pasteAction = () => {
    const action = this._clipboard?.action;
    if (!action) return;

    fireEvent(this, "paste", { item: action });
  };

  private _pasteAvailable = () => !!this._clipboard?.action;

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

  private _handleUiModeNotAvailable(ev: CustomEvent) {
    this._warnings = handleStructError(this._localize, ev.detail).warnings;
    if (!this._yamlMode) {
      this._yamlMode = true;
    }
  }

  private _expansionPanelChanged(ev: CustomEvent) {
    if (!ev.detail.expanded) {
      this._isNew = false;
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

  private _buildSidebarConfig(sidebarAction: Action): ActionSidebarConfig {
    const actionType = getAutomationActionType(sidebarAction);

    return {
      type: "action",
      save: (value) => {
        this._sidebarAction = value;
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
      replace: isActionReplaceable(sidebarAction)
        ? this._replaceAction
        : undefined,
      rename: () => {
        this._renameAction();
      },
      editNote: this._editNoteAction,
      toggleYamlMode: (yamlMode?: boolean) => {
        if (yamlMode === undefined || yamlMode !== this._yamlMode) {
          this._toggleYamlMode();
        }
        this.openSidebar();
      },
      disable: this._onDisable,
      continueOnError: this._continueOnError,
      delete: this._onDelete,
      copy: this._copyAction,
      cut: this._cutAction,
      paste: this._pasteAction,
      pasteAvailable: this._pasteAvailable,
      duplicate: this._duplicateAction,
      insertAfter: this._insertAfter,
      run: this._runAction,
      config: {
        action: sidebarAction,
      },
      uiSupported: actionType ? this._uiSupported(actionType) : false,
      yamlMode: this._yamlMode,
    };
  }

  private _refreshSidebar(action?: Action): void {
    const sidebarAction = action ?? this.action;
    this._sidebarAction = sidebarAction;
    fireEvent(this, "refresh-sidebar", this._buildSidebarConfig(sidebarAction));
  }

  public openSidebar(action?: Action): void {
    const sidebarAction = action ?? this.action;
    this._sidebarAction = sidebarAction;
    fireEvent(this, "open-sidebar", this._buildSidebarConfig(sidebarAction));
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

    this.updateComplete.then(() => {
      this.shadowRoot!.querySelector("ha-expansion-panel")!.expanded = true;
    });
  }

  public collapse() {
    if (this.optionsInSidebar) {
      this._collapsed = true;
      return;
    }

    this.updateComplete.then(() => {
      this.shadowRoot!.querySelector("ha-expansion-panel")!.expanded = false;
    });
  }

  public expandAll() {
    this.expand();

    this._actionEditor?.expandAll();
  }

  public collapseAll() {
    this.collapse();

    this._actionEditor?.collapseAll();
  }

  private _uiSupported = memoizeOne(
    (type: string) =>
      customElements.get(`ha-automation-action-${type}`) !== undefined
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
      case "run":
        this._runAction();
        break;
      case "replace":
        this._replaceAction();
        break;
      case "rename":
        this._renameAction();
        break;
      case "edit_note":
        this._editNoteAction();
        break;
      case "duplicate":
        this._duplicateAction();
        break;
      case "copy":
        this._copyAction();
        break;
      case "cut":
        this._cutAction();
        break;
      case "paste":
        this._pasteAction();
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
      case "continue_on_error":
        this._continueOnError();
        break;
      case "delete":
        this._onDelete();
        break;
    }
  }

  static styles = [
    rowStyles,
    overflowStyles,
    css`
      ha-svg-icon#svg-icon {
        --icon-primary-color: var(--ha-color-fill-neutral-loud-active);
      }
      ha-svg-icon#svg-icon:hover {
        --icon-primary-color: var(--ha-color-fill-neutral-loud-hover);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-action-row": HaAutomationActionRow;
  }
}
