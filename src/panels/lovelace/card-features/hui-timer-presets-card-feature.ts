import { mdiTimerOutline } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { HASSDomCurrentTargetEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-control-button";
import type { HaControlButton } from "../../../components/ha-control-button";
import "../../../components/ha-control-button-group";
import "../../../components/ha-control-select-menu";
import "../../../components/ha-svg-icon";
import { SkeletonLoadingController } from "../../../components/skeleton/skeleton-loading-controller";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import { apiContext, internationalizationContext } from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import { subscribeEntityRegistryEntries } from "../../../data/entity/entity_registry";
import { normalizeTimerPresets, timerPresetLabel } from "../../../data/timer";
import type { FrontendLocaleData } from "../../../data/translation";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantInternationalization,
} from "../../../types";
import type { LovelaceCardFeature, LovelaceCardFeatureEditor } from "../types";
import { cardFeatureStyles } from "./common/card-feature-styles";
import type {
  LovelaceCardFeatureContext,
  TimerPresetsCardFeatureConfig,
} from "./types";

/* How long to wait for the entity's settings before showing without them */
const ENTRY_TIMEOUT = 5000;

const supportsTimerPresetsCardFeatureFromState = (
  stateObj: HassEntityState
) => {
  const domain = computeDomain(stateObj.entity_id);
  return domain === "timer";
};

export const supportsTimerPresetsCardFeature = (
  hass: HomeAssistant,
  context: LovelaceCardFeatureContext
) => {
  const stateObj = context.entity_id
    ? hass.states[context.entity_id]
    : undefined;
  if (!stateObj) return false;
  return supportsTimerPresetsCardFeatureFromState(stateObj);
};

@customElement("hui-timer-presets-card-feature")
class HuiTimerPresetsCardFeature
  extends LitElement
  implements LovelaceCardFeature
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: HassEntityState;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, FrontendLocaleData>({
    transformer: ({ locale }) => locale,
  })
  private _locale?: FrontendLocaleData;

  @state() private _config?: TimerPresetsCardFeatureConfig;

  @state() private _entry?: EntityRegistryEntry | null;

  @state() private _presets: number[] = [];

  private _entryTimeout?: number;

  // The presets are read from the entity's settings
  protected readonly _skeletonLoading = new SkeletonLoadingController(
    this,
    () => Boolean(this.context?.entity_id) && this._entry === undefined
  );

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      enabled: () => Boolean(this.context?.entity_id),
      key: () => this.context?.entity_id,
      subscribe: (connection) => {
        const entityId = this.context!.entity_id!;
        // The request may never be answered, so stop waiting for the entity's
        // settings after a while. They still apply if they come later.
        window.clearTimeout(this._entryTimeout);
        this._entryTimeout = window.setTimeout(() => {
          if (this._entry === undefined) {
            this._entry = null;
          }
        }, ENTRY_TIMEOUT);
        return subscribeEntityRegistryEntries(
          connection,
          { entity_ids: [entityId] },
          (entries) => {
            this._entry = entries[entityId];
          }
        );
      },
    });
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    window.clearTimeout(this._entryTimeout);
  }

  protected willUpdate(changedProps: PropertyValues): void {
    if (changedProps.has("_entry")) {
      this._presets = normalizeTimerPresets(
        this._entry?.options?.timer?.presets
      );
    }
  }

  public static async getConfigElement(): Promise<LovelaceCardFeatureEditor> {
    await import("../editor/config-elements/hui-timer-presets-card-feature-editor");
    return document.createElement("hui-timer-presets-card-feature-editor");
  }

  static getStubConfig(): TimerPresetsCardFeatureConfig {
    return {
      type: "timer-presets",
    };
  }

  public setConfig(config: TimerPresetsCardFeatureConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  protected render() {
    if (
      !this._config ||
      !this.context ||
      !this._stateObj ||
      !this._locale ||
      !supportsTimerPresetsCardFeatureFromState(this._stateObj)
    ) {
      return nothing;
    }

    const presets = this._presets;

    // Keep the row while the presets load, so the card keeps its height
    if (this._entry === undefined && this.context?.entity_id) {
      return html`<ha-control-button-group></ha-control-button-group>`;
    }

    if (!presets.length) {
      return nothing;
    }

    if (this._config.style === "dropdown") {
      return html`
        <ha-control-select-menu
          show-arrow
          .label=${this._localize("ui.card.timer.presets")}
          .options=${presets.map((preset) => ({
            value: String(preset),
            label: timerPresetLabel(this._locale!, preset),
          }))}
          .disabled=${this._stateObj.state === UNAVAILABLE}
          @wa-select=${this._onPresetSelect}
        >
          <ha-svg-icon slot="icon" .path=${mdiTimerOutline}></ha-svg-icon>
        </ha-control-select-menu>
      `;
    }

    return html`
      <ha-control-button-group>
        ${presets.map((preset) => {
          const label = timerPresetLabel(this._locale!, preset);
          return html`
            <ha-control-button
              .preset=${preset}
              .label=${this._localize(
                "ui.dialogs.more_info_control.timer.preset.set",
                { value: label }
              )}
              .disabled=${this._stateObj!.state === UNAVAILABLE}
              @click=${this._onPresetTap}
            >
              ${label}
            </ha-control-button>
          `;
        })}
      </ha-control-button-group>
    `;
  }

  private _onPresetTap(
    ev: MouseEvent &
      HASSDomCurrentTargetEvent<HaControlButton & { preset: number }>
  ): void {
    ev.stopPropagation();
    this._startPreset(ev.currentTarget.preset);
  }

  private _onPresetSelect(ev: CustomEvent<{ item?: { value: string } }>): void {
    ev.stopPropagation();
    const value = ev.detail.item?.value;
    if (value === undefined) {
      return;
    }
    const preset = this._presets.find((p) => String(p) === value);
    if (preset !== undefined) {
      this._startPreset(preset);
    }
  }

  private _startPreset(preset: number): void {
    this._api.callService("timer", "start", {
      entity_id: this._stateObj!.entity_id,
      duration: preset,
    });
  }

  static styles = cardFeatureStyles;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-timer-presets-card-feature": HuiTimerPresetsCardFeature;
  }
}
