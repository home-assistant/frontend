import type { CSSResultGroup, TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { HASSDomEvent } from "../../../../../common/dom/fire_event";
import { navigate } from "../../../../../common/navigate";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
  DataTableRowData,
} from "../../../../../components/data-table/ha-data-table";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-relative-time";
import { devicesContext } from "../../../../../data/context";
import type { InfraredDevice } from "../../../../../data/infrared";
import "../../../../../layouts/hass-tabs-subpage-data-table";
import type { PageNavigation } from "../../../../../layouts/hass-tabs-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistant, Route } from "../../../../../types";

interface InfraredDeviceRow extends InfraredDevice {
  type_label: string;
}

@customElement("infrared-devices-page")
export class InfraredDevicesPage extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: devicesContext, subscribe: true })
  private _registryDevices?: HomeAssistant["devices"];

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public devices: InfraredDevice[] = [];

  private _tabs: PageNavigation[] = [
    {
      translationKey: "ui.panel.config.infrared.devices_navigation",
      path: "/config/infrared/devices",
    },
  ];

  private _tableSettings = new DataTableSettingsController(this, {});

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer<InfraredDeviceRow> => ({
      name: {
        title: localize("ui.panel.config.infrared.name"),
        main: true,
        sortable: true,
        filterable: true,
        flex: 2,
        direction: "asc",
      },
      type_label: {
        title: localize("ui.panel.config.infrared.type"),
        urlName: "type",
        sortable: true,
        filterable: true,
        groupable: true,
      },
      last_used: {
        title: localize("ui.panel.config.infrared.last_used"),
        sortable: true,
        template: (device) =>
          device.last_used
            ? html`<ha-relative-time
                .datetime=${device.last_used}
                capitalize
              ></ha-relative-time>`
            : "—",
      },
    })
  );

  private _data = memoizeOne(
    (
      devices: InfraredDevice[],
      localize: LocalizeFunc
    ): InfraredDeviceRow[] => {
      const emitterLabel = localize(
        "component.infrared.entity_component.emitter.name"
      );
      const receiverLabel = localize(
        "component.infrared.entity_component.receiver.name"
      );
      return devices.map((device) => ({
        ...device,
        type_label:
          device.type === "both"
            ? `${emitterLabel}, ${receiverLabel}`
            : device.type === "emitter"
              ? emitterLabel
              : receiverLabel,
      }));
    }
  );

  protected render(): TemplateResult {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        .route=${this.route}
        .tabs=${this._tabs}
        back-path="/config/infrared"
        clickable
        .columns=${this._columns(this._localize)}
        .data=${this._data(this.devices, this._localize)}
        .noDataText=${this._localize("ui.panel.config.infrared.no_devices")}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        .getRowHref=${this._getRowHref}
        @row-click=${this._handleRowClicked}
        sync-url
      ></hass-tabs-subpage-data-table>
    `;
  }

  private _getRowHref = (device: DataTableRowData) =>
    this._registryDevices?.[device.id]
      ? `/config/devices/device/${device.id}`
      : undefined;

  private _handleRowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    const deviceId = ev.detail.id;
    if (this._registryDevices?.[deviceId]) {
      navigate(`/config/devices/device/${deviceId}`);
    }
  }

  static styles: CSSResultGroup = haStyle;
}

declare global {
  interface HTMLElementTagNameMap {
    "infrared-devices-page": InfraredDevicesPage;
  }
}
