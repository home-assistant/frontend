import type { ContextType } from "@lit/context";
import { mdiDotsVertical, mdiRestart } from "@mdi/js";
import {
  css,
  html,
  LitElement,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-alert";
import "../../components/ha-button";
import "../../components/ha-dialog-footer";
import "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import "../../components/animation/ha-fade-in";
import "../../components/ha-icon-button";
import "../../components/ha-items-display-editor";
import type {
  DisplayItem,
  DisplayValue,
} from "../../components/ha-items-display-editor";
import { computePanels } from "../../components/ha-sidebar";
import "../../components/ha-spinner";
import "../../components/ha-svg-icon";
import "../../components/ha-dialog";
import {
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../data/context";
import {
  fetchFrontendUserData,
  getLegacySidebarSetting,
  saveFrontendUserData,
} from "../../data/frontend";
import {
  getDefaultPanelUrlPath,
  getPanelIcon,
  getPanelIconPath,
  getPanelTitle,
} from "../../data/panel";
import { DirtyStateProviderMixin } from "../../mixins/dirty-state-provider-mixin";
import type {
  HomeAssistant,
  HomeAssistantUI,
  ValueChangedEvent,
} from "../../types";
import { showConfirmationDialog } from "../generic/show-dialog-box";

interface SidebarState {
  order: string[];
  hidden: string[];
}

@customElement("dialog-edit-sidebar")
class DialogEditSidebar extends DirtyStateProviderMixin<SidebarState>()(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, HomeAssistant["panels"]>({
    transformer: ({ panels }) => panels,
  })
  private _panels!: HomeAssistant["panels"];

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state() private _open = false;

  @state() private _order?: string[];

  @state() private _hidden?: string[];

  @state() private _error?: string;

  /**
   * If user has old localStorage values, show a confirmation dialog
   */
  @state() private _migrateToUserData = false;

  public async showDialog(): Promise<void> {
    this._open = true;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_open") && this._open) {
      this._getData();
    }
  }

  private async _getData() {
    try {
      const data = await fetchFrontendUserData(
        this._connection.connection,
        "sidebar"
      );
      this._order = data?.panelOrder;
      this._hidden = data?.hiddenPanels;

      // fallback to old localStorage values
      if (!this._order) {
        const storedOrder = getLegacySidebarSetting("sidebarPanelOrder");
        this._migrateToUserData = !!storedOrder;
        this._order = storedOrder ?? [];
      }
      if (!this._hidden) {
        const storedHidden = getLegacySidebarSetting("sidebarHiddenPanels");
        this._migrateToUserData = this._migrateToUserData || !!storedHidden;
        this._hidden = storedHidden ?? [];
      }
      const order = this._order ?? [];
      this._initDirtyTracking(
        { type: "deep" },
        { order, hidden: this._computeHiddenPanels() }
      );
    } catch (err: any) {
      this._error = err.message || err;
    }
  }

  private _dialogClosed(): void {
    this._open = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _panelList = memoizeOne((panels: HomeAssistant["panels"]) =>
    panels ? Object.values(panels) : []
  );

  private _computeHiddenPanels(): string[] {
    const panels = this._panelList(this._panels);
    const defaultPanel = getDefaultPanelUrlPath(
      this._config.userData,
      this._config.systemData,
      this._panels
    );

    const orderSet = new Set(this._order);
    const hiddenSet = new Set(this._hidden);

    for (const panel of panels) {
      if (
        panel.default_visible === false &&
        !orderSet.has(panel.url_path) &&
        !hiddenSet.has(panel.url_path)
      ) {
        hiddenSet.add(panel.url_path);
      }
    }

    if (hiddenSet.has(defaultPanel)) {
      hiddenSet.delete(defaultPanel);
    }

    return Array.from(hiddenSet);
  }

  private _renderContent(): TemplateResult {
    if (!this._order || !this._hidden) {
      return html`<ha-fade-in .delay=${500}
        ><ha-spinner size="large"></ha-spinner
      ></ha-fade-in>`;
    }

    if (this._error) {
      return html`<ha-alert alert-type="error">${this._error}</ha-alert>`;
    }

    const panels = this._panelList(this._panels);

    const defaultPanel = getDefaultPanelUrlPath(
      this._config.userData,
      this._config.systemData,
      this._panels
    );

    const [beforeSpacer, afterSpacer] = computePanels(
      this._panels,
      defaultPanel,
      this._order,
      this._hidden,
      this._i18n.locale
    );

    const hiddenPanels = this._computeHiddenPanels();

    const items = [
      ...beforeSpacer,
      ...panels.filter((panel) => hiddenPanels.includes(panel.url_path)),
      ...afterSpacer,
    ].map<DisplayItem>((panel) => ({
      value: panel.url_path,
      label:
        (getPanelTitle(this._i18n.localize, panel) || panel.url_path) +
        `${defaultPanel === panel.url_path ? ` (${this._i18n.localize("ui.sidebar.default")})` : ""}`,
      icon: getPanelIcon(panel),
      iconPath: getPanelIconPath(panel),
      disableHiding: panel.url_path === defaultPanel,
    }));

    return html`
      <ha-items-display-editor
        .value=${{
          order: this._order,
          hidden: hiddenPanels,
        }}
        .items=${items}
        @value-changed=${this._changed}
        dont-sort-visible
      >
      </ha-items-display-editor>
    `;
  }

  protected render() {
    const dialogTitle = this._i18n.localize("ui.sidebar.edit_sidebar");

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${dialogTitle}
        header-subtitle=${
          !this._migrateToUserData
            ? this._i18n.localize("ui.sidebar.edit_subtitle")
            : ""
        }
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        <ha-dropdown slot="headerActionItems" placement="bottom-end">
          <ha-icon-button
            slot="trigger"
            .label=${this._i18n.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          <ha-dropdown-item @click=${this._resetToDefaults}>
            <ha-svg-icon slot="icon" .path=${mdiRestart}></ha-svg-icon>
            ${this._i18n.localize("ui.sidebar.reset_to_defaults")}
          </ha-dropdown-item>
        </ha-dropdown>
        <div class="content">${this._renderContent()}</div>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._i18n.localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            .disabled=${!this._order || !this._hidden || !this.isDirtyState}
            @click=${this._save}
          >
            ${this._i18n.localize("ui.common.save")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _changed(ev: ValueChangedEvent<DisplayValue>): void {
    const { order = [], hidden = [] } = ev.detail.value;
    this._order = [...order];
    this._hidden = [...hidden];
    this._updateDirtyState({ order: this._order, hidden: this._hidden });
  }

  private _resetToDefaults = async () => {
    const confirmation = await showConfirmationDialog(this, {
      text: this._i18n.localize("ui.sidebar.reset_confirmation"),
      confirmText: this._i18n.localize("ui.common.reset"),
    });

    if (!confirmation) {
      return;
    }

    this._order = [];
    this._hidden = [];
    try {
      await saveFrontendUserData(this._connection.connection, "sidebar", {});
    } catch (err: any) {
      this._error = err.message || err;
    }
    this.closeDialog();
  };

  private async _save() {
    if (this._migrateToUserData) {
      const confirmation = await showConfirmationDialog(this, {
        destructive: true,
        text: this._i18n.localize("ui.sidebar.migrate_to_user_data"),
      });
      if (!confirmation) {
        return;
      }
    }

    try {
      await saveFrontendUserData(this._connection.connection, "sidebar", {
        panelOrder: this._order!,
        hiddenPanels: this._hidden!,
      });
    } catch (err: any) {
      this._error = err.message || err;
      return;
    }

    this._markDirtyStateClean();
    this.closeDialog();
  }

  static styles = css`
    ha-dialog {
      max-height: 90%;
      --dialog-content-padding: var(--ha-space-2) var(--ha-space-6);
    }

    @media all and (max-width: 580px), all and (max-height: 500px) {
      ha-dialog {
        min-width: 100%;
        min-height: 100%;
      }
    }

    ha-fade-in {
      display: flex;
      justify-content: center;
      align-items: center;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-edit-sidebar": DialogEditSidebar;
  }
}
