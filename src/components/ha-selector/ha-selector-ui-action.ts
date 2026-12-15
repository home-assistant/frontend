import type { ContextType } from "@lit/context";
import {
  mdiCancel,
  mdiChevronDown,
  mdiDotsHorizontal,
  mdiGestureTap,
  mdiInformationOutline,
  mdiMessageProcessingOutline,
  mdiOpenInNew,
  mdiPencil,
  mdiRoomService,
  mdiSignDirection,
  mdiToggleSwitchOutline,
} from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import { canToggleDomain } from "../../common/entity/can_toggle_domain";
import { canToggleState } from "../../common/entity/can_toggle_state";
import { computeDomain } from "../../common/entity/compute_domain";
import { capitalizeFirstLetter } from "../../common/string/capitalize-first-letter";
import type { LocalizeFunc } from "../../common/translations/localize";
import {
  configContext,
  entitiesContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  servicesContext,
  statesContext,
} from "../../data/context";
import type { EntityRegistryEntry } from "../../data/entity/entity_registry";
import type {
  ActionConfig,
  CallServiceActionConfig,
  UrlActionConfig,
} from "../../data/lovelace/config/action";
import type { ServiceAction } from "../../data/script";
import { describeAction } from "../../data/script_i18n";
import type { UiActionSelector } from "../../data/selector";
import { showPerformActionDialog } from "../../dialogs/perform-action/show-dialog-perform-action";
import type {
  ActionRelatedContext,
  UiAction,
} from "../../panels/lovelace/components/hui-action-editor";
import type { HomeAssistantFormatters } from "../../types";
import "../automation/ha-automation-row";
import "../ha-dropdown";
import type { HaDropdownSelectEvent } from "../ha-dropdown";
import "../ha-dropdown-item";
import "../ha-form/ha-form";
import type { HaFormSchema, SchemaUnion } from "../ha-form/types";
import "../ha-icon-button";
import "../ha-service-icon";
import "../ha-svg-icon";
import "../input/ha-input";
import type { HaInput } from "../input/ha-input";

const DEFAULT_ACTIONS: UiAction[] = [
  "more-info",
  "toggle",
  "navigate",
  "url",
  "perform-action",
  "assist",
  "none",
];

// Actions that need no further configuration get a box of their own
const QUICK_ACTIONS: UiAction[] = ["more-info", "toggle", "none"];

const ACTION_ICONS: Record<UiAction, string> = {
  "more-info": mdiInformationOutline,
  toggle: mdiToggleSwitchOutline,
  none: mdiCancel,
  navigate: mdiSignDirection,
  url: mdiOpenInNew,
  "perform-action": mdiRoomService,
  "call-service": mdiRoomService,
  assist: mdiMessageProcessingOutline,
};

const ASSIST_SCHEMA = [
  {
    name: "pipeline_id",
    selector: { assist_pipeline: { include_last_used: true } },
  },
  { name: "start_listening", selector: { boolean: {} } },
] as const satisfies readonly HaFormSchema[];

@customElement("ha-selector-ui_action")
export class HaSelectorUiAction extends LitElement {
  @property({ attribute: false }) public selector!: UiActionSelector;

  @property({ attribute: false }) public value?: ActionConfig;

  @property({ attribute: false }) public context?: ActionRelatedContext;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ type: Boolean }) public required?: boolean;

  @property({ type: Boolean }) public disabled = false;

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
  @consume({ context: fullEntitiesContext, subscribe: true })
  private _entityReg: EntityRegistryEntry[] = [];

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  private get _action(): UiAction | undefined {
    const action = (this.value?.action ??
      this.selector.ui_action?.default_action) as UiAction | undefined;
    return action === "call-service" ? "perform-action" : action;
  }

  private get _actions(): UiAction[] {
    const actions = this.selector.ui_action?.actions ?? DEFAULT_ACTIONS;
    const entityId = this.context?.entity_id;
    if (!entityId || this._action === "toggle" || !actions.includes("toggle")) {
      return actions;
    }
    const stateObj = this._states?.[entityId];
    const canToggle = stateObj
      ? canToggleState(this._states, this._services, stateObj)
      : canToggleDomain(this._services, computeDomain(entityId));
    return canToggle ? actions : actions.filter((a) => a !== "toggle");
  }

  private get _serviceAction(): ServiceAction | undefined {
    const config = this.value as CallServiceActionConfig | undefined;
    const action = config?.perform_action || config?.service;
    if (!action) {
      return undefined;
    }
    const data = config.data ?? config.service_data;
    return {
      action,
      ...(data ? { data } : null),
      ...(config.target ? { target: config.target } : null),
    };
  }

  private _actionLabel(action: UiAction) {
    return this._localize(
      `ui.panel.lovelace.editor.action-editor.actions.${action}`
    );
  }

  protected render() {
    const current = this._action;
    const actions = this._actions;
    const quickActions = QUICK_ACTIONS.filter((a) => actions.includes(a));
    const otherActions = actions.filter((a) => !QUICK_ACTIONS.includes(a));
    const otherSelected =
      current !== undefined && otherActions.includes(current);

    return html`
      ${this.label ? html`<div class="label">${this.label}</div>` : nothing}
      <div class="options">
        ${quickActions.map(
          (action) => html`
            <button
              type="button"
              class="option ${classMap({ selected: current === action })}"
              aria-pressed=${current === action ? "true" : "false"}
              .disabled=${this.disabled}
              .action=${action}
              @click=${this._quickActionPicked}
            >
              <ha-svg-icon .path=${ACTION_ICONS[action]}></ha-svg-icon>
              <span>${this._actionLabel(action)}</span>
            </button>
          `
        )}
        ${
          otherActions.length
            ? html`
                <ha-dropdown
                  placement="bottom-end"
                  .disabled=${this.disabled}
                  @wa-select=${this._otherActionPicked}
                >
                  <button
                    slot="trigger"
                    type="button"
                    class="option ${classMap({ selected: otherSelected })}"
                    .disabled=${this.disabled}
                  >
                    <ha-svg-icon
                      .path=${
                        otherSelected
                          ? ACTION_ICONS[current]
                          : mdiDotsHorizontal
                      }
                    ></ha-svg-icon>
                    <span class="with-chevron">
                      <span
                        >${
                          otherSelected
                            ? this._actionLabel(current)
                            : this._localize(
                                "ui.panel.lovelace.editor.action-editor.other"
                              )
                        }</span
                      >
                      <ha-svg-icon
                        class="chevron"
                        .path=${mdiChevronDown}
                      ></ha-svg-icon>
                    </span>
                  </button>
                  ${otherActions.map(
                    (action) => html`
                      <ha-dropdown-item
                        .value=${action}
                        class=${current === action ? "selected" : ""}
                      >
                        <ha-svg-icon
                          slot="icon"
                          .path=${ACTION_ICONS[action]}
                        ></ha-svg-icon>
                        ${this._actionLabel(action)}
                      </ha-dropdown-item>
                    `
                  )}
                </ha-dropdown>
              `
            : nothing
        }
      </div>
      ${this.helper ? html`<div class="helper">${this.helper}</div>` : nothing}
      ${this.value ? this._renderDetails(this.value) : nothing}
    `;
  }

  private _renderDetails(config: ActionConfig) {
    switch (config.action) {
      case "navigate":
        return html`
          <ha-form
            .schema=${[
              {
                name: "navigation_path",
                selector: {
                  navigation: {
                    ...(this.context?.entity_id
                      ? { entity_id: this.context.entity_id }
                      : {}),
                    ...(this.context?.area_id
                      ? { area_id: this.context.area_id }
                      : {}),
                  },
                },
              },
            ]}
            .data=${config}
            .disabled=${this.disabled}
            .computeLabel=${this._computeFormLabel}
            @value-changed=${this._formValueChanged}
          ></ha-form>
        `;
      case "url":
        return html`
          <ha-input
            .label=${this._localize(
              "ui.panel.lovelace.editor.action-editor.url_path"
            )}
            .value=${config.url_path ?? ""}
            .disabled=${this.disabled}
            @input=${this._urlChanged}
          ></ha-input>
        `;
      case "assist":
        return html`
          <ha-form
            .schema=${ASSIST_SCHEMA}
            .data=${config}
            .disabled=${this.disabled}
            .computeLabel=${this._computeFormLabel}
            @value-changed=${this._formValueChanged}
          ></ha-form>
        `;
      case "call-service":
      case "perform-action":
        return this._renderActionRow();
      default:
        return nothing;
    }
  }

  private _renderActionRow() {
    const serviceAction = this._serviceAction;
    return html`
      <div class="action-row">
        <ha-automation-row @click=${this._editPerformAction}>
          ${
            serviceAction?.action
              ? html`<ha-service-icon
                  slot="leading-icon"
                  .service=${serviceAction.action}
                ></ha-service-icon>`
              : html`<ha-svg-icon
                  slot="leading-icon"
                  .path=${mdiGestureTap}
                ></ha-svg-icon>`
          }
          <h3 slot="header">
            ${
              serviceAction
                ? capitalizeFirstLetter(
                    describeAction(
                      serviceAction,
                      this._entityReg,
                      this._localize,
                      this._i18n.locale,
                      this._config.config,
                      this._states,
                      this._entities,
                      this._services,
                      this._formatters
                    )
                  )
                : this._localize(
                    "ui.panel.lovelace.editor.action-editor.choose_action"
                  )
            }
          </h3>
          <ha-icon-button
            slot="icons"
            .label=${this._localize("ui.common.edit")}
            .path=${mdiPencil}
            .disabled=${this.disabled}
          ></ha-icon-button>
        </ha-automation-row>
      </div>
    `;
  }

  private _quickActionPicked(ev: Event) {
    const action = (
      ev.currentTarget as HTMLButtonElement & { action: UiAction }
    ).action;
    this._setAction(action);
  }

  private _otherActionPicked(ev: HaDropdownSelectEvent<UiAction>) {
    const action = ev.detail.item.value;
    if (action === "perform-action") {
      // The action is only set once one is picked in the dialog
      this._editPerformAction();
      return;
    }
    this._setAction(action);
  }

  private _setAction(action: UiAction) {
    if (this.value?.action === action) {
      return;
    }
    if (!this.required && action === this.selector.ui_action?.default_action) {
      fireEvent(this, "value-changed", { value: undefined });
      return;
    }
    let value: ActionConfig;
    switch (action) {
      case "navigate":
        value = { action, navigation_path: "" };
        break;
      case "url":
        value = { action, url_path: "" };
        break;
      default:
        value = { action } as ActionConfig;
    }
    fireEvent(this, "value-changed", { value });
  }

  private _editPerformAction() {
    if (this.disabled) {
      return;
    }
    showPerformActionDialog(this, {
      title: this.label,
      value: this._serviceAction,
      save: (serviceAction) => {
        const value: CallServiceActionConfig = {
          action: "perform-action",
          perform_action: serviceAction.action || "",
          target: serviceAction.target || {},
          ...(serviceAction.data ? { data: serviceAction.data } : null),
        };
        fireEvent(this, "value-changed", { value });
      },
    });
  }

  private _urlChanged(ev: InputEvent) {
    ev.stopPropagation();
    const value: UrlActionConfig = {
      ...(this.value as UrlActionConfig),
      url_path: (ev.target as HaInput).value ?? "",
    };
    fireEvent(this, "value-changed", { value });
  }

  private _formValueChanged(ev: CustomEvent<{ value: ActionConfig }>) {
    ev.stopPropagation();
    fireEvent(this, "value-changed", { value: ev.detail.value });
  }

  private _computeFormLabel = (
    schema: SchemaUnion<typeof ASSIST_SCHEMA> | { name: "navigation_path" }
  ) => this._localize(`ui.panel.lovelace.editor.action-editor.${schema.name}`);

  static styles = css`
    :host {
      display: block;
      container-type: inline-size;
    }
    .label {
      font-size: var(--ha-font-size-m);
      font-weight: var(--ha-font-weight-medium);
      margin-bottom: var(--ha-space-2);
    }
    .helper {
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s);
      margin-top: var(--ha-space-2);
    }
    .options {
      display: grid;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      gap: var(--ha-space-2);
    }
    ha-dropdown {
      display: block;
      min-width: 0;
    }
    .option {
      position: relative;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--ha-space-1);
      padding: var(--ha-space-3) var(--ha-space-2);
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
      background: none;
      color: var(--primary-text-color);
      font-family: inherit;
      font-size: var(--ha-font-size-s);
      line-height: var(--ha-line-height-condensed);
      cursor: pointer;
      overflow: hidden;
      transition:
        background-color 180ms ease-in-out,
        border-color 180ms ease-in-out;
    }
    .option ha-svg-icon {
      color: var(--secondary-text-color);
    }
    .option > span {
      max-width: 100%;
      min-width: 0;
      text-align: center;
      overflow-wrap: anywhere;
      hyphens: auto;
    }
    .option .with-chevron {
      display: flex;
      align-items: center;
    }
    .option .with-chevron span {
      min-width: 0;
    }
    .option .chevron {
      --mdc-icon-size: 16px;
      flex: none;
    }
    .option:hover {
      background-color: var(--ha-color-fill-neutral-quiet-hover);
    }
    .option:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: 2px;
    }
    .option.selected {
      border-color: var(--primary-color);
      background-color: var(--ha-color-fill-primary-quiet-resting);
    }
    .option.selected ha-svg-icon:not(.chevron) {
      color: var(--primary-color);
    }
    .option:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }
    @container (max-width: 420px) {
      .options {
        grid-auto-flow: row;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .option {
        flex-direction: row;
        justify-content: flex-start;
        gap: var(--ha-space-2);
        padding: var(--ha-space-2) var(--ha-space-3);
        min-height: 48px;
      }
      .option ha-svg-icon {
        flex: none;
      }
      .option > span {
        flex: 1;
        text-align: start;
      }
      .option .with-chevron span {
        flex: 1;
      }
    }
    ha-dropdown-item.selected {
      font-weight: var(--ha-font-weight-medium);
      color: var(--primary-color);
    }
    ha-form,
    ha-input,
    .action-row {
      display: block;
      margin-top: var(--ha-space-2);
    }
    .action-row {
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
    }
    h3 {
      font-size: inherit;
      font-weight: inherit;
      padding: var(--ha-space-2) 0;
      min-height: 32px;
      display: flex;
      align-items: center;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-ui_action": HaSelectorUiAction;
  }
}
