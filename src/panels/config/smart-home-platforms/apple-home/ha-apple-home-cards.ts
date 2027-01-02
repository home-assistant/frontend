import {
  mdiCctv,
  mdiEyeOff,
  mdiGestureTapButton,
  mdiHomeOutline,
  mdiInformationOutline,
  mdiLock,
  mdiShapeOutline,
  mdiSwapHorizontal,
} from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { domainToName } from "../../../../data/integration";
import { entitiesFilterQueryString } from "../../../../common/url/entities-query-params";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-next";
import "../../../../components/ha-svg-icon";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/item/ha-row-item";
import "../../../../components/list/ha-list-nav";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
  labelsContext,
  registriesContext,
  statesContext,
} from "../../../../data/context";
import type {
  HomeKitAccessory,
  HomeKitBridge,
  HomeKitCatalog,
  HomeKitEntityInfo,
  HomeKitOverview,
  HomeKitRules,
} from "../../../../data/homekit";
import {
  effectiveHomeKitDomains,
  updateHomeKitEntry,
} from "../../../../data/homekit";
import {
  showAlertDialog,
  showConfirmationDialog,
  showPromptDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import { showListItemsDialog } from "../../../../dialogs/dialog-list-items/show-list-items-dialog";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../types";
import {
  APPLE_HOME_ENTITIES_PATH,
  APPLE_HOME_PATH,
  confirmDeleteEntry,
  confirmUnpair,
  describeExceptions,
  describeShowAs,
  describeTypes,
  describeWhere,
  entityName,
  runAppleHomeAction,
  showAsChangedIds,
  DOMAIN_ICONS,
} from "./apple-home-helpers";
import { appleHomePageStyles } from "./apple-home-styles";

const footnoteStyles = css`
  .footnote {
    display: flex;
    align-items: flex-start;
    gap: var(--ha-space-2);
    margin: 0;
    color: var(--secondary-text-color);
    font-size: var(--ha-font-size-s);
  }
  .footnote ha-svg-icon {
    --mdc-icon-size: 16px;
    flex: none;
    margin-top: 1px;
  }
  .footnote .link {
    color: var(--primary-color);
  }
`;

const OTHER_DOMAIN_ICONS: Record<string, string> = {
  camera: mdiCctv,
  lock: mdiLock,
};

/** One row per type, like My backups. */
@customElement("ha-apple-home-shared-card")
export class HaAppleHomeSharedCard extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  @consume({
    context: formattersContext,
    subscribe: true,
    transform: (value) => value?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @property({ attribute: false }) public bridge!: HomeKitBridge;

  @property({ attribute: false }) public rules!: HomeKitRules;

  @property({ attribute: false }) public entities?: Record<
    string,
    HomeKitEntityInfo
  >;

  @property({ attribute: false }) public catalog?: HomeKitCatalog;

  /** With more than one bridge, the entities table shows all of them */
  @property({ type: Boolean, attribute: false }) public several = false;

  private _byDomain = memoizeOne(
    (
      entities: Record<string, HomeKitEntityInfo> | undefined,
      entryId: string
    ) => {
      const counts: Record<string, number> = {};
      let total = 0;
      Object.entries(entities ?? {}).forEach(([entityId, info]) => {
        // Bridges from before Apple Home can share it more than once
        if (info.kind === "bridge" && info.entry_ids.includes(entryId)) {
          total++;
          const domain = computeDomain(entityId);
          counts[domain] = (counts[domain] ?? 0) + 1;
        }
      });
      return { counts, total };
    }
  );

  // Counted for the whole home, so only the main bridge mentions them
  private _unsupported = memoizeOne(
    (
      catalog: HomeKitCatalog | undefined,
      rules: HomeKitRules,
      main: boolean
    ): string[] => {
      if (!main || !catalog) {
        return [];
      }
      const on = effectiveHomeKitDomains(rules, catalog);
      return catalog.domains
        .filter((domain) => on.includes(domain.id))
        .flatMap((domain) => domain.unsupported_entities);
    }
  );

  protected render() {
    const localize = this._i18n.localize;
    const { counts, total } = this._byDomain(
      this.entities,
      this.bridge.entry_id
    );
    const order = this.catalog?.domains.map((domain) => domain.id) ?? [];
    // Locks and cameras from before Apple Home, or shared as exceptions
    const rows = [
      ...order.filter((domain) => counts[domain]),
      ...Object.keys(counts)
        .filter((domain) => !order.includes(domain))
        .sort(),
    ];
    const unsupported = this._unsupported(
      this.catalog,
      this.rules,
      this.bridge.main
    );
    const devices = this.bridge.devices.length;
    return html`
      <ha-card>
        <div class="card-header">
          ${localize("ui.panel.config.apple_home.shared.title", {
            bridge: this.bridge.title,
          })}
        </div>
        ${
          rows.length || devices
            ? html`<div class="card-content list">
                <ha-list-nav>
                  ${rows.map(
                    (domain) => html`
                      <ha-list-item-button href=${this._domainLink(domain)}>
                        <ha-svg-icon
                          slot="start"
                          .path=${
                            DOMAIN_ICONS[domain] ??
                            OTHER_DOMAIN_ICONS[domain] ??
                            mdiShapeOutline
                          }
                        ></ha-svg-icon>
                        <div slot="headline">
                          ${
                            order.includes(domain)
                              ? localize(
                                  `ui.panel.config.apple_home.types.${domain}.count` as any,
                                  { count: counts[domain] }
                                )
                              : localize(
                                  "ui.panel.config.apple_home.shared.other_count",
                                  {
                                    name: domainToName(localize, domain),
                                    count: counts[domain],
                                  }
                                )
                          }
                        </div>
                        <ha-icon-next slot="end"></ha-icon-next>
                      </ha-list-item-button>
                    `
                  )}
                  ${
                    devices
                      ? html`<ha-list-item-button
                          href=${`${APPLE_HOME_PATH}/share/triggers?bridge=${this.bridge.entry_id}`}
                        >
                          <ha-svg-icon
                            slot="start"
                            .path=${mdiGestureTapButton}
                          ></ha-svg-icon>
                          <div slot="headline">
                            ${localize(
                              "ui.panel.config.apple_home.triggers.count",
                              { count: devices }
                            )}
                          </div>
                          <ha-icon-next slot="end"></ha-icon-next>
                        </ha-list-item-button>`
                      : nothing
                  }
                </ha-list-nav>
              </div>`
            : html`<div class="card-content">
                <p class="secondary">
                  ${localize("ui.panel.config.apple_home.shared.none")}
                </p>
              </div>`
        }
        ${
          unsupported.length
            ? html`<div class="card-content">
                <p class="footnote">
                  <ha-svg-icon .path=${mdiInformationOutline}></ha-svg-icon>
                  <span>
                    ${localize(
                      "ui.panel.config.apple_home.shared.unsupported",
                      {
                        count: unsupported.length,
                      }
                    )}
                    <button
                      class="link"
                      .entityIds=${unsupported}
                      @click=${this._showUnsupported}
                    >
                      ${localize(
                        "ui.panel.config.apple_home.shared.unsupported_show"
                      )}
                    </button>
                  </span>
                </p>
              </div>`
            : nothing
        }
        ${
          total
            ? html`<div class="card-actions">
                <ha-button appearance="filled" href=${APPLE_HOME_ENTITIES_PATH}>
                  ${
                    this.several
                      ? localize(
                          "ui.panel.config.apple_home.shared.show_all_bridges"
                        )
                      : localize("ui.panel.config.apple_home.shared.show_all", {
                          count: total,
                        })
                  }
                </ha-button>
              </div>`
            : nothing
        }
      </ha-card>
    `;
  }

  private _domainLink(domain: string) {
    return `/config/entities?${entitiesFilterQueryString({
      "ha-filter-voice-assistants": ["homekit"],
      "ha-filter-domains": [domain],
    })}`;
  }

  private _showUnsupported(ev) {
    const entityIds: string[] = ev.currentTarget.entityIds;
    showListItemsDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.apple_home.shared.unsupported_title"
      ),
      items: entityIds.map((entityId) => ({
        label: entityName(this._states, this._formatEntityName, entityId),
        description: entityId,
        iconPath: DOMAIN_ICONS[computeDomain(entityId)],
        action: () =>
          fireEvent(this, "hass-more-info", { entityId, view: "settings" }),
      })),
    });
  }

  static styles = [haStyle, appleHomePageStyles, footnoteStyles];
}

/**
 * Types, Where, Exceptions, Show as and Buttons and doorbells: the setting as
 * the headline and its value below, like the other settings rows.
 */
@customElement("ha-apple-home-share-card")
export class HaAppleHomeShareCard extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: (value) => value?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  @property({ attribute: false }) public rules!: HomeKitRules;

  @property({ attribute: false }) public bridgeId?: string;

  @property({ attribute: false }) public catalog?: HomeKitCatalog;

  @state()
  @consume({ context: labelsContext, subscribe: true })
  private _labels?: ContextType<typeof labelsContext>;

  @property({ attribute: false }) public entities?: Record<
    string,
    HomeKitEntityInfo
  >;

  /** Buttons and doorbells of the bridge these rules belong to */
  @property({ attribute: false }) public devices: string[] = [];

  private _showAsChanged = memoizeOne(showAsChangedIds);

  private _entityName = (entityId: string) =>
    entityName(this._states, this._formatEntityName, entityId);

  protected render() {
    const localize = this._i18n.localize;
    const query = this.bridgeId ? `?bridge=${this.bridgeId}` : "";
    const rows: [string, string, string, string][] = [
      [
        "types",
        mdiShapeOutline,
        describeTypes(localize, this.rules, this.catalog),
        localize("ui.panel.config.apple_home.share.types"),
      ],
      [
        "where",
        mdiHomeOutline,
        describeWhere(this._i18n, this._registries, this.rules, this._labels),
        localize("ui.panel.config.apple_home.share.where"),
      ],
      [
        "exceptions",
        mdiEyeOff,
        describeExceptions(this._i18n, this._entityName, this.rules),
        localize("ui.panel.config.apple_home.share.exceptions"),
      ],
      [
        "show-as",
        mdiSwapHorizontal,
        describeShowAs(
          this._i18n,
          this._entityName,
          this._showAsChanged(this.entities, this.bridgeId)
        ),
        localize("ui.panel.config.apple_home.share.show_as"),
      ],
      [
        "triggers",
        mdiGestureTapButton,
        this.devices.length
          ? localize("ui.panel.config.apple_home.triggers.count", {
              count: this.devices.length,
            })
          : localize("ui.panel.config.apple_home.share.exceptions_none"),
        localize("ui.panel.config.apple_home.triggers.title"),
      ],
    ];
    return html`
      <ha-card>
        <div class="card-header">
          ${localize("ui.panel.config.apple_home.share.title")}
        </div>
        <div class="card-content list">
          <ha-list-nav>
            ${rows.map(
              ([section, icon, description, label]) => html`
                <ha-list-item-button
                  href=${`${APPLE_HOME_PATH}/share/${section}${query}`}
                >
                  <ha-svg-icon slot="start" .path=${icon}></ha-svg-icon>
                  <div slot="headline">${label}</div>
                  <div slot="supporting-text">${description}</div>
                  <ha-icon-next slot="end"></ha-icon-next>
                </ha-list-item-button>
              `
            )}
          </ha-list-nav>
        </div>
      </ha-card>
    `;
  }

  static styles = [haStyle, appleHomePageStyles];
}

/**
 * Settings of a bridge or an accessory: Main bridge, Pairing, Name, Network
 * and Delete. The pairing code itself sits in the top card of the page.
 * An accessory puts its linked sensors in the default slot.
 */
@customElement("ha-apple-home-entry-settings")
export class HaAppleHomeEntrySettings extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property({ attribute: false }) public overview!: HomeKitOverview;

  @property({ attribute: false }) public entry!:
    HomeKitBridge | HomeKitAccessory;

  private get _bridge(): HomeKitBridge | undefined {
    return "entity_id" in this.entry ? undefined : this.entry;
  }

  protected render() {
    const localize = this._i18n.localize;
    const entry = this.entry;
    const bridge = this._bridge;
    const overview = this.overview;
    const manual = overview.management === "manual";
    const kind = bridge ? "bridge" : "accessory";
    return html`
      <ha-card>
        <div class="card-header">
          ${
            bridge && overview.bridges.length > 1
              ? localize("ui.panel.config.apple_home.settings.title_bridge", {
                  bridge: bridge.title,
                })
              : localize("ui.panel.config.apple_home.settings.title")
          }
        </div>
        <div class="card-content list">
          ${
            bridge && manual && overview.bridges.length > 1
              ? html`<ha-row-item wrap-supporting-text>
                  <span slot="headline"
                    >${localize("ui.panel.config.apple_home.settings.main")}</span
                  >
                  <span slot="supporting-text"
                    >${localize(
                      bridge.main
                        ? "ui.panel.config.apple_home.settings.main_is"
                        : "ui.panel.config.apple_home.settings.main_text"
                    )}</span
                  >
                  ${
                    bridge.main
                      ? nothing
                      : html`<ha-button
                          slot="end"
                          appearance="plain"
                          size="s"
                          @click=${this._makeMain}
                        >
                          ${localize(
                            "ui.panel.config.apple_home.settings.make_main"
                          )}
                        </ha-button>`
                  }
                </ha-row-item>`
              : nothing
          }
          ${
            // Until it is paired, the code at the top is all there is to do
            entry.paired
              ? html`<ha-row-item wrap-supporting-text>
                  <span slot="headline"
                    >${localize(
                      "ui.panel.config.apple_home.settings.pairing"
                    )}</span
                  >
                  <span slot="supporting-text"
                    >${localize(
                      "ui.panel.config.apple_home.settings.pairing_paired"
                    )}</span
                  >
                  <ha-button
                    slot="end"
                    appearance="plain"
                    size="s"
                    @click=${this._unpair}
                  >
                    ${localize("ui.panel.config.apple_home.settings.unpair")}
                  </ha-button>
                </ha-row-item>`
              : nothing
          }
          ${
            // Home Assistant names the bridges it manages; accessories go by
            // their entity
            bridge && manual
              ? html`<ha-row-item>
                  <span slot="headline"
                    >${localize("ui.panel.config.apple_home.settings.name")}</span
                  >
                  <span slot="supporting-text">${bridge.name}</span>
                  <ha-button
                    slot="end"
                    appearance="plain"
                    size="s"
                    @click=${this._rename}
                  >
                    ${localize("ui.panel.config.apple_home.settings.rename")}
                  </ha-button>
                </ha-row-item>`
              : nothing
          }
          <slot></slot>
          <ha-list-nav>
            <ha-list-item-button
              href=${`${APPLE_HOME_PATH}/network/${entry.entry_id}`}
            >
              <span slot="headline"
                >${localize("ui.panel.config.apple_home.settings.network")}</span
              >
              <span slot="supporting-text"
                >${localize(
                  "ui.panel.config.apple_home.settings.network_text",
                  {
                    port: entry.port,
                  }
                )}</span
              >
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-nav>
          ${
            // Home Assistant removes the bridges it manages
            !bridge || manual
              ? html`<ha-row-item wrap-supporting-text>
                  <span slot="headline"
                    >${localize(
                      `ui.panel.config.apple_home.settings.delete_${kind}`
                    )}</span
                  >
                  <span slot="supporting-text"
                    >${localize(
                      `ui.panel.config.apple_home.settings.delete_${kind}_text`
                    )}</span
                  >
                  <ha-button
                    slot="end"
                    appearance="plain"
                    variant="danger"
                    size="s"
                    @click=${this._delete}
                  >
                    ${localize(
                      `ui.panel.config.apple_home.settings.delete_${kind}`
                    )}
                  </ha-button>
                </ha-row-item>`
              : nothing
          }
        </div>
      </ha-card>
    `;
  }

  private async _makeMain() {
    const localize = this._i18n.localize;
    const bridge = this._bridge!;
    const confirmed = await showConfirmationDialog(this, {
      title: localize("ui.panel.config.apple_home.settings.make_main_title", {
        bridge: bridge.title,
      }),
      text: localize("ui.panel.config.apple_home.settings.make_main_text", {
        bridge: bridge.title,
      }),
      confirmText: localize("ui.panel.config.apple_home.settings.make_main"),
    });
    if (confirmed) {
      await runAppleHomeAction(this, this._i18n.localize, () =>
        updateHomeKitEntry(this._api, bridge.entry_id, { main: true })
      );
    }
  }

  private async _rename(_ev?: Event, defaultValue = this.entry.name) {
    const localize = this._i18n.localize;
    const entryId = this.entry.entry_id;
    const name = (
      await showPromptDialog(this, {
        title: localize("ui.panel.config.apple_home.settings.name"),
        inputLabel: localize("ui.panel.config.apple_home.settings.name"),
        defaultValue,
        confirmText: localize("ui.panel.config.apple_home.settings.rename"),
      })
    )?.trim();
    if (!name || name === this.entry.name) {
      return;
    }
    // As the Apple Home app needs it
    if (name.length < 3 || name.length > 25) {
      await showAlertDialog(this, {
        title: localize("ui.panel.config.apple_home.settings.name"),
        text: localize("ui.panel.config.apple_home.settings.name_length"),
      });
      await this._rename(undefined, name);
      return;
    }
    await runAppleHomeAction(this, this._i18n.localize, () =>
      updateHomeKitEntry(this._api, entryId, { name })
    );
  }

  private _unpair() {
    confirmUnpair(this, this._i18n.localize, this._api, this.entry.entry_id);
  }

  private _delete() {
    confirmDeleteEntry(
      this,
      this._i18n.localize,
      this._api,
      this.entry.entry_id,
      this._bridge ? "bridge" : "accessory"
    );
  }

  static styles = [haStyle, appleHomePageStyles];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-shared-card": HaAppleHomeSharedCard;
    "ha-apple-home-share-card": HaAppleHomeShareCard;
    "ha-apple-home-entry-settings": HaAppleHomeEntrySettings;
  }
}
