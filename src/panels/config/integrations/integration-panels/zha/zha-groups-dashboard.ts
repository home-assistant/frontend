import { mdiFolderMultipleOutline, mdiPlus } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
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
} from "../../../../../components/data-table/ha-data-table";
import "../../../../../components/ha-button";
import "../../../../../components/ha-icon-button";
import { apiContext, uiContext } from "../../../../../data/context";
import type { ZHAGroup } from "../../../../../data/zha";
import { fetchGroups } from "../../../../../data/zha";
import type { PageNavigation } from "../../../../../layouts/hass-tabs-subpage";
import "../../../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../../../resources/styles";
import type { Route } from "../../../../../types";
import { formatAsPaddedHex, sortZHAGroups } from "./functions";
import { renderAddShortcutTooltip } from "../../../../../mixins/keyboard-shortcut-mixin";

const groupsTab: PageNavigation[] = [
  {
    translationKey: "ui.panel.config.zha.groups.caption",
    path: "/config/zha/groups",
    iconPath: mdiFolderMultipleOutline,
  },
];

export interface GroupRowData extends ZHAGroup {
  group?: GroupRowData;
  id?: string;
}

@customElement("zha-groups-dashboard")
export class ZHAGroupsDashboard extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() private _groups: ZHAGroup[] = [];

  @state() private _loading = true;

  @state() private _loadFailed = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _firstUpdatedCalled = false;

  private _tableSettings = new DataTableSettingsController(this, {});

  public connectedCallback(): void {
    super.connectedCallback();
    if (this._firstUpdatedCalled) {
      this._fetchGroups();
    }
  }

  protected firstUpdated(changedProperties: PropertyValues<this>): void {
    super.firstUpdated(changedProperties);
    this._fetchGroups();
    this._firstUpdatedCalled = true;
  }

  private _formattedGroups = memoizeOne((groups: ZHAGroup[]) => {
    let outputGroups: GroupRowData[] = groups;

    outputGroups = outputGroups.map((group) => ({
      ...group,
      id: String(group.group_id),
    }));

    return outputGroups;
  });

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer => {
      const columns: DataTableColumnContainer<GroupRowData> = {
        name: {
          title: localize("ui.panel.config.zha.groups.groups"),
          sortable: true,
          filterable: true,
          showNarrow: true,
          main: true,
          hideable: false,
          moveable: false,
          direction: "asc",
          flex: 2,
        },
        group_id: {
          title: localize("ui.panel.config.zha.groups.group_id"),
          type: "numeric",
          template: (group) => html` ${formatAsPaddedHex(group.group_id)} `,
          sortable: true,
        },
        members: {
          title: localize("ui.panel.config.zha.groups.members"),
          type: "numeric",
          template: (group) => html` ${group.members.length} `,
          sortable: true,
        },
      };

      return columns;
    }
  );

  protected render(): TemplateResult {
    return html`
      <hass-tabs-subpage-data-table
        .tabs=${groupsTab}
        back-path="/config/zha/dashboard"
        .narrow=${this.narrow}
        .route=${this.route}
        .columns=${this._columns(this._localize)}
        .loading=${this._loading}
        .data=${this._formattedGroups(this._groups)}
        .loadError=${
          this._loadFailed
            ? this._localize("ui.panel.config.zha.groups.load_failed")
            : undefined
        }
        @retry-load=${this._retryFetchGroups}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        @row-click=${this._handleRowClicked}
        clickable
        has-fab
        sync-url
      >
        <ha-button href="/config/zha/group-add" slot="fab" id="fab" size="l">
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._localize("ui.panel.config.zha.groups.add_group")}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-tabs-subpage-data-table>
    `;
  }

  private async _fetchGroups() {
    try {
      this._groups = (await fetchGroups(this._api.callWS)).sort(sortZHAGroups);
      this._loadFailed = false;
    } catch {
      this._loadFailed = true;
    } finally {
      this._loading = false;
    }
  }

  private _retryFetchGroups() {
    this._loading = true;
    this._fetchGroups();
  }

  private _handleRowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    const groupId = ev.detail.id;
    navigate(`/config/zha/group/${groupId}`);
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        a {
          color: var(--primary-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zha-groups-dashboard": ZHAGroupsDashboard;
  }
}
