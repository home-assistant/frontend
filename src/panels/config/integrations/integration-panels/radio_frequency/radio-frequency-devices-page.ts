import type { CSSResultGroup, TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../../../common/controllers/data-table-settings-controller";
import { navigate } from "../../../../../common/navigate";
import type { HASSDomEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
} from "../../../../../components/data-table/ha-data-table";
import "../../../../../components/ha-relative-time";
import { UNAVAILABLE, UNKNOWN } from "../../../../../data/entity/entity";
import {
  formatFrequencyRanges,
  type RadioFrequencyDevice,
} from "../../../../../data/radio_frequency";
import "../../../../../layouts/hass-tabs-subpage-data-table";
import type { PageNavigation } from "../../../../../layouts/hass-tabs-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistant, Route } from "../../../../../types";

interface RadioFrequencyDeviceRow {
  id: string;
  name: string;
  type: string;
  frequencies: string;
  last_used?: string;
  device_id: string | null;
}

@customElement("radio-frequency-devices-page")
export class RadioFrequencyDevicesPage extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false })
  public devices: RadioFrequencyDevice[] = [];

  private _tabs: PageNavigation[] = [
    {
      translationKey: "ui.panel.config.radio_frequency.devices_navigation",
      path: "/config/radio-frequency/devices",
    },
  ];

  private _tableSettings = new DataTableSettingsController(this, {});

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer => {
      const columns: DataTableColumnContainer<RadioFrequencyDeviceRow> = {
        name: {
          title: localize("ui.panel.config.radio_frequency.name"),
          sortable: true,
          filterable: true,
          showNarrow: true,
          main: true,
          flex: 2,
          direction: "asc",
        },
        type: {
          title: localize("ui.panel.config.radio_frequency.type"),
          urlName: "type",
          sortable: true,
          filterable: true,
          groupable: true,
        },
        frequencies: {
          title: localize("ui.panel.config.radio_frequency.frequencies"),
          sortable: true,
          filterable: true,
          flex: 2,
          template: (device) => device.frequencies || "—",
        },
        last_used: {
          title: localize("ui.panel.config.radio_frequency.last_used"),
          sortable: true,
          template: (device) =>
            device.last_used
              ? html`<ha-relative-time
                  .datetime=${device.last_used}
                  capitalize
                ></ha-relative-time>`
              : "—",
        },
      };

      return columns;
    }
  );

  private _data = memoizeOne(
    (
      devices: RadioFrequencyDevice[],
      states: HomeAssistant["states"],
      formatEntityName: HomeAssistant["formatEntityName"],
      localize: LocalizeFunc,
      locale: HomeAssistant["locale"]
    ): RadioFrequencyDeviceRow[] =>
      devices.map((device) => {
        const stateObj = states[device.entity_id];
        // The entity state holds the timestamp the entity was last used
        // (or unknown/unavailable when it never has been).
        const state = stateObj?.state;
        const last_used =
          state &&
          state !== UNAVAILABLE &&
          state !== UNKNOWN &&
          !isNaN(new Date(state).getTime())
            ? state
            : undefined;
        return {
          id: device.entity_id,
          name: stateObj ? formatEntityName(stateObj) : device.entity_id,
          type: localize(
            `component.radio_frequency.entity_component.${device.type}.name`
          ),
          frequencies: formatFrequencyRanges(
            device.supported_frequency_ranges,
            locale
          ),
          last_used,
          device_id: device.device_id,
        };
      })
  );

  protected render(): TemplateResult {
    return html`
      <hass-tabs-subpage-data-table
        .hass=${this.hass}
        .narrow=${this.narrow}
        .route=${this.route}
        .tabs=${this._tabs}
        back-path="/config/radio-frequency/dashboard"
        .columns=${this._columns(this.hass.localize)}
        .data=${this._data(
          this.devices,
          this.hass.states,
          this.hass.formatEntityName,
          this.hass.localize,
          this.hass.locale
        )}
        .noDataText=${this.hass.localize(
          "ui.panel.config.radio_frequency.no_devices"
        )}
        @row-click=${this._handleRowClicked}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        clickable
        sync-url
      ></hass-tabs-subpage-data-table>
    `;
  }

  private _handleRowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    const device = this.devices.find((d) => d.entity_id === ev.detail.id);
    if (device?.device_id) {
      navigate(`/config/devices/device/${device.device_id}`);
    }
  }

  static styles: CSSResultGroup = haStyle;
}

declare global {
  interface HTMLElementTagNameMap {
    "radio-frequency-devices-page": RadioFrequencyDevicesPage;
  }
}
