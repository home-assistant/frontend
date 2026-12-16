import type {
  HassConfig,
  HassEntityStates,
  HassEntityState,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import {
  customElement,
  eventOptions,
  property,
  query,
  state,
} from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import memoizeOne from "memoize-one";
import { DOMAINS_INPUT_ROW } from "../../../common/const";
import {
  consume,
  ContextSubscriptionController,
} from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import { stopPropagation } from "../../../common/dom/stop_propagation";
import { computeDomain } from "../../../common/entity/compute_domain";
import {
  isEmptyEntityContent,
  type EntityContent,
} from "../../../common/entity/entity_content";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/entity/ha-entity-content";
import "../../../components/entity/state-badge";
import "../../../components/ha-relative-time";
import "../../../components/ha-tooltip";
import {
  configContext,
  formattersContext,
  statesContext,
} from "../../../data/context";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../types";
import type { EntitiesCardEntityConfig } from "../cards/types";
import { actionHandler } from "../common/directives/action-handler-directive";
import { secondaryInfoToContent } from "../common/entity-secondary-info-config";
import { hasAction, hasAnyAction } from "../common/has-action";
import { createEntityNotFoundWarning } from "./hui-warning";

@customElement("hui-generic-entity-row")
export class HuiGenericEntityRow extends LitElement {
  @property({ attribute: false }) public stateObj?: HassEntityState;

  @property({ attribute: false }) public config?: EntitiesCardEntityConfig;

  @property({ attribute: "secondary-text" }) public secondaryText?: string;

  @property({ attribute: "hide-name", type: Boolean }) public hideName = false;

  // Allows to control if this row should capture the user interaction, e.g. with its
  // toggle switch, button or input field. Some domains dynamically decide what to show
  // => static determination will not work => the caller has to pass the desired value in.
  // Same applies for custom components that want to override the default behavior.
  // Default behavior is controlled by DOMAINS_INPUT_ROW.
  @property({ attribute: "catch-interaction", type: Boolean })
  public catchInteraction?;

  @state()
  @consumeLocalize()
  private _localize?: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig?: HassConfig;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: HomeAssistantFormatters;

  // Custom rows may pass only `config`; built-in rows pass `stateObj`.
  @state() private _fallbackStateObj?: HassEntityState;

  private _states?: HassEntityStates | null;

  private _statesController?: ContextSubscriptionController<HassEntityStates>;

  @query(".row > slot") private _controlSlot?: HTMLSlotElement;

  private _pressedControl = false;

  private _computeSecondary = memoizeOne(
    (config: EntitiesCardEntityConfig): EntityContent | undefined => {
      if (config.secondary !== undefined) {
        return config.secondary;
      }
      return secondaryInfoToContent(config.secondary_info, config.name);
    }
  );

  private get _hasSecondary(): boolean {
    if (this.secondaryText) {
      return true;
    }
    if (!this.config) {
      return false;
    }
    const secondary = this._computeSecondary(this.config);
    return secondary !== undefined && !isEmptyEntityContent(secondary);
  }

  protected render() {
    if (
      !this.config ||
      !this._localize ||
      !this._hassConfig ||
      !this._formatters
    ) {
      return nothing;
    }
    const stateObj = this.stateObj ?? this._fallbackStateObj;

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this._localize, this._hassConfig)}
        </hui-warning>
      `;
    }

    const domain = computeDomain(this.config.entity);
    // By default, we always show a pointer, since if there is no explicit configuration provided,
    // the frontend always assumes "more-info" in the action handler. We only need to hide the pointer
    // if the tap action is explicitly set to "none".
    const pointer = hasAnyAction(this.config);

    const hasSecondary = this._hasSecondary;
    const secondary = this._computeSecondary(this.config);
    const name = this._formatters.formatEntityName(stateObj, this.config.name);

    return html`
      <div
        class="row ${classMap({ pointer })}"
        @pointerdown=${this._handlePointerDown}
        @click=${this._handleClick}
        @action=${this._handleAction}
        .actionHandler=${actionHandler({
          hasHold: hasAction(this.config!.hold_action),
          hasDoubleClick: hasAction(this.config!.double_tap_action),
        })}
        tabindex=${ifDefined(
          !this.config.tap_action || hasAction(this.config.tap_action)
            ? "0"
            : undefined
        )}
      >
        <state-badge
          .stateObj=${stateObj}
          .overrideIcon=${this.config.icon}
          .overrideImage=${this.config.image}
          .stateColor=${this.config.state_color}
          .color=${this.config.color}
        ></state-badge>
        ${
          !this.hideName
            ? html`<div
                class="info ${classMap({ "text-content": !hasSecondary })}"
                .title=${name}
              >
                ${name}
                ${
                  hasSecondary
                    ? html`
                        <div class="secondary">
                          ${
                            this.secondaryText ||
                            html`<ha-entity-content
                              .stateObj=${stateObj}
                              .content=${secondary}
                              .timeFormat=${this.config.time_format}
                              timestamp-tooltip
                            >
                            </ha-entity-content>`
                          }
                        </div>
                      `
                    : nothing
                }
              </div>`
            : nothing
        }
        ${
          (this.catchInteraction ?? !DOMAINS_INPUT_ROW.includes(domain))
            ? html`
                <div class="text-content value">
                  <div class="state"><slot></slot></div>
                </div>
              `
            : html`<slot
                @touchcancel=${stopPropagation}
                @touchend=${stopPropagation}
                @keydown=${stopPropagation}
                @click=${stopPropagation}
                @action=${stopPropagation}
              ></slot>`
        }
      </div>
    `;
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    const needsFallback = !this.stateObj && Boolean(this.config?.entity);
    if (needsFallback && !this._statesController) {
      this._statesController = new ContextSubscriptionController(
        this,
        statesContext,
        (states) => {
          this._states = states;
          this._fallbackStateObj = this._pickFallbackStateObj();
        }
      );
    } else if (!needsFallback && this._statesController) {
      this._statesController.hostDisconnected();
      this.removeController(this._statesController);
      this._statesController = undefined;
      this._states = undefined;
      this._fallbackStateObj = undefined;
    } else if (needsFallback && changedProps.has("config")) {
      this._fallbackStateObj = this._pickFallbackStateObj();
    }
  }

  private _pickFallbackStateObj(): HassEntityState | undefined {
    const entityId = this.config?.entity;
    return entityId ? this._states?.[entityId] : undefined;
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    this.toggleAttribute("no-secondary", !this._hasSecondary);
  }

  private _handlePointerDown(ev: PointerEvent) {
    this._pressedControl = this._isControlEvent(ev);
  }

  @eventOptions({ capture: true })
  private _handleClick(ev: MouseEvent) {
    if (this._pressedControl && ev.detail > 0 && !this._isControlEvent(ev)) {
      ev.stopImmediatePropagation();
    }
    this._pressedControl = false;
  }

  private _isControlEvent(ev: Event) {
    return !!this._controlSlot && ev.composedPath().includes(this._controlSlot);
  }

  private _handleAction(ev: ActionHandlerEvent) {
    fireEvent(this, "hass-action", {
      config: this.config!,
      action: ev.detail.action!,
    });
  }

  static styles = css`
    :host {
      display: flex;
      align-items: center;
      flex-direction: row;
    }
    .row {
      display: flex;
      align-items: center;
      flex-direction: row;
      width: 100%;
      outline: none;
      transition: background-color 180ms ease-in-out;
    }
    .row:focus-visible {
      background-color: var(--primary-background-color);
    }
    .info {
      padding-left: 16px;
      padding-right: 8px;
      padding-inline-start: 16px;
      padding-inline-end: 8px;
      flex: 1 1 30%;
    }
    .info,
    .info > * {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .flex ::slotted(*) {
      margin-left: 8px;
      margin-inline-start: 8px;
      margin-inline-end: initial;
      min-width: 0;
    }
    .flex ::slotted([slot="secondary"]) {
      margin-left: 0;
      margin-inline-start: 0;
      margin-inline-end: initial;
    }
    .secondary,
    ha-relative-time {
      color: var(--secondary-text-color);
    }
    state-badge {
      flex: 0 0 40px;
    }
    .pointer {
      cursor: pointer;
    }
    .state {
      text-align: var(--float-end);
    }
    .value {
      direction: ltr;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-generic-entity-row": HuiGenericEntityRow;
  }
}
