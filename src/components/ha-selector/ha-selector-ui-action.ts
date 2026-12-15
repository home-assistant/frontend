import type { ContextType } from "@lit/context";
import {
  mdiCancel,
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
import "../ha-form/ha-form";
import type { HaFormSchema, SchemaUnion } from "../ha-form/types";
import "../ha-icon-button";
import "../ha-select";
import type { HaSelectSelectEvent } from "../ha-select";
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
    return html`
      <ha-select
        .label=${this.label}
        .helper=${this.helper}
        .value=${this._action}
        .disabled=${this.disabled}
        .options=${this._actions.map((action) => ({
          value: action,
          label: this._actionLabel(action),
          iconPath: ACTION_ICONS[action],
        }))}
        @selected=${this._actionPicked}
      ></ha-select>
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

  private _actionPicked(ev: HaSelectSelectEvent<UiAction>) {
    ev.stopPropagation();
    const action = ev.detail.value;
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
    }
    ha-select,
    ha-form,
    ha-input,
    .action-row {
      display: block;
    }
    ha-form,
    ha-input,
    .action-row {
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
