import type { ContextType } from "@lit/context";
import { dump } from "js-yaml";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { until } from "lit/directives/until";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type {
  DataTableColumnContainer,
  DataTableRowData,
  RowClickedEvent,
} from "../../../components/data-table/ha-data-table";
import { apiContext, configContext } from "../../../data/context";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import type {
  HardwareDevice,
  HassioHardwareInfo,
} from "../../../data/hassio/hardware";
import { fetchHassioHardwareInfo } from "../../../data/hassio/hardware";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HomeAssistant, HomeAssistantConfig, Route } from "../../../types";
import { hardwareTabs } from "./ha-config-hardware";

interface HardwareDeviceRow extends HardwareDevice {
  id: string;
  attributes_string: string;
}

@customElement("ha-config-hardware-all")
class HaConfigHardwareAll extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistant["config"]>({
    transformer: (value) => value?.config,
  })
  private _hassConfig!: HomeAssistant["config"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _hardware?: HassioHardwareInfo;

  @state() private _error?: string;

  @state() private _loading = true;

  private _tableSettings = new DataTableSettingsController(this, {});

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer<HardwareDeviceRow> => ({
      name: {
        title: localize("ui.panel.config.hardware.system_hardware.name"),
        main: true,
        sortable: true,
        filterable: true,
        flex: 2,
      },
      dev_path: {
        title: localize("ui.panel.config.hardware.system_hardware.device_path"),
        sortable: true,
        filterable: true,
        flex: 2,
      },
      by_id: {
        title: localize("ui.panel.config.hardware.system_hardware.id"),
        sortable: true,
        filterable: true,
        flex: 2,
      },
      subsystem: {
        title: localize("ui.panel.config.hardware.system_hardware.subsystem"),
        sortable: true,
        filterable: true,
        flex: 1,
      },
      attributes_string: {
        title: "",
        filterable: true,
        hidden: true,
      },
    })
  );

  private _data = memoizeOne(
    (hardware: HassioHardwareInfo): DataTableRowData[] =>
      hardware.devices.map((device) => ({
        ...device,
        id: device.dev_path,
        attributes_string: Object.entries(device.attributes)
          .map(([key, value]) => `${key}: ${value}`)
          .join(" "),
      }))
  );

  protected firstUpdated(): void {
    this._load();
  }

  protected render() {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        back-path="/config/system"
        .route=${this.route}
        .tabs=${hardwareTabs(this._hassConfig)}
        clickable
        .columns=${this._columns(this._localize)}
        .loading=${this._loading}
        .data=${this._hardware ? this._data(this._hardware) : []}
        .noDataText=${
          this._error ||
          this._localize("ui.panel.config.hardware.loading_system_data")
        }
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        @row-click=${this._handleRowClicked}
        sync-url
      ></hass-tabs-subpage-data-table>
    `;
  }

  private async _load() {
    try {
      this._hardware = await fetchHassioHardwareInfo(this._api.callWS);
    } catch (err: any) {
      this._error = extractApiErrorMessage(err);
    } finally {
      this._loading = false;
    }
  }

  private _handleRowClicked(ev: CustomEvent<RowClickedEvent>) {
    const id = ev.detail.id;
    const device = this._hardware?.devices.find((dev) => dev.dev_path === id);
    if (!device) {
      return;
    }

    showAlertDialog(this, {
      title: device.name,
      subtitle: this._localize(
        "ui.panel.config.hardware.system_hardware.attributes"
      ),
      text: html`${until(this._renderHaCodeEditor(device))}`,
    });
  }

  private async _renderHaCodeEditor(device: HardwareDevice) {
    await import("../../../components/ha-code-editor");

    return html`<ha-code-editor
      mode="yaml"
      .value=${dump(device.attributes, { indent: 2 })}
      read-only
    ></ha-code-editor>`;
  }

  static styles: CSSResultGroup = css`
    ha-code-editor {
      direction: var(--direction);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-hardware-all": HaConfigHardwareAll;
  }
}
