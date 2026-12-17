import type { ContextType } from "@lit/context";
import {
  mdiCancel,
  mdiCommentProcessingOutline,
  mdiInformationOutline,
  mdiOpenInNew,
  mdiRestore,
  mdiRoomService,
  mdiSignDirection,
  mdiToggleSwitchOutline,
} from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import memoizeOne from "memoize-one";
import "@home-assistant/components/info-button";
import { refine } from "superstruct";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../components/ha-form/types";
import "../../../components/ha-navigation-picker";
import type { HaSelectSelectEvent } from "../../../components/ha-select";
import "../../../components/ha-service-control";
import "../../../components/input/ha-input";
import type { HaInput } from "../../../components/input/ha-input";
import { servicesContext, statesContext } from "../../../data/context";
import type {
  ActionConfig,
  CallServiceActionConfig,
  NavigateActionConfig,
  UrlActionConfig,
} from "../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../data/script";
import { canToggleState } from "../../../common/entity/can_toggle_state";
import { canToggleDomain } from "../../../common/entity/can_toggle_domain";
import { computeDomain } from "../../../common/entity/compute_domain";

export type UiAction = Exclude<ActionConfig["action"], "fire-dom-event">;

export interface ActionRelatedContext {
  entity_id?: string;
  area_id?: string;
}

export const ACTION_RELATED_CONTEXT = {
  entity_id: "entity",
  area_id: "area",
} as const satisfies HaFormSchema["context"] & ActionRelatedContext;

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
  navigate: mdiSignDirection,
  url: mdiOpenInNew,
  "perform-action": mdiRoomService,
  "call-service": mdiRoomService,
  assist: mdiCommentProcessingOutline,
  none: mdiCancel,
};

export const supportedActions = (struct: any, supported_actions: UiAction[]) =>
  refine(struct, supported_actions.toString(), (value: any) =>
    supported_actions.includes(value.action)
  );

const ASSIST_SCHEMA = [
  {
    type: "grid",
    name: "",
    schema: [
      {
        name: "pipeline_id",
        selector: {
          assist_pipeline: {
            include_last_used: true,
          },
        },
      },
      {
        name: "start_listening",
        selector: {
          boolean: {},
        },
      },
    ],
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-action-editor")
export class HuiActionEditor extends LitElement {
  @property({ attribute: false }) public config?: ActionConfig;

  @property({ attribute: false }) public label?: string;

  @property({ attribute: false }) public actions?: UiAction[];

  @property({ attribute: false }) public defaultAction?: UiAction;

  @property({ attribute: false }) public tooltipText?: string;

  @property({ type: Boolean }) public required?: boolean;

  @property({ attribute: false })
  public context?: ActionRelatedContext;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  get _navigation_path(): string {
    const config = this.config as NavigateActionConfig | undefined;
    return config?.navigation_path || "";
  }

  get _url_path(): string {
    const config = this.config as UrlActionConfig | undefined;
    return config?.url_path || "";
  }

  get _service(): string {
    const config = this.config as CallServiceActionConfig;
    return config?.perform_action || config?.service || "";
  }

  private _serviceAction = memoizeOne(
    (config: CallServiceActionConfig): ServiceAction => ({
      action: this._service,
      ...(config.data || config.service_data
        ? { data: config.data ?? config.service_data }
        : null),
      target: config.target,
    })
  );

  private _navigateSchema = memoizeOne(
    (
      relatedEntityId?: string,
      relatedAreaId?: string
    ): readonly HaFormSchema[] => [
      {
        name: "navigation_path",
        selector: {
          navigation: {
            ...(relatedEntityId ? { entity_id: relatedEntityId } : {}),
            ...(relatedAreaId ? { area_id: relatedAreaId } : {}),
          },
        },
      },
    ]
  );

  private _filterToggleAction = memoizeOne(
    (actions: UiAction[]): UiAction[] => {
      return actions.filter((a) => a !== "toggle");
    }
  );

  protected render() {
    let action = this.config?.action || (this.required ? "" : "default");

    let actions = this.actions ?? DEFAULT_ACTIONS;

    if (
      this.context?.entity_id &&
      action !== "toggle" &&
      actions.includes("toggle")
    ) {
      const stateObj = this._states[this.context.entity_id];
      const canToggle = stateObj
        ? canToggleState(this._states, this._services, stateObj)
        : canToggleDomain(
            this._services,
            computeDomain(this.context.entity_id)
          );
      if (!canToggle) {
        actions = this._filterToggleAction(actions);
      }
    }

    if (action === "call-service") {
      action = "perform-action";
    }

    const defaultOption = {
      value: "default",
      iconPath: this.defaultAction
        ? ACTION_ICONS[this.defaultAction]
        : mdiRestore,
      label: `${this._localize(
        "ui.panel.lovelace.editor.action-editor.actions.default_action"
      )} ${
        this.defaultAction
          ? ` (${this._localize(
              `ui.panel.lovelace.editor.action-editor.actions.${this.defaultAction}`
            )})`
          : ""
      }`,
    };

    const placeholder = action ? undefined : this.label;

    return html`
      ${
        this.label || this.tooltipText
          ? html`
              <div class="header">
                ${this.label ? html`<span>${this.label}</span>` : nothing}
                ${
                  this.tooltipText
                    ? html`<hac-info-button
                        placement="bottom-start"
                        .accessibleLabel=${
                          this.label
                            ? this._localize(
                                "ui.panel.lovelace.editor.action-editor.about",
                                { name: this.label }
                              )
                            : undefined
                        }
                        >${this.tooltipText}</hac-info-button
                      >`
                    : nothing
                }
              </div>
            `
          : nothing
      }
      <ha-select
        aria-label=${ifDefined(this.label)}
        .label=${placeholder}
        .configValue=${"action"}
        @selected=${this._actionPicked}
        .value=${action}
        .options=${[
          ...(this.required ? [] : [defaultOption]),
          ...actions.map((actn) => ({
            value: actn,
            iconPath: ACTION_ICONS[actn],
            label: this._localize(
              `ui.panel.lovelace.editor.action-editor.actions.${actn}`
            ),
          })),
        ]}
      >
      </ha-select>
      ${
        this.config?.action === "navigate"
          ? html`
              <ha-form
                .schema=${this._navigateSchema(
                  this.context?.entity_id,
                  this.context?.area_id
                )}
                .data=${this.config}
                .computeLabel=${this._computeFormLabel}
                @value-changed=${this._formValueChanged}
              >
              </ha-form>
            `
          : nothing
      }
      ${
        this.config?.action === "url"
          ? html`
              <ha-input
                .label=${this._localize(
                  "ui.panel.lovelace.editor.action-editor.url_path"
                )}
                .value=${this._url_path}
                .configValue=${"url_path"}
                @input=${this._valueChanged}
              ></ha-input>
            `
          : nothing
      }
      ${
        this.config?.action === "call-service" ||
        this.config?.action === "perform-action"
          ? html`
              <ha-service-control
                .value=${this._serviceAction(this.config)}
                narrow
                @value-changed=${this._serviceValueChanged}
              ></ha-service-control>
            `
          : nothing
      }
      ${
        this.config?.action === "assist"
          ? html`
              <ha-form
                .schema=${ASSIST_SCHEMA}
                .data=${this.config}
                .computeLabel=${this._computeFormLabel}
                @value-changed=${this._formValueChanged}
              >
              </ha-form>
            `
          : nothing
      }
    `;
  }

  private _actionPicked(ev: HaSelectSelectEvent): void {
    ev.stopPropagation();
    let action = this.config?.action;

    if (action === "call-service") {
      action = "perform-action";
    }

    const value = ev.detail.value;

    if (action === value) {
      return;
    }
    if (value === "default" || !value) {
      fireEvent(this, "value-changed", { value: undefined });
      return;
    }

    let data;
    switch (value) {
      case "url": {
        data = { url_path: this._url_path };
        break;
      }
      case "perform-action": {
        data = { perform_action: this._service };
        break;
      }
      case "navigate": {
        data = { navigation_path: this._navigation_path };
        break;
      }
    }

    fireEvent(this, "value-changed", {
      value: { action: value, ...data },
    });
  }

  private _valueChanged(
    ev: InputEvent & { target: HaInput & { configValue?: string } }
  ): void {
    ev.stopPropagation();
    const { configValue } = ev.target;
    const value = ev.target.value ?? "";
    if (this[`_${configValue}`] === value) {
      return;
    }
    if (configValue) {
      fireEvent(this, "value-changed", {
        value: { ...this.config!, [configValue]: value },
      });
    }
  }

  private _formValueChanged(ev): void {
    ev.stopPropagation();
    const value = ev.detail.value;

    fireEvent(this, "value-changed", {
      value: value,
    });
  }

  private _computeFormLabel = (schema: SchemaUnion<typeof ASSIST_SCHEMA>) =>
    this._localize(`ui.panel.lovelace.editor.action-editor.${schema.name}`);

  private _serviceValueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const value = {
      ...this.config!,
      action: "perform-action",
      perform_action: ev.detail.value.action || "",
      data: ev.detail.value.data,
      target: ev.detail.value.target || {},
    };
    if (!ev.detail.value.data) {
      delete value.data;
    }
    // "service_data" is allowed for backwards compatibility but replaced with "data" on write
    if ("service_data" in value) {
      delete value.service_data;
    }
    if ("service" in value) {
      delete value.service;
    }

    fireEvent(this, "value-changed", { value });
  }

  static styles = css`
    .header {
      display: flex;
      align-items: center;
      gap: var(--ha-space-1);
      min-height: var(--ha-space-7);
      margin-bottom: var(--ha-space-1);
    }
    ha-select,
    ha-input {
      width: 100%;
    }
    ha-service-control,
    ha-navigation-picker,
    ha-form {
      display: block;
    }
    ha-input,
    ha-service-control,
    ha-navigation-picker,
    ha-form {
      margin-top: 8px;
    }
    ha-service-control {
      --service-control-padding: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-action-editor": HuiActionEditor;
  }
}
