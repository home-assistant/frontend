import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { filterNavigationPages } from "../../../common/config/filter_navigation_pages";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
import "../../../components/ha-icon-next";
import type { CloudStatus } from "../../../data/cloud";
import { getConfigEntries } from "../../../data/config_entries";
import {
  apiContext,
  configContext,
  entitiesContext,
} from "../../../data/context";
import type { PageNavigation } from "../../../layouts/hass-tabs-subpage";
import {
  childPanelReadyContext,
  type RegisterChildPanelReady,
} from "../../../layouts/panel-ready";
import type { HomeAssistant, HomeAssistantConfig } from "../../../types";
import "../../../components/ha-config-navigation-list";

@customElement("ha-config-navigation")
class HaConfigNavigation extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public pages!: PageNavigation[];

  @property() public label?: string;

  @state() private _visiblePages?: PageNavigation[];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _hasBluetoothConfigEntries = false;

  private _bluetoothEntriesLoaded?: Promise<void>;

  private _childReadyRegistered = false;

  private _filterNavigationPages = memoizeOne(
    (
      hassConfig: HomeAssistantConfig,
      entities: HomeAssistant["entities"],
      pages: PageNavigation[],
      hasBluetoothConfigEntries: boolean
    ) =>
      filterNavigationPages(hassConfig, entities, pages, {
        hasBluetoothConfigEntries,
      })
  );

  @consume({ context: childPanelReadyContext, subscribe: true })
  private _registerChildPanelReady?: RegisterChildPanelReady;

  protected override updated(changedProps: PropertyValues) {
    super.updated(changedProps);

    if (!this.pages || !this._hassConfig || !this._entities) {
      return;
    }

    if (
      changedProps.has("pages") ||
      changedProps.has("_hassConfig") ||
      changedProps.has("_entities")
    ) {
      const ready = this._resolveVisiblePages();
      if (!this._childReadyRegistered && this._registerChildPanelReady) {
        this._registerChildPanelReady(ready);
        this._childReadyRegistered = true;
      }
      return;
    }

    if (!this._childReadyRegistered && this._registerChildPanelReady) {
      this._registerChildPanelReady(this._resolveVisiblePages());
      this._childReadyRegistered = true;
    }
  }

  protected render(): TemplateResult {
    const pages = (this._visiblePages ?? []).map((page) => ({
      ...page,
      name:
        page.name ||
        this._localize(`ui.panel.config.dashboard.${page.translationKey}.main`),
      description:
        page.component === "cloud" && (page.info as CloudStatus)
          ? page.info.logged_in
            ? `
                  ${this._localize("ui.panel.config.cloud.description_login")}
                `
            : `
                  ${this._localize(
                    "ui.panel.config.cloud.description_features"
                  )}
                `
          : `
                ${
                  page.description ||
                  this._localize(
                    `ui.panel.config.dashboard.${page.translationKey}.secondary`
                  )
                }
              `,
    }));
    const label = this.label ?? this._localize("panel.config");
    return html`
      <div class="visually-hidden" role="heading" aria-level="2">${label}</div>
      <ha-config-navigation-list
        has-secondary
        .narrow=${this.narrow}
        .pages=${pages}
        .label=${label}
      ></ha-config-navigation-list>
    `;
  }

  private _loadBluetoothEntries(): Promise<void> {
    if (!this._bluetoothEntriesLoaded) {
      this._bluetoothEntriesLoaded = getConfigEntries(this._api, {
        domain: "bluetooth",
      })
        .then((entries) => {
          this._hasBluetoothConfigEntries = entries.length > 0;
        })
        .catch(() => {
          this._hasBluetoothConfigEntries = false;
        });
    }
    return this._bluetoothEntriesLoaded;
  }

  private async _resolveVisiblePages(): Promise<void> {
    if (this.pages.some((page) => page.component === "bluetooth")) {
      await this._loadBluetoothEntries();
    }

    const visiblePages = this._filterNavigationPages(
      this._hassConfig,
      this._entities,
      this.pages,
      this._hasBluetoothConfigEntries
    );
    const currentVisiblePages = this._visiblePages;
    if (
      !currentVisiblePages ||
      visiblePages.length !== currentVisiblePages.length ||
      visiblePages.some((page, index) => page !== currentVisiblePages[index])
    ) {
      this._visiblePages = visiblePages;
    }
    await this.updateComplete;
  }

  static styles: CSSResultGroup = css`
    /* Accessibility */
    .visually-hidden {
      position: absolute;
      overflow: hidden;
      clip: rect(0 0 0 0);
      height: 1px;
      width: 1px;
      margin: -1px;
      padding: 0;
      border: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-navigation": HaConfigNavigation;
  }
}
