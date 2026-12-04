import type { ContextType } from "@lit/context";
import { mdiPlus } from "@mdi/js";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-card";
import "../../../../components/ha-svg-icon";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/list/ha-list-base";
import { showAutomationEditor } from "../../../../data/automation";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
} from "../../../../data/context";
import type { DeviceTrigger } from "../../../../data/device/device_automation";
import type { LabeledDeviceTrigger } from "./device-triggers";
import {
  deviceTriggerConfig,
  fetchDeviceLevelTriggers,
  labelDeviceTriggers,
} from "./device-triggers";

const MAX_VISIBLE_TRIGGERS = 5;

@customElement("ha-device-triggers-card")
export class HaDeviceTriggersCard extends LitElement {
  @property({ attribute: false }) public deviceId!: string;

  @property({ type: Boolean }) public disabled = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state() private _triggers: DeviceTrigger[] = [];

  @state() private _showAll = false;

  // Counts fetches, so only the response of the latest one is used
  private _fetchId = 0;

  private _labeledTriggers = memoizeOne(
    (
      triggers: DeviceTrigger[],
      localize: LocalizeFunc,
      language: string
    ): LabeledDeviceTrigger[] =>
      labelDeviceTriggers(
        triggers,
        localize,
        this._formatters.formatEntityName,
        language
      )
  );

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("deviceId")) {
      this._triggers = [];
      this._showAll = false;
      this._fetchTriggers();
    }
  }

  protected render() {
    if (!this._triggers.length) {
      return nothing;
    }

    const triggers = this._labeledTriggers(
      this._triggers,
      this._i18n.localize,
      this._i18n.locale.language
    );
    const visibleTriggers = this._showAll
      ? triggers
      : triggers.slice(0, MAX_VISIBLE_TRIGGERS);
    const heading = this._i18n.localize(
      "ui.panel.config.devices.device_triggers.heading"
    );

    return html`
      <ha-card outlined .header=${heading}>
        <ha-list-base .ariaLabel=${heading}>
          ${visibleTriggers.map(
            ({ label }, index) => html`
              <ha-list-item-button
                .headline=${label}
                .disabled=${this.disabled}
                data-index=${index}
                @click=${this._createAutomation}
              >
                <ha-svg-icon slot="end" .path=${mdiPlus}></ha-svg-icon>
              </ha-list-item-button>
            `
          )}
        </ha-list-base>
        ${
          !this._showAll && triggers.length > MAX_VISIBLE_TRIGGERS
            ? html`
                <button class="show-more" @click=${this._showAllTriggers}>
                  ${this._i18n.localize(
                    "ui.panel.config.devices.device_triggers.show_more",
                    { count: triggers.length - MAX_VISIBLE_TRIGGERS }
                  )}
                </button>
              `
            : nothing
        }
      </ha-card>
    `;
  }

  private async _fetchTriggers() {
    // A newer fetch, also for the same device after going to another one and
    // back, makes this one stale
    const fetchId = ++this._fetchId;
    const deviceId = this.deviceId;
    if (!deviceId) {
      return;
    }
    const triggers = await fetchDeviceLevelTriggers(this._api.callWS, deviceId);
    if (fetchId !== this._fetchId) {
      return;
    }
    if (triggers.length) {
      // Load the whole category, so it is loaded again when the language
      // changes
      this._i18n.loadBackendTranslation("device_automation");
    }
    this._triggers = triggers;
  }

  private _createAutomation(ev: Event) {
    const index = Number((ev.currentTarget as HTMLElement).dataset.index);
    const labeled = this._labeledTriggers(
      this._triggers,
      this._i18n.localize,
      this._i18n.locale.language
    )[index];
    if (!labeled) {
      return;
    }
    showAutomationEditor({ triggers: [deviceTriggerConfig(labeled.trigger)] });
  }

  private _showAllTriggers() {
    this._showAll = true;
  }

  static styles = css`
    :host {
      display: block;
    }

    ha-list-base {
      margin-top: -24px;
      --ha-list-padding: var(--ha-space-4) 0;
    }

    ha-list-item-button {
      --ha-row-item-min-height: 40px;
      --ha-row-item-padding-block: 0;
    }

    ha-list-item-button ha-svg-icon {
      color: var(--secondary-text-color);
    }

    button.show-more {
      margin-top: -12px;
      color: var(--primary-color);
      text-align: start;
      cursor: pointer;
      background: none;
      border: none;
      padding: var(--ha-space-4);
      font: inherit;
    }
    button.show-more:focus-visible {
      outline: none;
      text-decoration: underline;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-device-triggers-card": HaDeviceTriggersCard;
  }
}
