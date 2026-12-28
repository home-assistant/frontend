import { type ContextType, provide } from "@lit/context";
import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiCommentEditOutline,
  mdiCommentTextOutline,
  mdiContentCopy,
  mdiContentCut,
  mdiContentPaste,
  mdiDelete,
  mdiDotsVertical,
  mdiIdentifier,
  mdiPlayCircleOutline,
  mdiPlaylistEdit,
  mdiPlusCircleMultipleOutline,
  mdiRename,
  mdiStopCircleOutline,
  mdiSwapHorizontal,
} from "@mdi/js";
import type {
  HassServiceTarget,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import { dump } from "js-yaml";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { consume } from "../../../../common/decorators/consume";
import { ensureArray } from "../../../../common/array/ensure-array";
import { storage } from "../../../../common/decorators/storage";
import { fireEvent } from "../../../../common/dom/fire_event";
import { preventDefaultStopPropagation } from "../../../../common/dom/prevent_default_stop_propagation";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import { capitalizeFirstLetter } from "../../../../common/string/capitalize-first-letter";
import { truncateWithEllipsis } from "../../../../common/string/truncate-with-ellipsis";
import { handleStructError } from "../../../../common/structs/handle-errors";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import { debounce } from "../../../../common/util/debounce";
import "../../../../components/automation/ha-automation-row";
import type { HaAutomationRow } from "../../../../components/automation/ha-automation-row";
import "../../../../components/automation/ha-automation-row-event-chip";
import type { HaAutomationRowEventChip } from "../../../../components/automation/ha-automation-row-event-chip";
import "../../../../components/ha-alert";
import "../../../../components/ha-card";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-tooltip";
import { TRIGGER_ICONS } from "../../../../components/ha-trigger-icon";
import type {
  AutomationClipboard,
  PlatformTrigger,
  Trigger,
  TriggerList,
  TriggerSidebarConfig,
} from "../../../../data/automation";
import {
  getRowNote,
  isTrigger,
  subscribeTrigger,
} from "../../../../data/automation";
import { describeTrigger } from "../../../../data/automation_i18n";
import { portTrigger } from "../../../../data/automation_replace";
import { validateConfig } from "../../../../data/config";
import {
  apiContext,
  areasContext,
  configContext,
  connectionContext,
  devicesContext,
  entitiesContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { EntityRegistryEntry } from "../../../../data/entity/entity_registry";
import type { TargetSelector } from "../../../../data/selector";
import type { TriggerDescriptions } from "../../../../data/trigger";
import { isTriggerList } from "../../../../data/trigger";
import {
  showAlertDialog,
  showPromptDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import type { HomeAssistantFormatters } from "../../../../types";
import { documentationUrl } from "../../../../util/documentation-url";
import { isMac } from "../../../../util/is_mac";
import {
  createTrigger,
  getTriggerPickerKey,
  isTriggerReplaceable,
} from "../automation-element-config";
import { showEditorToast, showReplacedToast } from "../editor-toast";
import "../ha-automation-editor-warning";
import "../ha-automation-row-options";
import "../ha-automation-row-threshold";
import { overflowStyles, rowStyles } from "../styles";
import { showAddAutomationElementDialog } from "../show-add-automation-element-dialog";
import { getUiSupportWarnings, isConfigObject } from "../ui-support";
import { getDeviceTarget } from "../target/get_device_target";
import { getEntityTarget } from "../target/get_entity_target";
import "../target/ha-automation-row-targets";
import {
  automationTriggerContext,
  hasCustomTriggerId,
  type AutomationTriggerContext,
} from "./automation-trigger-id";
import "./ha-automation-trigger-editor";
import type HaAutomationTriggerEditor from "./ha-automation-trigger-editor";
import "./types/ha-automation-trigger-calendar";
import "./types/ha-automation-trigger-conversation";
import "./types/ha-automation-trigger-device";
import "./types/ha-automation-trigger-event";
import "./types/ha-automation-trigger-geo_location";
import "./types/ha-automation-trigger-homeassistant";
import "./types/ha-automation-trigger-list";
import "./types/ha-automation-trigger-numeric_state";
import "./types/ha-automation-trigger-persistent_notification";
import "./types/ha-automation-trigger-platform";
import "./types/ha-automation-trigger-state";
import "./types/ha-automation-trigger-sun";
import "./types/ha-automation-trigger-tag";
import "./types/ha-automation-trigger-template";
import "./types/ha-automation-trigger-time";
import "./types/ha-automation-trigger-time_pattern";
import "./types/ha-automation-trigger-webhook";
import "./types/ha-automation-trigger-zone";
import { renderCtrlOrCmd } from "../../../../common/keyboard/ctrl-or-cmd";
import { scrollRowIntoView } from "../scroll-row-into-view";
import { AutomationPathController } from "../automation-path";
import { renderRowErrorIcon } from "../automation-error-templates";
import { targetExpandGroupContext } from "../../../../components/target-picker/target-expand-group-context";

export interface TriggerElement extends LitElement {
  trigger: Trigger;
}

export const handleChangeEvent = (element: TriggerElement, ev: CustomEvent) => {
  ev.stopPropagation();
  const name = (ev.currentTarget as any)?.name;
  if (!name) {
    return;
  }
  const newVal = ev.detail?.value || (ev.currentTarget as any)?.value;

  if ((element.trigger[name] || "") === newVal) {
    return;
  }

  let newTrigger: Trigger;
  if (newVal === undefined || newVal === "") {
    newTrigger = { ...element.trigger };
    delete newTrigger[name];
  } else {
    newTrigger = { ...element.trigger, [name]: newVal };
  }
  fireEvent(element, "value-changed", { value: newTrigger });
};

@customElement("ha-automation-trigger-row")
export default class HaAutomationTriggerRow extends LitElement {
  // Triggers and conditions don't expand the groups their targets name.
  @provide({ context: targetExpandGroupContext })
  protected _targetExpandGroup = false;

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

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @property({ attribute: false }) public trigger!: Trigger;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public first?: boolean;

  @property({ type: Boolean }) public last?: boolean;

  @property({ attribute: false }) public index!: number;

  @property({ type: Boolean }) public highlight?: boolean;

  @property({ type: Boolean, attribute: "sidebar" })
  public optionsInSidebar = false;

  @property({ type: Boolean, attribute: "sort-selected" })
  public sortSelected = false;

  protected readonly pathController = new AutomationPathController(this, {
    segment: () => [this.index],
    row: () => (this.optionsInSidebar ? this : undefined),
  });

  @state() private _yamlMode = false;

  @state() private _triggered = false;

  @state() private _selected = false;

  @state() private _isNew = false;

  @state() private _warnings?: string[];

  @property({ attribute: false })
  public triggerDescriptions: TriggerDescriptions = {};

  @property({ type: Boolean }) public narrow = false;

  @query("ha-automation-trigger-editor")
  public triggerEditor?: HaAutomationTriggerEditor;

  @query("ha-automation-row")
  private _automationRowElement?: HaAutomationRow;

  @query(".triggered-chip")
  private _eventChipElement?: HaAutomationRowEventChip;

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

  @state()
  @consume({ context: automationTriggerContext, subscribe: true })
  private _triggers?: AutomationTriggerContext;

  get selected() {
    return this._selected;
  }

  private _triggerUnsub?: Promise<UnsubscribeFunc>;

  private _triggeredResult?: Record<string, unknown>;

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
    const triggerOption = this._triggers?.options.find(
      (option) => option.trigger === this.trigger
    );
    const triggerIndex = triggerOption?.index;
    const type = this._getType(this.trigger, this.triggerDescriptions);

    const supported = this._uiSupported(type);

    const yamlMode = this._yamlMode || !supported;

    const descriptionHasTarget =
      type === "platform" &&
      "target" in
        this.triggerDescriptions[(this.trigger as PlatformTrigger).trigger];

    const hasEntityTarget = type === "state" || type === "numeric_state";

    const target = this._getTarget(type, descriptionHasTarget, hasEntityTarget);

    const targetRequired =
      (descriptionHasTarget || hasEntityTarget) && !this._isNew;

    const triggerTargetSpec =
      type === "platform"
        ? this.triggerDescriptions[(this.trigger as PlatformTrigger).trigger]
            ?.target
        : undefined;

    const note =
      type !== "list"
        ? getRowNote((this.trigger as Exclude<Trigger, TriggerList>).note)
        : undefined;

    return html`
      <div slot="leading-icon" class="trigger-leading">
        ${
          triggerIndex !== undefined
            ? html`
                <span
                  id="trigger-index-badge-${triggerIndex}"
                  tabindex=${this._triggers?.showIndices ? "0" : "-1"}
                  class="trigger-index-badge ${
                    this._triggers?.showIndices ? "" : "hidden"
                  }"
                  aria-label=${this._localize(
                    "ui.panel.config.automation.editor.triggers.trigger_index_aria_label",
                    { number: triggerIndex + 1 }
                  )}
                  aria-hidden=${this._triggers?.showIndices ? "false" : "true"}
                  >${triggerIndex + 1}</span
                >
                ${
                  this._triggers?.showIndices
                    ? html`<ha-tooltip for="trigger-index-badge-${triggerIndex}"
                        ><p>
                          ${this._localize(
                            "ui.panel.config.automation.editor.triggers.trigger_index_tooltip"
                          )}
                        </p></ha-tooltip
                      >`
                    : nothing
                }
              `
            : nothing
        }
        ${
          type === "list"
            ? html`<ha-svg-icon
                class="trigger-icon"
                .path=${TRIGGER_ICONS[type]}
              ></ha-svg-icon>`
            : html`<ha-trigger-icon
                .trigger=${
                  (this.trigger as Exclude<Trigger, TriggerList>).trigger
                }
              ></ha-trigger-icon>`
        }
      </div>
      <h3 slot="header">
        ${capitalizeFirstLetter(
          describeTrigger(
            this.trigger,
            this._entityReg,
            this._localize,
            this._i18n.locale,
            this._config.config,
            this._states,
            this._entities,
            this._formatters
          )
        )}
        ${
          type === "platform"
            ? html`<ha-automation-row-threshold
                  .config=${this.trigger}
                  .description=${
                    this.triggerDescriptions[
                      (this.trigger as PlatformTrigger).trigger
                    ]
                  }
                ></ha-automation-row-threshold>
                <ha-automation-row-options
                  .config=${this.trigger}
                ></ha-automation-row-options>`
            : nothing
        }
        ${
          target !== undefined || targetRequired
            ? this._renderTargets(
                target,
                targetRequired,
                triggerTargetSpec,
                type !== "device"
              )
            : nothing
        }
        ${
          triggerOption && hasCustomTriggerId(triggerOption)
            ? html`<span class="trigger-id">${triggerOption.id}</span>`
            : nothing
        }
        ${
          note
            ? html`
                <ha-svg-icon
                  tabindex="0"
                  id="note-icon"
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
      <ha-automation-row-event-chip
        .show=${
          "enabled" in this.trigger &&
          this.trigger.enabled === false &&
          !this._triggered
        }
        slot="event"
        variant="neutral"
        class="event-chip"
        aria-live="polite"
      >
        ${this._localize("ui.panel.config.automation.editor.actions.disabled")}
      </ha-automation-row-event-chip>

      <ha-automation-row-event-chip
        .show=${this._triggered}
        slot="event"
        class="event-chip triggered-chip"
        interactive
        aria-live="polite"
        @click=${this._showTriggeredInfo}
        @keydown=${this._showTriggeredInfo}
      >
        ${this._localize(
          "ui.panel.config.automation.editor.triggers.triggered"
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
        ></ha-icon-button>
        ${
          isTriggerReplaceable(this.trigger)
            ? html`<ha-dropdown-item value="replace" .disabled=${this.disabled}>
                <ha-svg-icon
                  slot="icon"
                  .path=${mdiSwapHorizontal}
                ></ha-svg-icon>
                ${this._renderOverflowLabel(
                  this._localize(
                    "ui.panel.config.automation.editor.triggers.replace"
                  )
                )}
              </ha-dropdown-item>`
            : nothing
        }
        <ha-dropdown-item
          value="rename"
          .disabled=${this.disabled || type === "list"}
        >
          <ha-svg-icon slot="icon" .path=${mdiRename}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize("ui.panel.config.automation.editor.triggers.rename")
          )}
        </ha-dropdown-item>
        ${
          type !== "list"
            ? html`<ha-dropdown-item value="edit_note">
                  <ha-svg-icon
                    slot="icon"
                    .path=${mdiCommentEditOutline}
                  ></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      `ui.panel.config.automation.editor.note.${(this.trigger as Exclude<Trigger, TriggerList>).note ? "edit" : "add"}`
                    )
                  )}
                </ha-dropdown-item>
                <ha-dropdown-item value="edit_id" .disabled=${this.disabled}>
                  <ha-svg-icon slot="icon" .path=${mdiIdentifier}></ha-svg-icon>
                  ${this._renderOverflowLabel(
                    this._localize(
                      "ui.panel.config.automation.editor.triggers.edit_id"
                    )
                  )}
                </ha-dropdown-item>`
            : nothing
        }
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
          .disabled=${!supported || !!this._warnings}
        >
          <ha-svg-icon slot="icon" .path=${mdiPlaylistEdit}></ha-svg-icon>
          ${this._renderOverflowLabel(
            this._localize(
              `ui.panel.config.automation.editor.edit_${!yamlMode ? "yaml" : "ui"}`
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

        <ha-dropdown-item
          value="disable"
          .disabled=${this.disabled || type === "list"}
        >
          <ha-svg-icon
            slot="icon"
            .path=${
              "enabled" in this.trigger && this.trigger.enabled === false
                ? mdiPlayCircleOutline
                : mdiStopCircleOutline
            }
          ></ha-svg-icon>

          ${this._renderOverflowLabel(
            this._localize(
              `ui.panel.config.automation.editor.actions.${"enabled" in this.trigger && this.trigger.enabled === false ? "enable" : "disable"}`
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
              <ha-automation-trigger-editor
                .trigger=${this.trigger}
                .description=${
                  "trigger" in this.trigger
                    ? this.triggerDescriptions[this.trigger.trigger]
                    : undefined
                }
                .disabled=${this.disabled}
                .yamlMode=${this._yamlMode}
                .uiSupported=${supported}
                @ui-mode-not-available=${this._handleUiModeNotAvailable}
              ></ha-automation-trigger-editor>`
          : nothing
      }
    `;
  }

  protected render() {
    if (!this.trigger) return nothing;

    return html`
      <ha-card outlined class=${this._selected ? "selected" : ""}>
        ${
          this.optionsInSidebar
            ? html`<ha-automation-row
                .disabled=${
                  "enabled" in this.trigger && this.trigger.enabled === false
                }
                .selected=${this._selected}
                .highlight=${this.highlight}
                .sortSelected=${this.sortSelected}
                .error=${this.pathController.errors.length > 0}
                .dim=${this._triggered}
                @click=${this._toggleSidebar}
                >${
                  this._selected ? "selected" : nothing
                }${this._renderRow()}</ha-automation-row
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
    `;
  }

  private _getEntityTarget = memoizeOne(getEntityTarget);

  private _getDeviceTarget = memoizeOne(getDeviceTarget);

  private _getTarget(
    type: string,
    descriptionHasTarget: boolean,
    hasEntityTarget: boolean
  ): HassServiceTarget | undefined {
    if (descriptionHasTarget && "target" in this.trigger) {
      return this.trigger.target;
    }
    if (hasEntityTarget && "entity_id" in this.trigger) {
      return this._getEntityTarget(this.trigger.entity_id);
    }
    if (type === "device" && "device_id" in this.trigger) {
      return this._getDeviceTarget(this.trigger.device_id);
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

  protected willUpdate(changedProperties: PropertyValues) {
    // on yaml toggle --> clear warnings
    if (changedProperties.has("yamlMode")) {
      this._warnings = undefined;
    }
    if (
      changedProperties.has("trigger") &&
      this._warnings &&
      this._yamlMode &&
      isConfigObject(this.trigger) &&
      !isTriggerList(this.trigger)
    ) {
      this._warnings = getUiSupportWarnings(
        this._localize,
        `ha-automation-trigger-${this.trigger.trigger}`,
        this.trigger
      );
    }
  }

  protected override updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    if (changedProps.has("trigger")) {
      this._subscribeTrigger();
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated && this.trigger) {
      this._subscribeTrigger();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._triggerUnsub) {
      this._triggerUnsub.then((unsub) => unsub());
      this._triggerUnsub = undefined;
    }
    this._doSubscribeTrigger.cancel();
  }

  private _subscribeTrigger() {
    // Clean up old trigger subscription.
    if (this._triggerUnsub) {
      this._triggerUnsub.then((unsub) => unsub());
      this._triggerUnsub = undefined;
    }

    this._doSubscribeTrigger();
  }

  private _doSubscribeTrigger = debounce(async () => {
    let untriggerTimeout: number | undefined;
    const showTriggeredTime = 5000;
    const trigger = this.trigger;

    // Clean up old trigger subscription.
    if (this._triggerUnsub) {
      this._triggerUnsub.then((unsub) => unsub());
      this._triggerUnsub = undefined;
    }

    const validateResult = await validateConfig(this._api.callWS, {
      triggers: trigger,
    });

    // Don't do anything if trigger not valid or if trigger changed.
    if (!validateResult.triggers.valid || this.trigger !== trigger) {
      return;
    }

    const triggerUnsub = subscribeTrigger(
      this._connection.connection,
      (result) => {
        if (untriggerTimeout !== undefined) {
          clearTimeout(untriggerTimeout);
          this._eventChipElement?.highlight();
        }
        this._triggered = true;
        this._triggeredResult = result;
        untriggerTimeout = window.setTimeout(() => {
          this._triggered = false;
          untriggerTimeout = undefined;
        }, showTriggeredTime);
      },
      trigger
    );
    triggerUnsub.catch(() => {
      if (this._triggerUnsub === triggerUnsub) {
        this._triggerUnsub = undefined;
      }
    });
    this._triggerUnsub = triggerUnsub;
  }, 5000);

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

  public openSidebar(trigger?: Trigger): void {
    trigger = trigger || this.trigger;
    fireEvent(this, "open-sidebar", {
      type: "trigger",
      save: (value) => {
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
      replace: isTriggerReplaceable(trigger) ? this._replaceTrigger : undefined,
      rename: () => {
        this._renameTrigger();
      },
      editNote: this._editNoteTrigger,
      editId: this._editIdTrigger,
      toggleYamlMode: (yamlMode?: boolean) => {
        if (yamlMode === undefined || yamlMode !== this._yamlMode) {
          this._toggleYamlMode();
        }
        this.openSidebar();
      },
      disable: this._onDisable,
      delete: this._onDelete,
      copy: this._copyTrigger,
      duplicate: this._duplicateTrigger,
      cut: this._cutTrigger,
      paste: this._pasteTrigger,
      pasteAvailable: this._pasteAvailable,
      insertAfter: this._insertAfter,
      config: trigger,
      uiSupported: this._uiSupported(
        this._getType(trigger, this.triggerDescriptions)
      ),
      description:
        "trigger" in trigger
          ? this.triggerDescriptions[trigger.trigger]
          : undefined,
      yamlMode: this._yamlMode,
    } satisfies TriggerSidebarConfig);
    this._selected = true;

    if (this.narrow) {
      window.setTimeout(() => {
        scrollRowIntoView(this);
      }, 180);
    }
  }

  private _setClipboard() {
    this._clipboard = {
      ...this._clipboard,
      trigger: this.trigger,
    };

    copyToClipboard(dump(this.trigger));
  }

  private _replaceTrigger = () => {
    if (isTriggerList(this.trigger)) {
      return;
    }
    if (this.narrow) {
      fireEvent(this, "request-close-sidebar");
    }
    const trigger = this.trigger;
    const key = getTriggerPickerKey(trigger, this.triggerDescriptions);
    showAddAutomationElementDialog(this, {
      type: "trigger",
      clipboardItem: undefined,
      replacingItemKey: key,
      add: (value, target) => {
        if (value === key && !target) {
          return;
        }
        fireEvent(this, "replace-item", {
          value: portTrigger(
            trigger,
            createTrigger(value, target),
            this._states,
            this._entities,
            this._devices,
            this._areas,
            this.triggerDescriptions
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

  private _onDisable = () => {
    if (isTriggerList(this.trigger)) return;
    const enabled = !(this.trigger.enabled ?? true);
    const value = { ...this.trigger, enabled };
    fireEvent(this, "value-changed", { value });

    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(value); // refresh sidebar
    }

    if (this._yamlMode && !this.optionsInSidebar) {
      this.triggerEditor?.yamlEditor?.setValue(value);
    }
  };

  private _switchUiMode() {
    this._yamlMode = false;
  }

  private _switchYamlMode() {
    this._yamlMode = true;
  }

  private _showTriggeredInfo(ev: Event) {
    if (ev instanceof KeyboardEvent) {
      if (ev.key !== "Enter" && ev.key !== " ") {
        return;
      }
    }
    ev.stopPropagation();

    showAlertDialog(this, {
      title: this._localize(
        "ui.panel.config.automation.editor.triggers.triggering_event_detail"
      ),
      text: html`
        <ha-yaml-editor
          read-only
          disable-fullscreen
          .defaultValue=${this._triggeredResult}
        ></ha-yaml-editor>
      `,
    });
  }

  private _renameTrigger = async (): Promise<void> => {
    if (isTriggerList(this.trigger)) return;
    const alias = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.automation.editor.triggers.change_alias"
      ),
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.triggers.alias"
      ),
      inputType: "string",
      placeholder: capitalizeFirstLetter(
        describeTrigger(
          this.trigger,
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
      defaultValue: this.trigger.alias,
      inputWithClear: true,
      confirmText: this._localize("ui.common.submit"),
    });

    if (alias !== null) {
      const value = { ...this.trigger };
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
        this.triggerEditor?.yamlEditor?.setValue(value);
      }
    }
  };

  private _editIdTrigger = async (): Promise<void> => {
    if (isTriggerList(this.trigger)) return;
    const trigger = this.trigger;
    const result = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.automation.editor.triggers.edit_id_title"
      ),
      textBelowInput: html`<ha-alert alert-type="info">
        ${this._localize(
          "ui.panel.config.automation.editor.triggers.edit_id_info",
          {
            link: html`<a
              href=${documentationUrl(
                this._config,
                "/docs/automation/trigger/#trigger-id"
              )}
              target="_blank"
              rel="noreferrer"
              >${this._localize(
                "ui.panel.config.automation.editor.triggers.edit_id_learn_more"
              )}</a
            >`,
          }
        )}
      </ha-alert>`,
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.triggers.id"
      ),
      inputType: "string",
      placeholder: this._localize(
        "ui.panel.config.automation.editor.triggers.edit_id_placeholder"
      ),
      defaultValue: trigger.id,
      showCloseButton: true,
      confirmText: this._localize("ui.common.submit"),
    });
    if (result === null) {
      return;
    }
    const id = result.trim() === "" ? undefined : result;
    if (id === trigger.id) {
      return;
    }
    const value = { ...trigger };
    if (id === undefined) {
      delete value.id;
    } else {
      value.id = id;
    }
    // Bypass the editor's generated ID cleanup so references to the old ID dangle
    if (!this._triggers?.updateTriggerId(trigger, value)) {
      fireEvent(this, "value-changed", {
        value,
      });
    }

    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(value); // refresh sidebar
    } else if (this._yamlMode) {
      this.triggerEditor?.yamlEditor?.setValue(value);
    }
  };

  private _editNoteTrigger = async (): Promise<void> => {
    if (isTriggerList(this.trigger)) return;
    const trigger = this.trigger;
    const note = await showPromptDialog(this, {
      title: this._localize(
        `ui.panel.config.automation.editor.note.${trigger.note ? "edit" : "add"}`
      ),
      inputLabel: this._localize(
        "ui.panel.config.automation.editor.note.label"
      ),
      inputType: "string",
      defaultValue: trigger.note,
      confirmText: this._localize("ui.common.submit"),
      multiline: true,
    });
    if (note !== null) {
      const value = { ...trigger };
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
        this.triggerEditor?.yamlEditor?.setValue(value);
      }
    }
  };

  private _duplicateTrigger = () => {
    fireEvent(this, "duplicate");
  };

  private _insertAfter = (value: Trigger | Trigger[]) => {
    if (ensureArray(value).some((val) => !isTrigger(val))) {
      return false;
    }
    fireEvent(this, "insert-after", { value });
    return true;
  };

  private _copyTrigger = () => {
    this._setClipboard();
    if (this._selected && this.optionsInSidebar) {
      this.openSidebar(); // refresh sidebar
    }
    showEditorToast(this, {
      message: this._localize(
        "ui.panel.config.automation.editor.triggers.copied_to_clipboard"
      ),
      duration: 2000,
    });
  };

  private _cutTrigger = () => {
    this._setClipboard();
    fireEvent(this, "value-changed", { value: null });
    if (this._selected) {
      fireEvent(this, "close-sidebar");
    }
    showEditorToast(this, {
      message: this._localize(
        "ui.panel.config.automation.editor.triggers.cut_to_clipboard"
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

  private _pasteTrigger = () => {
    const trigger = this._clipboard?.trigger;
    if (!trigger) return;

    fireEvent(this, "paste", { item: trigger });
  };

  private _pasteAvailable = () => !!this._clipboard?.trigger;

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
    // Rows that open in the sidebar have nothing to expand
    if (this.optionsInSidebar) {
      return;
    }
    this.updateComplete.then(() => {
      this.shadowRoot!.querySelector("ha-expansion-panel")!.expanded = true;
    });
  }

  private _getType = memoizeOne(
    (trigger: Trigger, triggerDescriptions: TriggerDescriptions) => {
      if (isTriggerList(trigger)) {
        return "list";
      }

      if (trigger.trigger in triggerDescriptions) {
        return "platform";
      }

      return trigger.trigger;
    }
  );

  private _uiSupported = memoizeOne(
    (type: string) =>
      customElements.get(`ha-automation-trigger-${type}`) !== undefined
  );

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
      case "replace":
        this._replaceTrigger();
        break;
      case "rename":
        this._renameTrigger();
        break;
      case "edit_note":
        this._editNoteTrigger();
        break;
      case "edit_id":
        this._editIdTrigger();
        break;
      case "duplicate":
        this._duplicateTrigger();
        break;
      case "copy":
        this._copyTrigger();
        break;
      case "cut":
        this._cutTrigger();
        break;
      case "paste":
        this._pasteTrigger();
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
    return [
      rowStyles,
      overflowStyles,
      css`
        .trigger-id {
          min-width: 0;
          color: var(--ha-color-text-secondary);
          font-family: var(--ha-font-family-code);
          font-size: var(--ha-font-size-s);
          overflow-wrap: anywhere;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-trigger-row": HaAutomationTriggerRow;
  }
}
