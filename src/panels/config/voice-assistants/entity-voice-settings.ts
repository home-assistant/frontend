import { mdiAlertCircle } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import type { HassConfig } from "home-assistant-js-websocket";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { computeDomain } from "../../../common/entity/compute_domain";
import { formatListWithAnds } from "../../../common/string/format-list";
import { fireEvent } from "../../../common/dom/fire_event";
import {
  computeEntityEntryNameParts,
  DEFAULT_ENTITY_NAME,
} from "../../../common/entity/compute_entity_name_display";
import type {
  EntityDomainFilter,
  EntityDomainFilterFunc,
} from "../../../common/entity/entity_domain_filter";
import {
  generateEntityDomainFilter,
  isEmptyEntityDomainFilter,
} from "../../../common/entity/entity_domain_filter";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-alert";
import "../../../components/ha-aliases-editor";
import "../../../components/ha-checkbox";
import "../../../components/ha-switch";
import "../../../components/item/ha-list-item-switch";
import "../../../components/item/ha-row-item";
import "../../../components/voice-assistant-brand-icon";
import { fetchCloudAlexaEntity } from "../../../data/alexa";
import type { CloudStatus, CloudStatusLoggedIn } from "../../../data/cloud";
import {
  fetchCloudStatus,
  updateCloudGoogleEntityConfig,
} from "../../../data/cloud";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import {
  apiContext,
  configContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../data/context";
import type { ExtEntityRegistryEntry } from "../../../data/entity/entity_registry";
import {
  getExtendedEntityRegistryEntry,
  updateEntityRegistryEntry,
} from "../../../data/entity/entity_registry";
import type { ExposeEntitySettings } from "../../../data/expose";
import {
  exposeEntities,
  sharingPlatforms,
  voiceAssistants,
} from "../../../data/expose";
import type { GoogleEntity } from "../../../data/google_assistant";
import { fetchCloudGoogleEntity } from "../../../data/google_assistant";
import type { HomeKitEntityInfo, HomeKitOverview } from "../../../data/homekit";
import {
  fetchHomeKitEntities,
  shareHomeKitEntity,
  subscribeHomeKit,
} from "../../../data/homekit";
import { showConfirmationDialog } from "../../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import type { EntityRegistrySettings } from "../entities/entity-registry-settings";
import { appleHomeErrorMessage } from "../smart-home-platforms/apple-home/apple-home-helpers";

const appleHomeStatus = (
  entityId: string,
  info: HomeKitEntityInfo | null,
  overview: HomeKitOverview | undefined
) => {
  if (info === null) {
    return "not_shared";
  }
  // A switch, fan or valve kept as its own type is not shown differently
  if (
    info.kind === "bridge" &&
    info.show_as &&
    info.show_as !== computeDomain(entityId)
  ) {
    return "bridge_show_as";
  }
  if (info.kind === "accessory") {
    return overview?.accessories.some(
      (accessory) => accessory.entry_id === info.entry_id && accessory.paired
    )
      ? "accessory_paired"
      : "accessory";
  }
  return info.kind;
};

@customElement("entity-voice-settings")
export class EntityVoiceSettings extends LitElement {
  @property({ attribute: false }) public entityId!: string;

  @property({ attribute: false }) public exposed!: ExposeEntitySettings;

  @property({ attribute: false }) public entry?: ExtEntityRegistryEntry;

  @state() private _cloudStatus?: CloudStatus;

  @state() private _aliases?: (string | null)[];

  @state() private _googleEntity?: GoogleEntity;

  @state() private _unsupported: Partial<
    Record<"cloud.google_assistant" | "cloud.alexa" | "conversation", boolean>
  > = {};

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _config!: HassConfig;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => Boolean(value?.user?.is_admin),
  })
  private _isAdmin = false;

  @consume({ context: statesContext, subscribe: true })
  private _states!: HomeAssistant["states"];

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  /** `null` when Apple Home does not share the entity */
  @state() private _homekit?: HomeKitEntityInfo | null;

  @state() private _homekitError?: string;

  // For what is paired, which turning sharing off removes
  @state() private _homekitOverview?: HomeKitOverview;

  // Apple Home's commands are for admins only
  private get _appleHomeAvailable(): boolean {
    return (
      this._isAdmin &&
      this._config !== undefined &&
      isComponentLoaded(this._config, "homekit")
    );
  }

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      enabled: () => this._appleHomeAvailable,
      subscribe: (connection) => {
        // Names of what an entity is shown as
        this._i18n.loadBackendTranslation("selector", "homekit");
        return subscribeHomeKit(connection, (data) => {
          this._homekitOverview = data.overview;
        });
      },
    });
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    if (
      changedProps.has("entityId") &&
      this.entityId &&
      this._appleHomeAvailable
    ) {
      this._fetchHomeKit();
    }
    if (!isComponentLoaded(this._config, "cloud")) {
      return;
    }
    if (changedProps.has("entityId") && this.entityId) {
      this._fetchEntities();
    }
    if (!this.hasUpdated) {
      fetchCloudStatus(this._api.callWS).then((status) => {
        this._cloudStatus = status;
      });
    }
  }

  private async _fetchHomeKit() {
    const entityId = this.entityId;
    this._homekit = undefined;
    this._homekitError = undefined;
    let entities: Record<string, HomeKitEntityInfo>;
    try {
      entities = await fetchHomeKitEntities(this._api, [entityId]);
    } catch (err: any) {
      if (this.entityId === entityId) {
        this._homekitError = appleHomeErrorMessage(this._localize, err);
      }
      return;
    }
    // The dialog may show another entity by now
    if (this.entityId === entityId) {
      this._homekit = entities[entityId] ?? null;
    }
  }

  private async _fetchEntities() {
    try {
      const googleEntity = await fetchCloudGoogleEntity(
        this._api.callWS,
        this.entityId
      );
      this._googleEntity = googleEntity;
      this.requestUpdate("_googleEntity");
    } catch (err: any) {
      if (err.code === "not_supported") {
        this._unsupported["cloud.google_assistant"] = true;
        this.requestUpdate("_unsupported");
      }
    }

    try {
      await fetchCloudAlexaEntity(this._api.callWS, this.entityId);
    } catch (err: any) {
      if (err.code === "not_supported") {
        this._unsupported["cloud.alexa"] = true;
        this.requestUpdate("_unsupported");
      }
    }
  }

  private _getEntityFilterFuncs = memoizeOne(
    (googleFilter: EntityDomainFilter, alexaFilter: EntityDomainFilter) => ({
      google: generateEntityDomainFilter(
        googleFilter.include_domains,
        googleFilter.include_entities,
        googleFilter.exclude_domains,
        googleFilter.exclude_entities
      ),
      alexa: generateEntityDomainFilter(
        alexaFilter.include_domains,
        alexaFilter.include_entities,
        alexaFilter.exclude_domains,
        alexaFilter.exclude_entities
      ),
    })
  );

  protected render() {
    const googleEnabled =
      this._cloudStatus?.logged_in === true &&
      this._cloudStatus.prefs.google_enabled === true;

    const alexaEnabled =
      this._cloudStatus?.logged_in === true &&
      this._cloudStatus.prefs.alexa_enabled === true;

    const showAssistants = Object.keys(voiceAssistants);
    const uiAssistants = [...showAssistants];

    const alexaManual =
      alexaEnabled &&
      !isEmptyEntityDomainFilter(
        (this._cloudStatus as CloudStatusLoggedIn).alexa_entities
      );
    const googleManual =
      googleEnabled &&
      !isEmptyEntityDomainFilter(
        (this._cloudStatus as CloudStatusLoggedIn).google_entities
      );

    if (!googleEnabled) {
      showAssistants.splice(
        showAssistants.indexOf("cloud.google_assistant"),
        1
      );
      uiAssistants.splice(showAssistants.indexOf("cloud.google_assistant"), 1);
    } else if (googleManual) {
      uiAssistants.splice(uiAssistants.indexOf("cloud.google_assistant"), 1);
    }

    if (!alexaEnabled) {
      showAssistants.splice(showAssistants.indexOf("cloud.alexa"), 1);
      uiAssistants.splice(uiAssistants.indexOf("cloud.alexa"), 1);
    } else if (alexaManual) {
      uiAssistants.splice(uiAssistants.indexOf("cloud.alexa"), 1);
    }

    const uiExposed = uiAssistants.some((key) => this.exposed[key]);

    let manFilterFuncs:
      | {
          google: EntityDomainFilterFunc;
          alexa: EntityDomainFilterFunc;
        }
      | undefined;

    if (alexaManual || googleManual) {
      manFilterFuncs = this._getEntityFilterFuncs(
        (this._cloudStatus as CloudStatusLoggedIn).google_entities,
        (this._cloudStatus as CloudStatusLoggedIn).alexa_entities
      );
    }

    const manExposedAlexa = alexaManual && manFilterFuncs!.alexa(this.entityId);
    const manExposedGoogle =
      googleManual && manFilterFuncs!.google(this.entityId);

    const anyExposed = uiExposed || manExposedAlexa || manExposedGoogle;

    const exposedToAlexa =
      showAssistants.includes("cloud.alexa") &&
      (alexaManual ? manExposedAlexa : this.exposed["cloud.alexa"]);
    const exposedToGoogle =
      showAssistants.includes("cloud.google_assistant") &&
      (googleManual
        ? manExposedGoogle
        : this.exposed["cloud.google_assistant"]);
    const exposedToAssist = this.exposed.conversation;

    return html`
      <ha-row-item wrap-headline>
        <h3 slot="headline">
          ${this._localize("ui.dialogs.voice-settings.expose_header")}
        </h3>
        <ha-switch
          slot="end"
          .accessibleLabel=${this._localize(
            "ui.dialogs.voice-settings.expose_header"
          )}
          @change=${this._toggleAll}
          .assistants=${uiAssistants}
          .checked=${anyExposed}
        ></ha-switch>
      </ha-row-item>
      ${
        anyExposed
          ? showAssistants.map((key) => {
              const supported = !this._unsupported[key];

              const exposed =
                alexaManual && key === "cloud.alexa"
                  ? manExposedAlexa
                  : googleManual && key === "cloud.google_assistant"
                    ? manExposedGoogle
                    : this.exposed[key];

              const manualConfig =
                (alexaManual && key === "cloud.alexa") ||
                (googleManual && key === "cloud.google_assistant");

              const support2fa =
                key === "cloud.google_assistant" &&
                !googleManual &&
                supported &&
                this._googleEntity?.might_2fa;

              return html`
                <ha-row-item wrap-headline wrap-supporting-text>
                  <voice-assistant-brand-icon
                    slot="start"
                    .voiceAssistantId=${key}
                  >
                  </voice-assistant-brand-icon>
                  <span slot="headline">${voiceAssistants[key].name}</span>
                  ${
                    !supported
                      ? html`<div slot="supporting-text" class="unsupported">
                          <ha-svg-icon .path=${mdiAlertCircle}></ha-svg-icon>
                          ${this._localize(
                            "ui.dialogs.voice-settings.unsupported"
                          )}
                        </div>`
                      : nothing
                  }
                  ${
                    manualConfig
                      ? html`
                          <div slot="supporting-text">
                            ${this._localize(
                              "ui.dialogs.voice-settings.manual_config"
                            )}
                          </div>
                        `
                      : nothing
                  }
                  ${
                    support2fa
                      ? html`
                          <ha-checkbox
                            slot="supporting-text"
                            .checked=${!this._googleEntity!.disable_2fa}
                            @change=${this._2faChanged}
                          >
                            ${this._localize(
                              "ui.dialogs.voice-settings.ask_pin"
                            )}
                          </ha-checkbox>
                        `
                      : nothing
                  }
                  <ha-switch
                    slot="end"
                    .accessibleLabel=${voiceAssistants[key].name}
                    .assistant=${key}
                    @change=${this._toggleAssistant}
                    .disabled=${manualConfig || (!exposed && !supported)}
                    .checked=${exposed}
                  ></ha-switch>
                </ha-row-item>
              `;
            })
          : nothing
      }
      ${this._renderAppleHome()}

      <h3 class="header">
        ${this._localize("ui.dialogs.voice-settings.aliases_header")}
      </h3>

      <p class="description">
        ${[
          this._localize("ui.dialogs.voice-settings.aliases_description"),
          exposedToAlexa &&
            this._localize(
              "ui.dialogs.voice-settings.aliases_description_alexa"
            ),
          exposedToGoogle &&
            this._localize(
              "ui.dialogs.voice-settings.aliases_description_google"
            ),
          exposedToAssist &&
            (exposedToAlexa || exposedToGoogle) &&
            this._localize(
              "ui.dialogs.voice-settings.aliases_description_assist"
            ),
          this._homekit &&
            this._localize(
              "ui.dialogs.voice-settings.aliases_description_apple_home"
            ),
        ]
          .filter(Boolean)
          .join(" ")}
      </p>

      ${
        !this.entry
          ? html`<ha-alert alert-type="warning">
              ${this._localize(
                "ui.dialogs.voice-settings.aliases_no_unique_id",
                {
                  faq_link: html`<a
                    href=${documentationUrlForVersion(
                      this._config.version,
                      "/faq/unique_id"
                    )}
                    target="_blank"
                    rel="noreferrer"
                    >${this._localize("ui.dialogs.entity_registry.faq")}</a
                  >`,
                }
              )}
            </ha-alert>`
          : html`
              <ha-list-item-switch
                wrap-headline
                wrap-supporting-text
                .checked=${(this._aliases ?? this.entry.aliases).includes(null)}
                @change=${this._toggleEntityNameAlias}
              >
                <span slot="headline">${this._computedName(this.entry)}</span>
                <span slot="supporting-text">
                  ${this._localize(
                    "ui.dialogs.voice-settings.entity_name_alias_description"
                  )}
                </span>
              </ha-list-item-switch>
              <ha-aliases-editor
                .aliases=${(this._aliases ?? this.entry.aliases).filter(
                  (a): a is string => a !== null
                )}
                sortable
                @value-changed=${this._aliasesChanged}
              ></ha-aliases-editor>
            `
      }
    `;
  }

  private _renderAppleHome() {
    if (this._homekit === undefined) {
      return this._homekitError
        ? html`<ha-alert alert-type="error">${this._homekitError}</ha-alert>`
        : nothing;
    }
    const info = this._homekit;
    const shared = info !== null;
    const link =
      shared && info.entry_id
        ? `/config/apple-home/${info.kind === "accessory" ? "accessory" : "bridge"}/${info.entry_id}`
        : "/config/apple-home";
    return html`
      <ha-row-item wrap-headline wrap-supporting-text>
        <voice-assistant-brand-icon slot="start" .voiceAssistantId=${"homekit"}>
        </voice-assistant-brand-icon>
        <span slot="headline">${sharingPlatforms.homekit.name}</span>
        <a slot="supporting-text" href=${link}>
          ${this._localize(
            `ui.dialogs.voice-settings.apple_home.${appleHomeStatus(
              this.entityId,
              info,
              this._homekitOverview
            )}`,
            {
              bridge:
                this._homekitOverview?.bridges.find(
                  (bridge) => bridge.entry_id === info?.entry_id
                )?.title ?? "",
              type: info?.show_as
                ? this._localize(
                    `component.homekit.selector.type.options.${info.show_as}` as any
                  ) || info.show_as
                : "",
            }
          )}
        </a>
        <ha-switch
          slot="end"
          .accessibleLabel=${sharingPlatforms.homekit.name}
          .checked=${shared}
          @change=${this._toggleAppleHome}
        ></ha-switch>
      </ha-row-item>
      ${
        this._homekitError
          ? html`<ha-alert alert-type="error">${this._homekitError}</ha-alert>`
          : nothing
      }
    `;
  }

  /** Confirms when turning sharing off removes it from the Apple Home app */
  private async _confirmUnshare(info: HomeKitEntityInfo): Promise<boolean> {
    const overview = this._homekitOverview;
    const localize = this._localize;
    const stateObj = this._states[this.entityId];
    const name = stateObj
      ? this._formatters.formatEntityName(stateObj)
      : this.entityId;
    let text: string | undefined;
    if (info.kind === "accessory") {
      if (
        overview?.accessories.some(
          (accessory) =>
            accessory.entry_id === info.entry_id && accessory.paired
        )
      ) {
        text = localize(
          "ui.dialogs.voice-settings.apple_home.unshare_accessory_text",
          { name }
        );
      }
    } else if (info.kind === "bridge") {
      const paired = (overview?.bridges ?? []).filter(
        (bridge) => info.entry_ids.includes(bridge.entry_id) && bridge.paired
      );
      if (paired.length) {
        text = localize(
          "ui.dialogs.voice-settings.apple_home.unshare_bridge_text",
          {
            name,
            bridges: formatListWithAnds(
              this._i18n.locale,
              paired.map((bridge) => bridge.title)
            ),
          }
        );
      }
    }
    if (!text) {
      return true;
    }
    return showConfirmationDialog(this, {
      title: localize("ui.dialogs.voice-settings.apple_home.unshare_title", {
        name,
      }),
      text,
      confirmText: localize(
        "ui.dialogs.voice-settings.apple_home.unshare_confirm"
      ),
      destructive: true,
    });
  }

  private async _toggleAppleHome(ev) {
    const share: boolean = ev.target.checked;
    this._homekitError = undefined;
    if (
      !share &&
      this._homekit &&
      !(await this._confirmUnshare(this._homekit))
    ) {
      ev.target.checked = true;
      return;
    }
    try {
      this._homekit = await shareHomeKitEntity(this._api, this.entityId, share);
    } catch (err: any) {
      ev.target.checked = !share;
      this._homekitError = appleHomeErrorMessage(this._localize, err);
      return;
    }
    if (!share) {
      this._homekit = null;
    }
    fireEvent(this, "exposed-entities-changed");
  }

  // Same composition as the backend's computed name alias
  private _computedName(entry: ExtEntityRegistryEntry): string {
    const parts = computeEntityEntryNameParts(entry, this._registries);
    return DEFAULT_ENTITY_NAME.map((item) => parts[item.type])
      .filter(Boolean)
      .join(" ");
  }

  private async _toggleEntityNameAlias(ev) {
    const enabled = ev.target.checked;
    const currentAliases = this._aliases ?? this.entry?.aliases ?? [];
    if (enabled) {
      this._aliases = [null, ...currentAliases.filter((a) => a !== null)];
    } else {
      this._aliases = currentAliases.filter((a): a is string => a !== null);
    }
    await this._saveAliases();
  }

  private _aliasesChanged(ev) {
    const currentAliases = this._aliases ?? this.entry?.aliases ?? [];
    const hasNull = currentAliases.includes(null);
    const nullAliases: (string | null)[] = hasNull ? [null] : [];
    const newStringAliases: string[] = ev.detail.value;

    this._aliases = [...nullAliases, ...newStringAliases];
    this._saveAliases();
  }

  private async _2faChanged(ev) {
    try {
      await updateCloudGoogleEntityConfig(
        this._api.callWS,
        this.entityId,
        !ev.target.checked
      );
    } catch (_err) {
      ev.target.checked = !ev.target.checked;
    }
  }

  private async _saveAliases() {
    if (!this._aliases) {
      return;
    }
    const hasNull = this._aliases.includes(null);
    const nullAliases: null[] = hasNull ? [null] : [];
    const stringAliases = this._aliases
      .filter((a): a is string => a !== null)
      .map((alias) => alias.trim())
      .filter((alias) => alias);
    const result = await updateEntityRegistryEntry(
      this._api.callWS,
      this.entityId,
      {
        aliases: [...nullAliases, ...stringAliases],
      }
    );
    fireEvent(this, "entity-entry-updated", result.entity_entry);
  }

  private async _toggleAssistant(ev) {
    exposeEntities(
      this._api.callWS,
      [ev.target.assistant],
      [this.entityId],
      ev.target.checked
    );
    if (this.entry) {
      const entry = await getExtendedEntityRegistryEntry(
        this._api.callWS,
        this.entityId
      );
      fireEvent(this, "entity-entry-updated", entry);
    }
    fireEvent(this, "exposed-entities-changed");
  }

  private async _toggleAll(ev) {
    const expose = ev.target.checked;

    const assistants = expose
      ? ev.target.assistants.filter((key) => !this._unsupported[key])
      : ev.target.assistants;

    exposeEntities(
      this._api.callWS,
      assistants,
      [this.entityId],
      ev.target.checked
    );
    if (this.entry) {
      const entry = await getExtendedEntityRegistryEntry(
        this._api.callWS,
        this.entityId
      );
      fireEvent(this, "entity-entry-updated", entry);
    }
    fireEvent(this, "exposed-entities-changed");
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
          margin: 32px;
          margin-top: 0;
        }
        ha-row-item,
        ha-list-item-switch {
          --ha-row-item-padding-inline: 0;
        }
        img {
          height: 32px;
          width: 32px;
          margin-right: 16px;
          margin-inline-end: 16px;
          margin-inline-start: initial;
        }
        ha-aliases-editor {
          display: block;
        }
        ha-alert {
          display: block;
          margin-top: 16px;
        }
        .unsupported {
          display: flex;
          align-items: center;
        }
        .unsupported ha-svg-icon {
          color: var(--error-color);
          --mdc-icon-size: 16px;
          margin-right: 4px;
          margin-inline-end: 4px;
          margin-inline-start: initial;
        }
        .header {
          margin-top: 8px;
          margin-bottom: 4px;
        }
        .description {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-m);
          line-height: var(--ha-line-height-condensed);
          margin-top: 0;
          margin-bottom: 16px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "entity-registry-settings": EntityRegistrySettings;
  }
  interface HASSDomEvents {
    "entity-entry-updated": ExtEntityRegistryEntry;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "entity-voice-settings": EntityVoiceSettings;
  }
}
