import type { RenderItemFunction } from "@lit-labs/virtualizer/virtualize";
import { mdiClose } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-spinner";
import "../../../../../components/input/ha-input-search";
import "../../../../../components/item/ha-list-item-option";
import "../../../../../components/list/ha-list-selectable-virtualized";
import { apiContext, areasContext } from "../../../../../data/context";
import type { ZHADeviceEndpoint, ZHAGroup } from "../../../../../data/zha";
import {
  addMembersToGroup,
  computeZHAEntityName,
  fetchGroup,
  fetchGroupableDevices,
} from "../../../../../data/zha";
import type { HassDialog } from "../../../../../dialogs/make-dialog-manager";
import { DirtyStateProviderMixin } from "../../../../../mixins/dirty-state-provider-mixin";
import { haStyleScrollbar } from "../../../../../resources/styles";
import type { ZHAAddGroupMembersDialogParams } from "./show-dialog-zha-add-group-members";

interface AddMembersFormState {
  selected: string[];
}

@customElement("dialog-zha-add-group-members")
class DialogZHAAddGroupMembers
  extends DirtyStateProviderMixin<AddMembersFormState>()(LitElement)
  implements HassDialog<ZHAAddGroupMembersDialogParams>
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _deviceEndpoints: ZHADeviceEndpoint[] = [];

  @state() private _filter = "";

  @state() private _group?: ZHAGroup;

  @state() private _loading = false;

  @state() private _open = false;

  @state() private _params?: ZHAAddGroupMembersDialogParams;

  @state() private _processingAdd = false;

  @state() private _selectedDevicesToAdd: string[] = [];

  private _fetchDataToken = 0;

  public showDialog(params: ZHAAddGroupMembersDialogParams): void {
    this._params = params;
    this._deviceEndpoints = [];
    this._filter = "";
    this._group = undefined;
    this._selectedDevicesToAdd = [];
    this._open = true;
    this._initDirtyTracking({ type: "deep" }, { selected: [] });
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    if (changedProps.has("_params") && this._params) {
      this._fetchData();
    }
  }

  public closeDialog(): boolean {
    if (this._processingAdd) {
      return false;
    }
    this._open = false;
    return true;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    this._deviceEndpoints = [];
    this._filter = "";
    this._group = undefined;
    this._loading = false;
    this._processingAdd = false;
    this._selectedDevicesToAdd = [];
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this._params) {
      return nothing;
    }

    const deviceEndpoints = this._filteredDeviceEndpoints(
      this._filter,
      this._availableDeviceEndpoints
    );
    const showSearch =
      this._availableDeviceEndpoints.length > 5 || this._filter;

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize("ui.panel.config.zha.groups.add_members")}
        ?prevent-scrim-close=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        <ha-icon-button
          slot="headerNavigationIcon"
          .label=${this._localize("ui.common.close")}
          .path=${mdiClose}
          .disabled=${this._processingAdd}
          @click=${this.closeDialog}
        ></ha-icon-button>
        <div class="content">
          ${
            this._loading
              ? this._renderLoadingSpinner()
              : html`
                  ${
                    showSearch
                      ? html`
                          <ha-input-search
                            appearance="outlined"
                            .value=${this._filter}
                            @input=${this._handleFilterChanged}
                          ></ha-input-search>
                        `
                      : nothing
                  }
                  <div class="list-container">
                    ${
                      deviceEndpoints.length
                        ? html`
                            <ha-list-selectable-virtualized
                              multi
                              .rows=${deviceEndpoints}
                              .rowRenderer=${this._renderDeviceEndpoint}
                              @ha-list-item-selected=${this._handleSelected}
                              @ha-list-item-deselected=${this._handleDeselected}
                            >
                            </ha-list-selectable-virtualized>
                          `
                        : html`
                            <div class="empty-list">
                              ${
                                this._filter
                                  ? this._localize(
                                      "ui.panel.config.zha.groups.no_devices_found"
                                    )
                                  : this._localize(
                                      "ui.panel.config.zha.groups.no_devices_to_add"
                                    )
                              }
                            </div>
                          `
                    }
                  </div>
                `
          }
        </div>

        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
            .disabled=${this._processingAdd}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            .disabled=${
              this._loading || !this.isDirtyState || this._processingAdd
            }
            .loading=${this._processingAdd}
            @click=${this._addMembersToGroup}
          >
            ${this._localize("ui.panel.config.zha.groups.add_members")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _renderLoadingSpinner(): TemplateResult {
    return html`
      <div class="spinner-container">
        <ha-spinner size="medium"></ha-spinner>
      </div>
    `;
  }

  private get _availableDeviceEndpoints(): ZHADeviceEndpoint[] {
    if (!this._group) {
      return [];
    }

    return this._deviceEndpoints.filter(
      (deviceEndpoint) =>
        !this._group!.members.some(
          (member) =>
            member.device.ieee === deviceEndpoint.device.ieee &&
            member.endpoint_id === deviceEndpoint.endpoint_id
        )
    );
  }

  private _filteredDeviceEndpoints = memoizeOne(
    (filter: string, availableDeviceEndpoints: ZHADeviceEndpoint[]) => {
      const normalizedFilter = filter.trim().toLowerCase();
      let deviceEndpoints = availableDeviceEndpoints;

      if (normalizedFilter) {
        deviceEndpoints = deviceEndpoints.filter((deviceEndpoint) =>
          [
            this._deviceEndpointName(deviceEndpoint),
            this._deviceEndpointDetails(deviceEndpoint),
            deviceEndpoint.device.ieee,
            deviceEndpoint.device.manufacturer,
            deviceEndpoint.device.model,
          ]
            .filter(Boolean)
            .some((value) => value!.toLowerCase().includes(normalizedFilter))
        );
      }

      return deviceEndpoints.map((deviceEndpoint) => ({
        id: this._deviceEndpointId(deviceEndpoint),
        interactive: true,
        ...deviceEndpoint,
      }));
    }
  );

  private _renderDeviceEndpoint: RenderItemFunction<ZHADeviceEndpoint> = (
    deviceEndpoint
  ) => {
    const id = this._deviceEndpointId(deviceEndpoint);

    return html`
      <ha-list-item-option
        appearance="checkbox"
        .value=${id}
        .selected=${this._selectedDevicesToAdd.includes(id)}
      >
        <span slot="headline">${this._deviceEndpointName(deviceEndpoint)}</span>
        <span slot="supporting-text">
          ${this._deviceEndpointDetails(deviceEndpoint)}
        </span>
      </ha-list-item-option>
    `;
  };

  private _deviceEndpointId(deviceEndpoint: ZHADeviceEndpoint): string {
    return `${deviceEndpoint.device.ieee}_${deviceEndpoint.endpoint_id}`;
  }

  private _deviceEndpointName(deviceEndpoint: ZHADeviceEndpoint): string {
    return deviceEndpoint.device.user_given_name || deviceEndpoint.device.name;
  }

  private _deviceEndpointDetails(deviceEndpoint: ZHADeviceEndpoint): string {
    const deviceName = this._deviceEndpointName(deviceEndpoint);
    const entityNames = deviceEndpoint.entities.map((entity) =>
      computeZHAEntityName(entity, deviceName)
    );
    const entitySummary = entityNames.length
      ? entityNames.length > 2
        ? `${entityNames.slice(0, 2).join(", ")} +${entityNames.length - 2}`
        : entityNames.join(", ")
      : this._localize("ui.panel.config.zha.groups.no_entities");

    return [
      deviceEndpoint.device.area_id
        ? this._areas?.[deviceEndpoint.device.area_id]?.name
        : undefined,
      `${this._localize("ui.panel.config.zha.groups.endpoint")} ${
        deviceEndpoint.endpoint_id
      }`,
      entitySummary,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  private async _fetchData(): Promise<void> {
    const token = ++this._fetchDataToken;
    this._loading = true;
    const [group, deviceEndpoints] = await Promise.all([
      fetchGroup(this._api.callWS, this._params!.groupId),
      fetchGroupableDevices(this._api.callWS),
    ]);

    if (token !== this._fetchDataToken || !this._params) {
      return;
    }

    this._group = group;
    this._deviceEndpoints = deviceEndpoints;
    this._loading = false;
  }

  private _handleFilterChanged(ev: Event): void {
    this._filter = (ev.currentTarget as HTMLInputElement).value;
  }

  private _handleSelected(ev: CustomEvent<number>): void {
    let selectedDevicesToAdd = this._selectedDevicesToAdd;
    const item = this._filteredDeviceEndpoints(
      this._filter,
      this._availableDeviceEndpoints
    )[ev.detail];
    if (item && !selectedDevicesToAdd.includes(item.id)) {
      selectedDevicesToAdd = [...selectedDevicesToAdd, item.id];
    }

    this._selectedDevicesToAdd = selectedDevicesToAdd;
    this._updateDirtyState({ selected: this._selectedDevicesToAdd });
  }

  private _handleDeselected(ev: CustomEvent<number>): void {
    let selectedDevicesToAdd = this._selectedDevicesToAdd;
    const item = this._filteredDeviceEndpoints(
      this._filter,
      this._availableDeviceEndpoints
    )[ev.detail];
    if (item && selectedDevicesToAdd.includes(item.id)) {
      selectedDevicesToAdd = selectedDevicesToAdd.filter(
        (value) => value !== item.id
      );
    }
    this._selectedDevicesToAdd = selectedDevicesToAdd;
    this._updateDirtyState({ selected: this._selectedDevicesToAdd });
  }

  private async _addMembersToGroup(): Promise<void> {
    this._processingAdd = true;
    try {
      const members = this._selectedDevicesToAdd.map((member) => {
        const memberParts = member.split("_");
        return { ieee: memberParts[0], endpoint_id: memberParts[1] };
      });
      const group = await addMembersToGroup(
        this._api.callWS,
        this._params!.groupId,
        members
      );
      this._params!.devicesAddedCallback(group);
      this._processingAdd = false;
      this._markDirtyStateClean();
      this.closeDialog();
    } finally {
      this._processingAdd = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleScrollbar,
      css`
        ha-dialog {
          --dialog-content-padding: 0;
        }

        .content {
          display: flex;
          flex-direction: column;
          height: min(520px, calc(100vh - 240px));
        }

        ha-input-search {
          display: block;
          margin: 0 var(--ha-space-4) var(--ha-space-2);
        }

        ha-list-selectable {
          display: block;
          width: 100%;
          height: 100%;
        }

        ha-list-selectable::part(base) {
          width: 100%;
          height: 100%;
        }

        .list-container {
          flex: 1 1 auto;
          width: 100%;
          min-height: 0;
          overflow: hidden;
        }

        ha-list-selectable-virtualized {
          display: block;
          width: 100%;
          height: 100%;
          contain: size layout !important;
        }

        ha-list-item-option {
          display: block;
          width: 100%;
          height: 64px;
          box-sizing: border-box;
          --ha-row-item-min-height: 64px;
        }

        .spinner-container {
          display: flex;
          flex: 1 1 auto;
          align-items: center;
          justify-content: center;
          min-height: 160px;
        }

        ha-spinner {
          display: block;
        }

        .empty-list {
          padding: var(--ha-space-6);
          color: var(--secondary-text-color);
          text-align: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zha-add-group-members": DialogZHAAddGroupMembers;
  }
}
