import { mdiPencil } from "@mdi/js";
import type { Connection } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { property, query, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { deepEqual } from "../../common/util/deep-equal";
import "../../components/animation/ha-fade-in";
import "../../components/ha-button";
import "../../components/ha-icon-button";
import "../../components/ha-spinner";
import "../../components/ha-top-app-bar-fixed";
import { ConnectionSubscriptionController } from "../../data/connection-subscription-controller";
import {
  configContext,
  connectionContext,
  internationalizationContext,
} from "../../data/context";
import {
  fetchFrontendSystemDataAfterSaves,
  queueFrontendSystemDataSave,
  subscribeFrontendSystemData,
  type HomeSummaryPanelSystemDataKey,
} from "../../data/frontend";
import type { ActionConfig } from "../../data/lovelace/config/action";
import type { LovelaceStrategyViewConfig } from "../../data/lovelace/config/view";
import { ChildPanelReady } from "../../layouts/panel-ready";
import { haStyle } from "../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../types";
import { showToast } from "../../util/toast";
import type { Lovelace } from "../lovelace/types";
import "../lovelace/views/hui-view";
import type { HUIView } from "../lovelace/views/hui-view";
import "../lovelace/views/hui-view-background";
import "../lovelace/views/hui-view-container";

export abstract class HaHomeSummaryPanelBase<
  K extends HomeSummaryPanelSystemDataKey,
> extends LitElement {
  private _hass!: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    this._hass = hass;
    if (this._view) {
      this._view.hass = hass;
    }
  }

  @query("hui-view") private _view?: HUIView;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ connection }) => connection,
  })
  private _connection!: Connection;

  @state() private _lovelace?: Lovelace;

  @state() protected _config?: FrontendSystemData[K];

  @state() private _editMode = false;

  @state() private _searchParams = new URLSearchParams(window.location.search);

  protected abstract readonly _systemDataKey: K;

  private _childPanelReady?: ChildPanelReady;

  private _loadConfigPromise?: Promise<void>;

  private _loadConfigRevision = 0;

  private _pendingSaves = 0;

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeFrontendSystemData(
          connection,
          this._systemDataKey,
          ({ value }) => {
            if (this._pendingSaves) {
              return;
            }
            this._loadConfigRevision++;
            const config = value || ({} as FrontendSystemData[K]);
            if (deepEqual(config, this._config)) {
              return;
            }
            this._config = config;
            if (this._lovelace) {
              this._setLovelace();
            }
          }
        ),
    });
  }

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (!this.hasUpdated) {
      this._setup();
      return;
    }

    if (!changedProps.has("_hassConfig")) {
      return;
    }

    const oldState = (
      changedProps.get("_hassConfig") as HomeAssistantConfig | undefined
    )?.config?.state;
    if (
      oldState &&
      oldState !== "RUNNING" &&
      this._hassConfig.config?.state === "RUNNING"
    ) {
      this._setup();
    }
  }

  private async _setup() {
    this._loadConfigPromise = this._loadConfig();
    await Promise.all([
      this._i18n.loadFragmentTranslation("lovelace").catch((err) => {
        // eslint-disable-next-line no-console
        console.error("Failed to load Lovelace translations:", err);
      }),
      this._loadConfigPromise,
    ]);
    this._setLovelace();
  }

  private async _loadConfig() {
    const revision = ++this._loadConfigRevision;
    this._config = undefined;
    try {
      const data = await fetchFrontendSystemDataAfterSaves(
        this._connection,
        this._systemDataKey
      );
      if (revision !== this._loadConfigRevision) {
        return;
      }
      this._config = data || ({} as FrontendSystemData[K]);
    } catch (err) {
      if (revision !== this._loadConfigRevision) {
        return;
      }
      this._editMode = false;
      const key: HomeSummaryPanelSystemDataKey = this._systemDataKey;
      // eslint-disable-next-line no-console
      console.error(`Failed to load ${key} configuration:`, err);
      showToast(this, {
        message: this._i18n.localize(`ui.panel.${key}.editor.load_failed`),
        duration: 0,
        dismissable: true,
      });
    }
  }

  protected render() {
    const key: HomeSummaryPanelSystemDataKey = this._systemDataKey;
    return html`
      <ha-top-app-bar-fixed
        .narrow=${this.narrow}
        .backButton=${this._searchParams.has("historyBack")}
      >
        <div slot="title">${this._i18n.localize(`panel.${key}`)}</div>
        ${
          !this._hassConfig.user?.is_admin
            ? nothing
            : this._editMode
              ? html`<ha-button
                  slot="actionItems"
                  appearance="filled"
                  size="s"
                  @click=${this._exitEditMode}
                >
                  ${this._i18n.localize("ui.panel.lovelace.menu.exit_edit_mode")}
                </ha-button>`
              : this._config
                ? html`<ha-icon-button
                    slot="actionItems"
                    .path=${mdiPencil}
                    .label=${this._i18n.localize(`ui.panel.${key}.editor.title`)}
                    @click=${this._enterEditMode}
                  ></ha-icon-button>`
                : nothing
        }
        ${
          this._lovelace
            ? html`
                <hui-view-container>
                  <hui-view-background> </hui-view-background>
                  <hui-view
                    .hass=${this._hass}
                    .narrow=${this.narrow}
                    .lovelace=${this._lovelace}
                    .index=${0}
                    @item-visibility-changed=${this._visibilityChanged}
                    @ll-custom=${this._customAction}
                  ></hui-view>
                </hui-view-container>
              `
            : html`
                <ha-fade-in class="loading" .delay=${500}>
                  <ha-spinner size="large"></ha-spinner>
                </ha-fade-in>
              `
        }
      </ha-top-app-bar-fixed>
    `;
  }

  protected async _setLovelace() {
    if (this._loadConfigPromise) {
      await this._loadConfigPromise;
    }

    const view: LovelaceStrategyViewConfig = {
      strategy: {
        type: this._systemDataKey,
        ...this._strategyOptions(this._config),
        hidden: this._editMode ? undefined : this._config?.hidden,
      },
    };
    const config =
      this._lovelace && deepEqual(view, this._lovelace.config.views[0])
        ? this._lovelace.config
        : { views: [view] };

    this._childPanelReady ??= new ChildPanelReady(this);
    this._lovelace = {
      config,
      rawConfig: config,
      editMode: this._editMode,
      hiddenIds: this._config?.hidden,
      strategyEditSupport: true,
      urlPath: this._systemDataKey,
      mode: "generated",
      locale: this._i18n.locale,
      enableFullEditMode: () => undefined,
      saveConfig: async () => undefined,
      deleteConfig: async () => undefined,
      setEditMode: this._setEditMode,
      showToast: () => undefined,
    };
  }

  private _setEditMode = (editMode: boolean) => {
    this._editMode = editMode;
    if (!editMode && !this._config) {
      this._loadConfigPromise = this._loadConfig();
    }
    this._setLovelace();
  };

  private _enterEditMode = () => {
    this._setEditMode(true);
  };

  private _exitEditMode = () => {
    this._setEditMode(false);
  };

  private _visibilityChanged = (
    ev: HASSDomEvent<HASSDomEvents["item-visibility-changed"]>
  ) => {
    if (!this._config) {
      return;
    }
    const { id, hidden } = ev.detail;
    const hiddenIds = (this._config.hidden ?? []).filter(
      (hiddenId) => hiddenId !== id
    );
    if (hidden) {
      hiddenIds.push(id);
    }
    this._saveConfig({
      ...this._config,
      hidden: hiddenIds.length ? hiddenIds : undefined,
    });
    this._setLovelace();
  };

  protected _strategyOptions(
    _config?: FrontendSystemData[K]
  ): Record<string, unknown> {
    return {};
  }

  protected _handleCustomAction?(action: ActionConfig): void;

  private _customAction = (ev: HASSDomEvent<HASSDomEvents["ll-custom"]>) => {
    this._handleCustomAction?.(ev.detail);
  };

  protected _saveConfig(config: FrontendSystemData[K]): Promise<boolean> {
    this._config = config;
    this._pendingSaves++;
    const key: HomeSummaryPanelSystemDataKey = this._systemDataKey;
    return queueFrontendSystemDataSave(
      this._connection,
      this._systemDataKey,
      config
    )
      .then(() => true)
      .finally(() => {
        this._pendingSaves--;
      })
      .catch(async (err) => {
        // eslint-disable-next-line no-console
        console.error(`Failed to save ${key} configuration:`, err);
        showToast(this, {
          message: this._i18n.localize(`ui.panel.${key}.editor.save_failed`),
          duration: 0,
          dismissable: true,
        });
        if (config === this._config) {
          await this._loadConfig();
          await this._setLovelace();
        }
        return false;
      });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          user-select: none;
        }
        hui-view-container {
          position: relative;
          display: flex;
          min-height: 100%;
          box-sizing: border-box;
        }
        hui-view {
          flex: 1 1 100%;
          max-width: 100%;
        }
        .loading {
          display: flex;
          align-items: center;
          justify-content: center;
          height: 100%;
        }
      `,
    ];
  }
}
