import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { mdiBridge, mdiHome, mdiPlus, mdiQrcode } from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { formatListWithAnds } from "../../../../common/string/format-list";
import { consume } from "../../../../common/decorators/consume";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { navigate } from "../../../../common/navigate";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-next";
import "../../../../components/ha-label";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-switch";
import "../../../../components/item/ha-list-item-base";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/item/ha-row-item";
import "../../../../components/list/ha-list-base";
import "../../../../components/list/ha-list-nav";
import "../../../../components/voice-assistant-brand-icon";
import "./ha-apple-home-pairing";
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
  HomeKitPreview,
  HomeKitSuggestion,
} from "../../../../data/homekit";
import {
  createHomeKitAccessory,
  fetchHomeKitEntities,
  isHomeKitPreviewOutdated,
  previewHomeKitManagement,
  setHomeKitEnabled,
  setHomeKitManagement,
} from "../../../../data/homekit";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import "../../../../layouts/hass-loading-screen";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../types";
import {
  accessoryIcon,
  accessoryName,
  APPLE_HOME_PATH,
  describeBridge,
  entityName,
  pairingStatus,
  runAppleHomeAction,
} from "./apple-home-helpers";
import {
  showAppleHomeAddBridgeDialog,
  showAppleHomeOnboardingDialog,
} from "./dialogs/show-dialog-apple-home-onboarding";
import "./ha-apple-home-cards";
import { appleHomePageStyles } from "./apple-home-styles";

@customElement("ha-apple-home-overview")
class HaAppleHomeOverview extends LitElement {
  @property({ attribute: false }) public overview?: HomeKitOverview;

  @property({ type: Boolean }) public narrow = false;

  /** Set up, but every entry is disabled, so Apple Home is not loaded */
  @property({ type: Boolean, attribute: false }) public notLoaded = false;

  // Suggestions being added, which waits for the accessory to start
  @state() private _adding = new Set<string>();

  @state()
  @consume({ context: labelsContext, subscribe: true })
  private _labels?: ContextType<typeof labelsContext>;

  @property({ attribute: false }) public entities?: Record<
    string,
    HomeKitEntityInfo
  >;

  @property({ attribute: false }) public catalog?: HomeKitCatalog;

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

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _entityName = (entityId: string) =>
    entityName(this._states, this._formatEntityName, entityId);

  protected render(): TemplateResult {
    const localize = this._i18n.localize;
    if (!this.overview) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }
    const overview = this.overview;
    const managedByHa = overview.management === "auto";
    return html`
      <hass-subpage
        back-path="/config/smart-home-platforms"
        .header=${localize("ui.panel.config.apple_home.title")}
        .narrow=${this.narrow}
      >
        <div class="content">
          ${
            this.notLoaded
              ? this._renderNotLoaded()
              : !overview.bridges.length && !overview.accessories.length
                ? this._renderNotSetUp()
                : !overview.enabled
                  ? // Switched off, there is nothing to pair or share
                    this._renderStatus(overview)
                  : !overview.bridges.length
                    ? // Accessories paired on their own, from before Apple Home
                      html`${this._renderStatus(overview)}
                      ${this._renderAddFirstBridge()}
                      ${this._renderAccessories(overview)}`
                    : html`${this._renderStatus(overview)}
                      ${this._renderBridges(overview)}
                      ${this._renderAccessories(overview)}
                      ${
                        // While Home Assistant manages the bridges, everything about
                        // them lives here; once the user does, on each bridge page
                        managedByHa
                          ? html`${overview.bridges.map(
                              (bridge) => html`
                                <ha-apple-home-shared-card
                                  .bridge=${bridge}
                                  .rules=${overview.rules}
                                  .entities=${this.entities}
                                  .catalog=${this.catalog}
                                  .several=${this.overview!.bridges.length > 1}
                                ></ha-apple-home-shared-card>
                              `
                            )}
                            ${this._renderShare(overview)}
                            ${overview.bridges.map(
                              (bridge) => html`
                                <ha-apple-home-entry-settings
                                  .overview=${overview}
                                  .entry=${bridge}
                                ></ha-apple-home-entry-settings>
                              `
                            )}`
                          : nothing
                      }`
          }
        </div>
      </hass-subpage>
    `;
  }

  private _renderNotSetUp() {
    const localize = this._i18n.localize;
    return html`
      <ha-card>
        <div class="status">
          <voice-assistant-brand-icon
            class="logo"
            .voiceAssistantId=${"homekit"}
          ></voice-assistant-brand-icon>
          <div class="grow">
            <h2>${localize("ui.panel.config.apple_home.title")}</h2>
            <p class="secondary">
              ${localize("ui.panel.config.apple_home.not_set_up")}
            </p>
          </div>
        </div>
        <div class="card-content">
          <p>${localize("ui.panel.config.apple_home.intro")}</p>
        </div>
        <div class="card-actions">
          <ha-button @click=${this._setUp}>
            ${localize("ui.panel.config.apple_home.set_up")}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _renderNotLoaded() {
    const localize = this._i18n.localize;
    return html`
      <ha-card>
        <div class="status">
          <voice-assistant-brand-icon
            class="logo"
            .voiceAssistantId=${"homekit"}
          ></voice-assistant-brand-icon>
          <div class="grow">
            <h2>${localize("ui.panel.config.apple_home.title")}</h2>
          </div>
        </div>
        <div class="card-content">
          <p>${localize("ui.panel.config.apple_home.not_loaded")}</p>
        </div>
        <div class="card-actions">
          <ha-button href="/config/integrations/integration/homekit">
            ${localize("ui.panel.config.apple_home.open_integration")}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _renderAddFirstBridge() {
    const localize = this._i18n.localize;
    return html`
      <ha-card .header=${localize("ui.panel.config.apple_home.bridges.title")}>
        <div class="card-content">
          <p>
            ${localize("ui.panel.config.apple_home.bridges.description_none")}
          </p>
        </div>
        <div class="card-actions">
          <ha-button @click=${this._setUp}>
            ${localize("ui.panel.config.apple_home.bridges.add")}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _renderStatus(overview: HomeKitOverview) {
    const localize = this._i18n.localize;
    return html`
      <ha-card>
        <div class="status">
          <voice-assistant-brand-icon
            class="logo"
            .voiceAssistantId=${"homekit"}
          ></voice-assistant-brand-icon>
          <div class="grow">
            <h2>${localize("ui.panel.config.apple_home.title")}</h2>
            ${
              overview.enabled
                ? html`<p class="secondary">
                    <span class="dot on"></span>
                    ${localize("ui.panel.config.apple_home.status", {
                      bridges: overview.bridges.length,
                      accessories: overview.accessories.length,
                    })}
                  </p>`
                : html`<p class="secondary">
                    <span class="dot off"></span>
                    ${localize("ui.panel.config.apple_home.disabled")}
                  </p>`
            }
          </div>
          <ha-switch
            .checked=${overview.enabled}
            .accessibleLabel=${localize("ui.panel.config.apple_home.title")}
            @change=${this._toggleEnabled}
          ></ha-switch>
        </div>
        ${
          overview.enabled && overview.management === "auto"
            ? overview.bridges
                .filter((bridge) => !bridge.paired && bridge.setup_code)
                .map(
                  (bridge) => html`
                    <div class="pairing">
                      ${
                        overview.bridges.length > 1
                          ? html`<h4 class="pair-title">
                              ${localize(
                                "ui.panel.config.apple_home.pairing.pair_bridge",
                                { bridge: bridge.title }
                              )}
                            </h4>`
                          : nothing
                      }
                      <ha-apple-home-pairing
                        .entry=${bridge}
                      ></ha-apple-home-pairing>
                    </div>
                  `
                )
            : nothing
        }
        ${
          overview.enabled && overview.waiting.length
            ? html`<ha-alert alert-type="info">
                ${localize("ui.panel.config.apple_home.waiting", {
                  count: overview.waiting.length,
                })}
              </ha-alert>`
            : nothing
        }
      </ha-card>
    `;
  }

  private _renderBridges(overview: HomeKitOverview) {
    const localize = this._i18n.localize;
    const manual = overview.management === "manual";
    return html`
      <ha-card>
        <div class="card-header">
          ${localize("ui.panel.config.apple_home.bridges.title")}
          <p>
            ${localize(
              manual
                ? "ui.panel.config.apple_home.bridges.description_manual"
                : "ui.panel.config.apple_home.bridges.description_auto"
            )}
          </p>
        </div>
        <div class="card-content list">
          ${
            manual
              ? html`<ha-list-nav>
                  ${overview.bridges.map((bridge) =>
                    this._renderBridgeRow(overview, bridge)
                  )}
                </ha-list-nav>`
              : overview.bridges.map((bridge) =>
                  this._renderBridgeRow(overview, bridge)
                )
          }
        </div>
        <div class="card-actions split">
          <ha-button appearance="plain" @click=${this._addBridge}>
            <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
            ${localize("ui.panel.config.apple_home.bridges.add")}
          </ha-button>
          ${
            manual
              ? html`<ha-button appearance="plain" @click=${this._letHaManage}>
                  ${localize("ui.panel.config.apple_home.bridges.let_ha_manage")}
                </ha-button>`
              : nothing
          }
        </div>
      </ha-card>
    `;
  }

  private _renderBridgeRow(overview: HomeKitOverview, bridge: HomeKitBridge) {
    const localize = this._i18n.localize;
    const summary = describeBridge(
      this._i18n,
      this._entityName,
      this._registries,
      overview,
      bridge,
      this.catalog,
      this._labels
    );
    const status = pairingStatus(localize, bridge, true);
    // Only bridges the user manages have a main one to point out
    const showMain = bridge.main && overview.management === "manual";
    const content = html`
      <div slot="start" class="bridge-icon">
        <ha-svg-icon .path=${bridge.main ? mdiHome : mdiBridge}></ha-svg-icon>
      </div>
      <div slot="headline">
        ${bridge.title}
        ${
          showMain
            ? html`<ha-label dense .color=${"primary"}
                >${localize("ui.panel.config.apple_home.bridges.main")}</ha-label
              >`
            : nothing
        }
      </div>
      <div slot="supporting-text">
        <span class="dot ${bridge.paired ? "on" : "off"}"></span>
        ${summary ? `${status} · ${summary}` : status}
      </div>
      <span slot="end" class="fill">
        ${localize("ui.panel.config.apple_home.bridges.fill", {
          count: bridge.entity_count,
          capacity: bridge.capacity,
        })}
      </span>
    `;
    if (overview.management === "auto") {
      return html`<ha-row-item>${content}</ha-row-item>`;
    }
    return html`
      <ha-list-item-button
        href=${`${APPLE_HOME_PATH}/bridge/${bridge.entry_id}`}
      >
        ${content}
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
    `;
  }

  // Only when Home Assistant manages the bridges, so the rules are Apple Home's
  private _renderShare(overview: HomeKitOverview) {
    const main = overview.bridges.find((b) => b.main);
    return html`
      <ha-apple-home-share-card
        .rules=${overview.rules}
        .devices=${main?.devices ?? []}
        .catalog=${this.catalog}
        .entities=${this.entities}
      ></ha-apple-home-share-card>
    `;
  }

  private _renderAccessories(overview: HomeKitOverview) {
    const localize = this._i18n.localize;
    return html`
      <ha-card>
        <div class="card-header">
          ${localize("ui.panel.config.apple_home.accessories.title")}
          <p>
            ${localize("ui.panel.config.apple_home.accessories.description")}
          </p>
        </div>
        ${
          overview.accessories.length
            ? html`<div class="card-content list">
                <ha-list-nav>
                  ${overview.accessories.map((accessory) =>
                    this._renderAccessoryRow(accessory)
                  )}
                </ha-list-nav>
              </div>`
            : nothing
        }
        ${
          overview.suggestions.length
            ? html`
                <h4 class="subsection">
                  ${localize("ui.panel.config.apple_home.accessories.suggested")}
                </h4>
                <div class="card-content list">
                  <ha-list-base>
                    ${overview.suggestions.map((suggestion) =>
                      this._renderSuggestion(suggestion)
                    )}
                  </ha-list-base>
                </div>
              `
            : nothing
        }
        ${
          !overview.accessories.length && !overview.suggestions.length
            ? html`<div class="card-content">
                <p class="secondary">
                  ${localize("ui.panel.config.apple_home.accessories.empty")}
                </p>
              </div>`
            : nothing
        }
      </ha-card>
    `;
  }

  private _renderAccessoryRow(accessory: HomeKitAccessory) {
    const localize = this._i18n.localize;
    return html`
      <ha-list-item-button
        href=${`${APPLE_HOME_PATH}/accessory/${accessory.entry_id}`}
      >
        <ha-svg-icon
          slot="start"
          .path=${accessoryIcon(accessory.entity_id)}
        ></ha-svg-icon>
        <div slot="headline">${accessoryName(this._entityName, accessory)}</div>
        <div slot="supporting-text">
          <span class="dot ${accessory.paired ? "on" : "off"}"></span>
          ${pairingStatus(localize, accessory)}
        </div>
        ${
          // On a phone the name needs the room, the code is on its page
          !accessory.paired && accessory.setup_code && !this.narrow
            ? html`<span slot="end" class="code">
                <ha-svg-icon .path=${mdiQrcode}></ha-svg-icon>
                ${accessory.setup_code}
              </span>`
            : nothing
        }
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
    `;
  }

  private _renderSuggestion(suggestion: HomeKitSuggestion) {
    const localize = this._i18n.localize;
    const domain = computeDomain(suggestion.entity_id);
    const kind =
      domain === "camera" || domain === "lock" || domain === "remote"
        ? domain
        : "tv";
    const why =
      suggestion.reason === "on_bridge"
        ? localize(
            `ui.panel.config.apple_home.accessories.why_on_bridge_${kind}`
          )
        : localize(`ui.panel.config.apple_home.accessories.why_${kind}`);
    return html`
      <ha-list-item-base wrap-supporting-text>
        <ha-svg-icon
          slot="start"
          .path=${accessoryIcon(suggestion.entity_id)}
        ></ha-svg-icon>
        <span slot="headline">${this._entityName(suggestion.entity_id)}</span>
        <span slot="supporting-text">${why}</span>
        <ha-button
          slot="end"
          appearance="plain"
          .entityId=${suggestion.entity_id}
          .reason=${suggestion.reason}
          .disabled=${this._adding.has(suggestion.entity_id)}
          @click=${this._addAccessory}
        >
          ${localize("ui.panel.config.apple_home.accessories.add")}
        </ha-button>
      </ha-list-item-base>
    `;
  }

  private _setUp() {
    showAppleHomeOnboardingDialog(this, {});
  }

  private async _toggleEnabled(ev) {
    const target = ev.target;
    const enabled: boolean = target.checked;
    if (
      !(await runAppleHomeAction(this, this._i18n.localize, () =>
        setHomeKitEnabled(this._api, enabled)
      ))
    ) {
      target.checked = !enabled;
    }
  }

  private async _addBridge() {
    const localize = this._i18n.localize;
    if (this.overview?.management === "auto") {
      const confirmed = await showConfirmationDialog(this, {
        title: localize("ui.panel.config.apple_home.bridges.manage_title"),
        text: localize("ui.panel.config.apple_home.bridges.manage_text"),
        confirmText: localize(
          "ui.panel.config.apple_home.bridges.manage_confirm"
        ),
      });
      if (!confirmed) {
        return;
      }
    }
    showAppleHomeAddBridgeDialog(this, {
      created: (entryId) => navigate(`${APPLE_HOME_PATH}/bridge/${entryId}`),
    });
  }

  private async _letHaManage() {
    const localize = this._i18n.localize;
    let preview: HomeKitPreview | undefined;
    if (
      !(await runAppleHomeAction(this, this._i18n.localize, async () => {
        preview = await previewHomeKitManagement(this._api, "auto");
      })) ||
      !preview
    ) {
      return;
    }
    const bridgeTitle = (entryId: string) =>
      this.overview?.bridges.find((b) => b.entry_id === entryId)?.title ??
      entryId;
    const changes = [
      preview.exceptions.length
        ? localize(
            "ui.panel.config.apple_home.bridges.let_ha_manage_exceptions",
            { count: preview.exceptions.length }
          )
        : "",
      preview.added.length
        ? localize("ui.panel.config.apple_home.bridges.let_ha_manage_added", {
            count: preview.added.length,
          })
        : "",
      preview.moved.length
        ? localize("ui.panel.config.apple_home.bridges.let_ha_manage_moved", {
            count: preview.moved.length,
          })
        : "",
      preview.moved_devices.length
        ? localize("ui.panel.config.apple_home.bridges.let_ha_manage_devices", {
            count: preview.moved_devices.length,
          })
        : "",
      preview.removed_duplicates.length
        ? localize(
            "ui.panel.config.apple_home.bridges.let_ha_manage_duplicates",
            { count: preview.removed_duplicates.length }
          )
        : "",
      preview.removed_bridges.length
        ? localize("ui.panel.config.apple_home.bridges.let_ha_manage_removed", {
            count: preview.removed_bridges.length,
            bridges: formatListWithAnds(
              this._i18n.locale,
              preview.removed_bridges.map(bridgeTitle)
            ),
          })
        : "",
    ].filter(Boolean);
    const confirmed = await showConfirmationDialog(this, {
      title: localize("ui.panel.config.apple_home.bridges.let_ha_manage_title"),
      text: changes.length
        ? `${localize("ui.panel.config.apple_home.bridges.let_ha_manage_text")} ${changes.join(" ")}`
        : localize("ui.panel.config.apple_home.bridges.let_ha_manage_nothing"),
      confirmText: localize("ui.panel.config.apple_home.bridges.switch"),
    });
    if (!confirmed) {
      return;
    }
    const token = preview.token;
    let outdated = false;
    await runAppleHomeAction(this, this._i18n.localize, async () => {
      try {
        await setHomeKitManagement(this._api, "auto", token);
      } catch (err: unknown) {
        if (!isHomeKitPreviewOutdated(err)) {
          throw err;
        }
        outdated = true;
      }
    });
    // Something changed since the preview, so ask again with the new one
    if (outdated) {
      await this._letHaManage();
    }
  }

  private async _addAccessory(ev) {
    const entityId: string = ev.target.entityId;
    if (
      ev.target.reason === "on_bridge" &&
      !(await this._confirmLeavingPairedBridge(entityId))
    ) {
      return;
    }
    // Waits for the accessory to start, which can take a while
    this._adding = new Set([...this._adding, entityId]);
    let entryId: string | undefined;
    try {
      await runAppleHomeAction(this, this._i18n.localize, async () => {
        entryId =
          (await createHomeKitAccessory(this._api, entityId)).entry_id ??
          undefined;
      });
    } finally {
      this._adding = new Set(
        [...this._adding].filter((adding) => adding !== entityId)
      );
    }
    if (entryId) {
      navigate(`${APPLE_HOME_PATH}/accessory/${entryId}`);
    }
  }

  private async _confirmLeavingPairedBridge(entityId: string) {
    let info: HomeKitEntityInfo | undefined;
    if (
      !(await runAppleHomeAction(this, this._i18n.localize, async () => {
        info = (await fetchHomeKitEntities(this._api, [entityId]))[entityId];
      }))
    ) {
      return false;
    }
    // On a bridge the Apple Home app does not know yet, nothing is lost
    const paired = (this.overview?.bridges ?? []).filter(
      (bridge) => bridge.paired && info?.entry_ids.includes(bridge.entry_id)
    );
    if (!paired.length) {
      return true;
    }
    const localize = this._i18n.localize;
    return showConfirmationDialog(this, {
      title: localize(
        "ui.panel.config.apple_home.accessories.leave_bridge_title",
        {
          name: this._entityName(entityId),
        }
      ),
      text: localize(
        "ui.panel.config.apple_home.accessories.leave_bridge_text",
        {
          bridges: formatListWithAnds(
            this._i18n.locale,
            paired.map((bridge) => bridge.title)
          ),
        }
      ),
      confirmText: localize(
        "ui.panel.config.apple_home.accessories.leave_bridge_confirm"
      ),
      destructive: true,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      appleHomePageStyles,
      css`
        .logo {
          zoom: 1.6;
        }
        /* Centered on the title line */
        .status ha-switch {
          margin-top: var(--ha-space-1);
        }
        .bridge-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: var(--ha-space-10);
          height: var(--ha-space-10);
          border-radius: var(--ha-border-radius-circle);
          background-color: rgba(var(--rgb-primary-color), 0.12);
          color: var(--primary-color);
        }
        .bridge-icon ha-svg-icon {
          --mdc-icon-size: 24px;
        }
        ha-label {
          margin-inline-start: var(--ha-space-2);
        }
        .pair-title {
          margin: 0 0 var(--ha-space-2);
          font-weight: var(--ha-font-weight-medium);
        }
        .fill,
        .code {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
          white-space: nowrap;
        }
        .code {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          font-family: var(--ha-font-family-code);
        }
        ha-list-item-button::part(start),
        ha-list-item-base::part(start),
        ha-row-item ha-svg-icon[slot="start"] {
          color: var(--primary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-overview": HaAppleHomeOverview;
  }
}
