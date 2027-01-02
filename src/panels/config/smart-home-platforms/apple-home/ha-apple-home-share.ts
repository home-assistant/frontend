import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import {
  mdiAsterisk,
  mdiClose,
  mdiDevices,
  mdiLabel,
  mdiPlus,
  mdiRestore,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { computeDeviceNameDisplay } from "../../../../common/entity/compute_device_name";
import { domainToName } from "../../../../data/integration";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { navigate } from "../../../../common/navigate";
import { escapeRegExp } from "../../../../common/string/escape_regexp";
import { extractSearchParam } from "../../../../common/url/search-params";
import { deepEqual } from "../../../../common/util/deep-equal";
import { getEntityAreaId } from "../../../../common/entity/context/get_entity_context";
import "../../../../components/device/ha-device-picker";
import "../../../../components/entity/ha-entity-picker";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-spinner";
import "../../../../components/ha-floor-area-tree";
import "../../../../components/ha-icon";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-icon-next";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-select-box";
import "../../../../components/ha-state-icon";
import "../../../../components/ha-tip";
import "../../../../components/input/ha-input";
import "../../../../components/item/ha-list-item-base";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/item/ha-list-item-option";
import type { HaListItemOption } from "../../../../components/item/ha-list-item-option";
import "../../../../components/item/ha-list-item-switch";
import "../../../../components/list/ha-list-base";
import "../../../../components/list/ha-list-nav";
import "../../../../components/list/ha-list-selectable";
import type { HaListSelectable } from "../../../../components/list/ha-list-selectable";
import type { DeviceRegistryEntry } from "../../../../data/device/device_registry";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
  labelsContext,
  registriesContext,
  statesContext,
} from "../../../../data/context";
import type { FloorAreasFilterValue } from "../../../../data/data_table_filters";
import type {
  HomeKitCatalog,
  HomeKitEntityInfo,
  HomeKitOverview,
  HomeKitRules,
  HomeKitDomainInfo,
} from "../../../../data/homekit";
import {
  effectiveHomeKitDomains,
  fetchHomeKitTriggerDevices,
  HOMEKIT_SHOW_AS_DOMAINS,
  homeKitExceptionCount,
  isDefaultHomeKitDomains,
  updateHomeKitEntry,
} from "../../../../data/homekit";
import "../../../../layouts/hass-loading-screen";
import "../../../../layouts/hass-subpage";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { PreventUnsavedMixin } from "../../../../mixins/prevent-unsaved-mixin";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../types";
import {
  APPLE_HOME_PATH,
  appleHomeErrorMessage,
  confirmDiscardChanges,
  DOMAIN_GROUPS,
  DOMAIN_ICONS,
  entityName,
  leavePage,
  rulesTarget,
  saveRulesWithPreview,
  showAsChangedIds,
} from "./apple-home-helpers";
import { appleHomePageStyles } from "./apple-home-styles";

type Section = "types" | "where" | "exceptions" | "show-as" | "triggers";

type AddingKind = "always" | "never" | "show_as" | "triggers";

const SECTION_TITLES = {
  types: "ui.panel.config.apple_home.share.types",
  where: "ui.panel.config.apple_home.share.where",
  exceptions: "ui.panel.config.apple_home.share.exceptions",
  "show-as": "ui.panel.config.apple_home.share.show_as",
  triggers: "ui.panel.config.apple_home.triggers.title",
} as const;

const GLOBS = { always: "always_globs", never: "never_globs" } as const;

const isPattern = (value: string) => /[*?[]/.test(value);

/**
 * Matches entity IDs like the backend does, which uses Python's fnmatch:
 * `*`, `?`, and `[abc]` or `[!abc]` for one of a set of characters.
 */
const patternRegex = (pattern: string) => {
  let regex = "";
  let i = 0;
  while (i < pattern.length) {
    const char = pattern[i];
    i++;
    if (char === "*") {
      regex += ".*";
    } else if (char === "?") {
      regex += ".";
    } else if (char === "[") {
      // A ] right after [ or [! belongs to the set
      let end = i;
      if (pattern[end] === "!") {
        end++;
      }
      if (pattern[end] === "]") {
        end++;
      }
      end = pattern.indexOf("]", end);
      if (end === -1) {
        regex += "\\[";
      } else {
        let set = pattern
          .slice(i, end)
          .replace(/\\/g, "\\\\")
          .replace(/]/g, "\\]");
        if (set.startsWith("!")) {
          set = `^${set.slice(1)}`;
        } else if (set.startsWith("^")) {
          set = `\\${set}`;
        }
        regex += `[${set}]`;
        i = end + 1;
      }
    } else {
      regex += escapeRegExp(char);
    }
  }
  return new RegExp(`^${regex}$`);
};

interface WhereDraft {
  value: HomeKitRules["where"];
}

/**
 * Types, Where, Exceptions, Show as and Buttons and doorbells, each as its
 * own page like the backup settings. Changes save right away, asking first
 * when they affect entities that are already in the Apple Home app. Where
 * waits for Save, since picking places one by one would ask every time.
 */
@customElement("ha-apple-home-share")
class HaAppleHomeShare extends PreventUnsavedMixin(
  DirtyStateProviderMixin<Partial<WhereDraft>>()(LitElement)
) {
  @property({ attribute: false }) public overview?: HomeKitOverview;

  @property({ attribute: false }) public itemId = "";

  @property({ type: Boolean }) public narrow = false;

  @state()
  @consume({ context: labelsContext, subscribe: true })
  private _labels?: ContextType<typeof labelsContext>;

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

  @state() private _bridgeId: string | null = null;

  @property({ attribute: false }) public catalog?: HomeKitCatalog;

  @property({ attribute: false }) public entities?: Record<
    string,
    HomeKitEntityInfo
  >;

  /** Shown while a change is saved, or until the user decides */
  /** Rules saved or being saved, until the live overview has them */
  @state() private _pending?: HomeKitRules;

  // Saved, so the next overview, which comes after the result, has them
  private _saved?: HomeKitRules;

  // One save at a time, each building on the one before
  private _saving: Promise<unknown> = Promise.resolve();

  @state() private _adding?: AddingKind;

  /** Whether the Exceptions card being added to shows the pattern field */
  @state() private _addingPattern = false;

  /** The pattern typed in the Exceptions card being added to */
  @state() private _pattern = "";

  /** Where, as picked but not saved yet */
  @state() private _whereDraft?: WhereDraft;

  @state() private _triggerDevices?: Set<string>;

  @state() private _triggerDevicesError?: string;

  /** Buttons and doorbells saved or being saved, until the overview has them */
  @state() private _pendingDevices?: string[];

  private _savedDevices?: string[];

  private _devicesSaving: Promise<unknown> = Promise.resolve();

  @state() private _error?: string;

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("overview") && this._saved) {
      if (this._pending === this._saved) {
        this._pending = undefined;
      }
      this._saved = undefined;
    }
    if (changedProps.has("overview") && this._savedDevices) {
      if (this._pendingDevices === this._savedDevices) {
        this._pendingDevices = undefined;
      }
      this._savedDevices = undefined;
    }
    if (changedProps.has("itemId")) {
      this._showSection();
    }
  }

  public connectedCallback() {
    super.connectedCallback();
    window.addEventListener("location-changed", this._locationChanged);
    window.addEventListener("popstate", this._locationChanged);
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("location-changed", this._locationChanged);
    window.removeEventListener("popstate", this._locationChanged);
  }

  // The router keeps this page when only the query changes
  private _locationChanged = () => {
    if (this.itemId && extractSearchParam("bridge") !== this._bridgeId) {
      this._showSection();
    }
  };

  private _showSection() {
    this._bridgeId = extractSearchParam("bridge");
    this._pending = undefined;
    this._saved = undefined;
    this._pendingDevices = undefined;
    this._savedDevices = undefined;
    this._adding = undefined;
    this._whereDraft = undefined;
    this._initDirtyTracking({ type: "deep" }, {});
    this._fetch();
  }

  private async _fetch() {
    if (this._section !== "triggers") {
      return;
    }
    this._triggerDevices = undefined;
    this._triggerDevicesError = undefined;
    try {
      const triggerDevices = await fetchHomeKitTriggerDevices(this._api);
      this._triggerDevices = new Set(
        triggerDevices.map((device) => device.device_id)
      );
    } catch (err: any) {
      this._triggerDevicesError = appleHomeErrorMessage(
        this._i18n.localize,
        err
      );
    }
  }

  private _entityName = (entityId: string) =>
    entityName(this._states, this._formatEntityName, entityId);

  private get _devices(): string[] {
    return this._pendingDevices ?? this._triggersBridge?.devices ?? [];
  }

  private get _section(): Section {
    return this.itemId as Section;
  }

  private get _target() {
    return rulesTarget(this.overview!, this._bridgeId);
  }

  private get _rules(): HomeKitRules {
    const rules = this._pending ?? this._target.rules;
    return this._whereDraft
      ? { ...rules, where: this._whereDraft.value }
      : rules;
  }

  private get _backPath() {
    const { bridge } = this._target;
    return bridge && this.overview!.bridges.length > 1
      ? `${APPLE_HOME_PATH}/bridge/${bridge.entry_id}`
      : APPLE_HOME_PATH;
  }

  private _back = () =>
    leavePage(this, this._i18n.localize, this.isDirtyState, this._backPath);

  /** The bridge whose buttons and doorbells the page edits */
  private get _triggersBridge() {
    const bridges = this.overview!.bridges;
    return (
      bridges.find((bridge) => bridge.entry_id === this._bridgeId) ??
      bridges.find((bridge) => bridge.main)
    );
  }

  protected render(): TemplateResult {
    if (!this.overview || !this.catalog) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }
    const localize = this._i18n.localize;
    const title = localize(SECTION_TITLES[this._section]);
    const showReset =
      this._section !== "show-as" &&
      this._section !== "triggers" &&
      !this._isDefault(this._rules);
    return html`
      <hass-subpage
        back-path=${this._backPath}
        .backCallback=${this._back}
        .header=${title}
        .narrow=${this.narrow}
      >
        ${
          showReset
            ? html`<ha-button
                slot="toolbar-icon"
                appearance="plain"
                @click=${this._reset}
              >
                <ha-svg-icon slot="start" .path=${mdiRestore}></ha-svg-icon>
                ${localize("ui.panel.config.apple_home.share.reset")}
              </ha-button>`
            : nothing
        }
        <div class="content">
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : nothing
          }
          ${this._renderSection(this.catalog)}
        </div>
      </hass-subpage>
    `;
  }

  private _isDefault(rules: HomeKitRules) {
    switch (this._section) {
      case "types":
        return isDefaultHomeKitDomains(rules.domains, this.catalog!);
      case "where":
        return rules.where === null;
      case "exceptions":
        return homeKitExceptionCount(rules) === 0;
    }
    return true;
  }

  private _renderSection(catalog: HomeKitCatalog) {
    switch (this._section) {
      case "types":
        return this._renderTypes(catalog);
      case "where":
        return this._renderWhere(catalog);
      case "exceptions":
        return this._renderExceptions();
      case "show-as":
        return this._renderShowAs();
      case "triggers":
        return this._renderTriggers();
    }
    return nothing;
  }

  private _renderTypes(catalog: HomeKitCatalog) {
    const localize = this._i18n.localize;
    const on = effectiveHomeKitDomains(this._rules, catalog);
    return html`
      ${Object.entries(DOMAIN_GROUPS).map(([group, ids], index) => {
        const domains = catalog.domains
          .filter((domain) => (ids as readonly string[]).includes(domain.id))
          // Domains without entities sit at the bottom, to turn on ahead of time
          .sort((a, b) => Number(!a.count) - Number(!b.count));
        return html`
          <ha-card>
            <div class="card-header">
              ${localize(
                `ui.panel.config.apple_home.types.groups.${group as keyof typeof DOMAIN_GROUPS}`
              )}
              ${
                index === 0
                  ? html`<p>
                      ${localize("ui.panel.config.apple_home.types.description")}
                    </p>`
                  : nothing
              }
            </div>
            <div class="card-content list">
              <ha-list-base>
                ${domains.map((domain) => this._renderDomainRow(domain, on))}
              </ha-list-base>
            </div>
          </ha-card>
        `;
      })}
      <ha-tip>${localize("ui.panel.config.apple_home.types.tip")}</ha-tip>
    `;
  }

  private _renderDomainRow(domain: HomeKitDomainInfo, on: string[]) {
    const localize = this._i18n.localize;
    const checked = on.includes(domain.id);
    const parts: string[] = [];
    if (!domain.count) {
      parts.push(localize("ui.panel.config.apple_home.types.no_entities"));
    } else {
      parts.push(
        localize("ui.panel.config.apple_home.shared.count", {
          count: domain.count,
        })
      );
      if (domain.unsupported) {
        parts.push(
          localize("ui.panel.config.apple_home.types.unsupported", {
            count: domain.unsupported,
          })
        );
      }
      if (domain.id === "alarm_control_panel") {
        parts.push(localize("ui.panel.config.apple_home.types.alarm_note"));
      } else if (checked !== domain.default) {
        parts.push(localize("ui.panel.config.apple_home.types.changed"));
      }
    }
    return html`
      <ha-list-item-switch
        class=${domain.count ? "" : "empty"}
        wrap-supporting-text
        .checked=${checked}
        .domain=${domain.id}
        @change=${this._toggleDomain}
      >
        <ha-svg-icon
          slot="start"
          .path=${DOMAIN_ICONS[domain.id]}
        ></ha-svg-icon>
        <span slot="headline"
          >${localize(
            `ui.panel.config.apple_home.types.${domain.id}.name` as any
          )}</span
        >
        <span slot="supporting-text">${parts.join(" · ")}</span>
      </ha-list-item-switch>
    `;
  }

  private _renderWhere(catalog: HomeKitCatalog) {
    const localize = this._i18n.localize;
    const where = this._rules.where;
    const count = (value: number | undefined) =>
      localize("ui.panel.config.apple_home.shared.count", {
        count: value ?? 0,
      });
    return html`
      <ha-card>
        <div class="card-header">
          ${localize("ui.panel.config.apple_home.share.where_from")}
        </div>
        <div class="card-content select">
          <ha-select-box
            .maxColumns=${this.narrow ? 1 : 2}
            .options=${[
              {
                value: "all",
                label: localize("ui.panel.config.apple_home.share.where_all"),
                description: localize(
                  "ui.panel.config.apple_home.share.where_all_text"
                ),
              },
              {
                value: "some",
                label: localize("ui.panel.config.apple_home.share.where_some"),
                description: localize(
                  "ui.panel.config.apple_home.share.where_some_text"
                ),
              },
            ]}
            .value=${where === null ? "all" : "some"}
            @value-changed=${this._pickWhere}
          ></ha-select-box>
        </div>
        ${
          where
            ? html`
                <h4 class="subsection">
                  ${localize("ui.panel.config.apple_home.share.floors_areas")}
                </h4>
                <p>
                  ${localize("ui.panel.config.apple_home.share.floors_areas_text")}
                </p>
                <div class="card-content list">
                  <ha-floor-area-tree
                    .value=${where}
                    .label=${localize("ui.panel.config.apple_home.share.floors_areas")}
                    .supportingText=${this._placeCount}
                    @value-changed=${this._floorAreaChanged}
                  ></ha-floor-area-tree>
                </div>
                <h4 class="subsection">
                  ${localize("ui.panel.config.apple_home.share.labels")}
                </h4>
                <p>
                  ${localize("ui.panel.config.apple_home.share.labels_text")}
                </p>
                ${
                  this._labels?.length
                    ? html`<div class="card-content list">
                        <ha-list-selectable
                          multi
                          @ha-list-item-selected=${this._placeSelected}
                          @ha-list-item-deselected=${this._placeDeselected}
                        >
                          ${this._labels.map(
                            (label) => html`
                              <ha-list-item-option
                                appearance="checkbox"
                                selection-position="end"
                                .value=${label.label_id}
                                .selected=${where.labels.includes(label.label_id)}
                              >
                                ${
                                  label.icon
                                    ? html`<ha-icon
                                        slot="start"
                                        .icon=${label.icon}
                                      ></ha-icon>`
                                    : html`<ha-svg-icon
                                        slot="start"
                                        .path=${mdiLabel}
                                      ></ha-svg-icon>`
                                }
                                <span slot="headline">${label.name}</span>
                                <span slot="supporting-text"
                                  >${count(catalog.labels[label.label_id])}</span
                                >
                              </ha-list-item-option>
                            `
                          )}
                        </ha-list-selectable>
                      </div>`
                    : html`<div class="card-content">
                        <p class="secondary">
                          ${localize("ui.panel.config.apple_home.share.no_labels")}
                        </p>
                      </div>`
                }
              `
            : nothing
        }
        <div class="card-actions">
          <ha-button
            .disabled=${!this._whereDraft}
            .loading=${this._pending !== undefined}
            @click=${this._saveWhere}
          >
            ${localize("ui.common.save")}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _placeCount = (type: "floors" | "areas", id: string) =>
    this._i18n.localize("ui.panel.config.apple_home.shared.count", {
      count: this.catalog?.[type][id] ?? 0,
    });

  private _entityPlace(entityId: string) {
    const areaId = getEntityAreaId(
      entityId,
      this._registries.entities,
      this._registries.devices
    );
    return areaId ? this._registries.areas[areaId]?.name : undefined;
  }

  private _renderAddHeader(title: string, text: string, kind: AddingKind) {
    return html`
      <div class="card-header header-row">
        <div>
          ${title}
          <p>${text}</p>
        </div>
        <ha-button
          appearance="plain"
          size="s"
          .kind=${kind}
          @click=${this._startAdding}
        >
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.common.add")}
        </ha-button>
      </div>
    `;
  }

  private _renderExceptionCard(kind: "always" | "never") {
    const localize = this._i18n.localize;
    const entityIds = this._rules[kind];
    const patterns = this._rules[GLOBS[kind]];
    const patternCounts = this._patternCounts(
      patterns,
      this._registries.entities
    );
    const adding = this._adding === kind;
    return html`
      <ha-card>
        <div class="card-header">
          ${localize(
            kind === "always"
              ? "ui.panel.config.apple_home.share.always_title"
              : "ui.panel.config.apple_home.share.never_title"
          )}
          <p>
            ${localize(
              kind === "always"
                ? "ui.panel.config.apple_home.share.always_text"
                : "ui.panel.config.apple_home.share.never_text"
            )}
          </p>
        </div>
        ${
          entityIds.length || patterns.length
            ? html`<div class="card-content list">
                <ha-list-base>
                  ${entityIds.map(
                    (entityId) => html`
                      <ha-list-item-base>
                        <ha-state-icon
                          slot="start"
                          .stateObj=${this._states[entityId]}
                        ></ha-state-icon>
                        <span slot="headline"
                          >${this._entityName(entityId)}</span
                        >
                        <span slot="supporting-text"
                          >${[
                            this._entityPlace(entityId),
                            domainToName(localize, computeDomain(entityId)),
                          ]
                            .filter(Boolean)
                            .join(" · ")}</span
                        >
                        <ha-icon-button
                          slot="end"
                          .path=${mdiClose}
                          .label=${localize("ui.common.remove")}
                          .kind=${kind}
                          .entityId=${entityId}
                          @click=${this._removeException}
                        ></ha-icon-button>
                      </ha-list-item-base>
                    `
                  )}
                  ${patterns.map(
                    (pattern) => html`
                      <ha-list-item-base>
                        <ha-svg-icon
                          slot="start"
                          .path=${mdiAsterisk}
                        ></ha-svg-icon>
                        <span slot="headline">${pattern}</span>
                        <span slot="supporting-text"
                          >${localize(
                            "ui.panel.config.apple_home.share.pattern_count",
                            { count: patternCounts[pattern] }
                          )}</span
                        >
                        <ha-icon-button
                          slot="end"
                          .path=${mdiClose}
                          .label=${localize("ui.common.remove")}
                          .kind=${kind}
                          .pattern=${pattern}
                          @click=${this._removePattern}
                        ></ha-icon-button>
                      </ha-list-item-base>
                    `
                  )}
                </ha-list-base>
              </div>`
            : nothing
        }
        <div class="card-content">
          ${
            adding && !this._addingPattern
              ? html`<ha-entity-picker
                  autofocus
                  .excludeEntities=${entityIds}
                  .placeholder=${localize(
                    "ui.panel.config.apple_home.share.exception_placeholder"
                  )}
                  .kind=${kind}
                  @value-changed=${this._addException}
                ></ha-entity-picker>`
              : nothing
          }
          ${
            adding && this._addingPattern
              ? html`<div class="pattern-row">
                  <ha-input
                    autofocus
                    .label=${localize(
                      "ui.panel.config.apple_home.share.pattern_label"
                    )}
                    .hint=${this._patternHint()}
                    .value=${this._pattern}
                    .kind=${kind}
                    @input=${this._patternInput}
                    @keydown=${this._patternKeydown}
                  ></ha-input>
                  <ha-button
                    appearance="filled"
                    .kind=${kind}
                    .disabled=${!isPattern(this._pattern)}
                    @click=${this._addPattern}
                  >
                    ${localize("ui.common.add")}
                  </ha-button>
                </div>`
              : nothing
          }
          <div class="add-buttons">
            <ha-button
              appearance="filled"
              size="s"
              .kind=${kind}
              @click=${this._startAdding}
            >
              <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
              ${localize("ui.panel.config.apple_home.share.add_entity")}
            </ha-button>
            <ha-button
              appearance="plain"
              size="s"
              .kind=${kind}
              .pattern=${true}
              @click=${this._startAdding}
            >
              ${localize("ui.panel.config.apple_home.share.add_pattern")}
            </ha-button>
          </div>
        </div>
      </ha-card>
    `;
  }

  // Recounted when the patterns or the entity registry change
  private _patternCounts = memoizeOne(
    (
      patterns: string[],
      _entities: HomeAssistantRegistries["entities"]
    ): Record<string, number> => {
      const entityIds = Object.keys(this._states);
      return Object.fromEntries(
        patterns.map((pattern) => {
          const regex = patternRegex(pattern);
          return [
            pattern,
            entityIds.filter((entityId) => regex.test(entityId)).length,
          ];
        })
      );
    }
  );

  private _renderExceptions() {
    const localize = this._i18n.localize;
    return html`
      ${this._renderExceptionCard("always")}
      ${this._renderExceptionCard("never")}
      <ha-tip
        >${localize("ui.panel.config.apple_home.share.exceptions_tip")}</ha-tip
      >
    `;
  }

  private _renderShowAs() {
    const localize = this._i18n.localize;
    const changed = this._showAsChanged(this.entities, this._bridgeId);
    return html`
      <ha-card>
        ${this._renderAddHeader(
          localize("ui.panel.config.apple_home.share.show_as_changed_title"),
          localize("ui.panel.config.apple_home.share.show_as_description"),
          "show_as"
        )}
        ${
          this._adding === "show_as"
            ? html`<div class="card-content">
                <ha-entity-picker
                  autofocus
                  .includeDomains=${HOMEKIT_SHOW_AS_DOMAINS}
                  @value-changed=${this._pickShowAs}
                ></ha-entity-picker>
              </div>`
            : nothing
        }
        ${
          changed.length
            ? html`<div class="card-content list">
                <ha-list-nav>
                  ${changed.map(
                    (entityId) => html`
                      <ha-list-item-button
                        href=${`${APPLE_HOME_PATH}/entity/${entityId}`}
                      >
                        <ha-state-icon
                          slot="start"
                          .stateObj=${this._states[entityId]}
                        ></ha-state-icon>
                        <div slot="headline">${this._entityName(entityId)}</div>
                        <div slot="supporting-text">
                          ${localize(
                            "ui.panel.config.apple_home.share.show_as_row",
                            {
                              shown: this._typeLabel(
                                this.entities![entityId].show_as!
                              ),
                              domain: domainToName(
                                localize,
                                computeDomain(entityId)
                              ),
                            }
                          )}
                        </div>
                        <ha-icon-next slot="end"></ha-icon-next>
                      </ha-list-item-button>
                    `
                  )}
                </ha-list-nav>
              </div>`
            : this._adding !== "show_as"
              ? html`<div class="card-content">
                  <p class="secondary">
                    ${localize("ui.panel.config.apple_home.share.show_as_empty")}
                  </p>
                </div>`
              : nothing
        }
      </ha-card>
    `;
  }

  private _showAsChanged = memoizeOne(showAsChangedIds);

  private _renderTriggers() {
    const localize = this._i18n.localize;
    const devices = this._devices;
    return html`
      <ha-card>
        ${this._renderAddHeader(
          localize("ui.panel.config.apple_home.triggers.title"),
          localize("ui.panel.config.apple_home.triggers.description"),
          "triggers"
        )}
        ${
          this._adding === "triggers"
            ? html`<div class="card-content">
                ${
                  this._triggerDevicesError
                    ? html`<ha-alert alert-type="error"
                        >${this._triggerDevicesError}</ha-alert
                      >`
                    : !this._triggerDevices
                      ? html`<div class="loading">
                          <ha-spinner size="small"></ha-spinner>
                        </div>`
                      : html`<ha-device-picker
                          autofocus
                          .excludeDevices=${devices}
                          .deviceFilter=${this._deviceFilter}
                          @value-changed=${this._addTriggerDevice}
                        ></ha-device-picker>`
                }
              </div>`
            : nothing
        }
        ${
          devices.length
            ? html`<div class="card-content list">
                <ha-list-base>
                  ${devices.map((deviceId) => {
                    const device = this._registries.devices[deviceId];
                    const area = device?.area_id
                      ? this._registries.areas[device.area_id]?.name
                      : undefined;
                    return html`
                      <ha-list-item-base>
                        <ha-svg-icon
                          slot="start"
                          .path=${mdiDevices}
                        ></ha-svg-icon>
                        <span slot="headline"
                          >${
                            device
                              ? computeDeviceNameDisplay(device, localize)
                              : deviceId
                          }</span
                        >
                        ${
                          area
                            ? html`<span slot="supporting-text">${area}</span>`
                            : nothing
                        }
                        <ha-icon-button
                          slot="end"
                          .path=${mdiClose}
                          .label=${localize("ui.common.remove")}
                          .deviceId=${deviceId}
                          @click=${this._removeTriggerDevice}
                        ></ha-icon-button>
                      </ha-list-item-base>
                    `;
                  })}
                </ha-list-base>
              </div>`
            : this._adding !== "triggers"
              ? html`<div class="card-content">
                  <p class="secondary">
                    ${localize("ui.panel.config.apple_home.triggers.empty")}
                  </p>
                </div>`
              : nothing
        }
      </ha-card>
    `;
  }

  private _deviceFilter = (device: DeviceRegistryEntry) =>
    this._triggerDevices?.has(device.id) ?? false;

  private async _addTriggerDevice(ev: CustomEvent<{ value?: string }>) {
    const deviceId = ev.detail.value;
    const bridge = this._triggersBridge;
    if (!deviceId || !bridge) {
      return;
    }
    this._adding = undefined;
    await this._updateTriggerDevices(bridge.entry_id, [
      ...this._devices,
      deviceId,
    ]);
  }

  private async _removeTriggerDevice(ev) {
    const deviceId: string = ev.currentTarget.deviceId;
    const bridge = this._triggersBridge;
    if (!bridge) {
      return;
    }
    if (bridge.paired) {
      const localize = this._i18n.localize;
      const device = this._registries.devices[deviceId];
      const name = device
        ? computeDeviceNameDisplay(device, localize)
        : deviceId;
      const confirmed = await showConfirmationDialog(this, {
        title: localize("ui.panel.config.apple_home.triggers.remove_title", {
          name,
        }),
        text: localize("ui.panel.config.apple_home.triggers.remove_text", {
          name,
          bridge: bridge.title,
        }),
        confirmText: localize("ui.common.remove"),
        destructive: true,
      });
      if (!confirmed) {
        return;
      }
    }
    await this._updateTriggerDevices(
      bridge.entry_id,
      this._devices.filter((id) => id !== deviceId)
    );
  }

  private _updateTriggerDevices(
    entryId: string,
    devices: string[]
  ): Promise<void> {
    this._pendingDevices = devices;
    this._error = undefined;
    const save = async () => {
      // A later change builds on this one and saves both
      if (this._pendingDevices !== devices) {
        return;
      }
      try {
        await updateHomeKitEntry(this._api, entryId, { devices });
        if (this._pendingDevices === devices) {
          this._savedDevices = devices;
        }
      } catch (err: any) {
        if (this._pendingDevices === devices) {
          this._pendingDevices = undefined;
        }
        this._error = appleHomeErrorMessage(this._i18n.localize, err);
      }
    };
    const result = this._devicesSaving.then(save);
    this._devicesSaving = result;
    return result;
  }

  private _typeLabel(type: string) {
    return (
      this._i18n.localize(
        `component.homekit.selector.type.options.${type}` as any
      ) || type
    );
  }

  private _save(rules: HomeKitRules): Promise<boolean> {
    this._pending = rules;
    this._error = undefined;
    const entryId = this._target.bridge?.entry_id;
    const save = async (): Promise<boolean> => {
      // A later change builds on this one and saves both
      if (this._pending !== rules) {
        return true;
      }
      try {
        const saved = await saveRulesWithPreview(
          this,
          this._api,
          this._entityName,
          rules,
          entryId
        );
        if (this._pending === rules) {
          if (saved) {
            this._saved = rules;
          } else {
            this._pending = undefined;
          }
        }
        return saved;
      } catch (err: any) {
        if (this._pending === rules) {
          this._pending = undefined;
        }
        this._error = appleHomeErrorMessage(this._i18n.localize, err);
        return false;
      }
    };
    const result = this._saving.then(save);
    this._saving = result;
    return result;
  }

  private _setWhere(where: HomeKitRules["where"]) {
    const saved = this._target.rules.where;
    this._setWhereDraft(deepEqual(where, saved) ? undefined : { value: where });
  }

  private _setWhereDraft(draft: WhereDraft | undefined) {
    this._whereDraft = draft;
    this._updateDirtyState(draft ?? {});
  }

  private async _saveWhere() {
    if (!this._whereDraft) {
      return;
    }
    const where = this._whereDraft.value;
    if (await this._save({ ...(this._pending ?? this._target.rules), where })) {
      this._setWhereDraft(undefined);
    }
  }

  private _toggleDomain(ev) {
    const domain: string = ev.currentTarget.domain;
    const on = new Set(effectiveHomeKitDomains(this._rules, this.catalog!));
    if (ev.currentTarget.checked) {
      on.add(domain);
    } else {
      on.delete(domain);
    }
    const domains = this.catalog!.domains.map((info) => info.id).filter((id) =>
      on.has(id)
    );
    this._save({
      ...this._rules,
      domains: isDefaultHomeKitDomains(domains, this.catalog!) ? null : domains,
    });
  }

  private _pickWhere(ev: CustomEvent<{ value: string }>) {
    const wholeHome = ev.detail.value === "all";
    if ((this._rules.where === null) === wholeHome) {
      return;
    }
    this._setWhere(wholeHome ? null : { areas: [], floors: [], labels: [] });
  }

  private _placeSelected(ev: CustomEvent<number>) {
    this._togglePlace(ev, true);
  }

  private _placeDeselected(ev: CustomEvent<number>) {
    this._togglePlace(ev, false);
  }

  private _togglePlace(ev: CustomEvent<number>, selected: boolean) {
    const item = (ev.currentTarget as HaListSelectable).items[ev.detail] as
      (HaListItemOption & { value: string }) | undefined;
    const where = this._rules.where;
    if (!item || !where) {
      return;
    }
    const labels = selected
      ? [...where.labels, item.value]
      : where.labels.filter((id) => id !== item.value);
    this._setWhere({ ...where, labels });
  }

  private _floorAreaChanged(ev: CustomEvent<{ value: FloorAreasFilterValue }>) {
    const where = this._rules.where;
    if (!where) {
      return;
    }
    this._setWhere({
      labels: where.labels,
      floors: ev.detail.value.floors ?? [],
      areas: ev.detail.value.areas ?? [],
    });
  }

  private _startAdding(ev) {
    this._adding = ev.currentTarget.kind;
    this._addingPattern = ev.currentTarget.pattern === true;
    this._pattern = "";
  }

  private _patternHint() {
    const localize = this._i18n.localize;
    if (!isPattern(this._pattern)) {
      return localize("ui.panel.config.apple_home.share.exception_helper");
    }
    const regex = patternRegex(this._pattern.trim());
    return localize("ui.panel.config.apple_home.share.pattern_matches", {
      count: Object.keys(this._states).filter((entityId) =>
        regex.test(entityId)
      ).length,
    });
  }

  private _patternInput(ev) {
    this._pattern = ev.target.value;
  }

  private _patternKeydown(ev: KeyboardEvent) {
    if (ev.key === "Enter") {
      this._addPattern(ev);
    }
  }

  private _addPattern(ev) {
    const kind: "always" | "never" = ev.currentTarget.kind;
    const pattern = this._pattern.trim();
    if (!isPattern(pattern)) {
      return;
    }
    this._adding = undefined;
    this._pattern = "";
    const globs = this._rules[GLOBS[kind]];
    if (!globs.includes(pattern)) {
      this._save({ ...this._rules, [GLOBS[kind]]: [...globs, pattern] });
    }
  }

  private _addException(ev) {
    const value: string | undefined = ev.detail.value?.trim();
    const kind: "always" | "never" = ev.currentTarget.kind;
    if (!value) {
      return;
    }
    this._adding = undefined;
    const entityId = value;
    const other = kind === "always" ? "never" : "always";
    this._save({
      ...this._rules,
      [kind]: [...this._rules[kind], entityId],
      [other]: this._rules[other].filter((id) => id !== entityId),
    });
  }

  private _removeException(ev) {
    const kind: "always" | "never" = ev.currentTarget.kind;
    const entityId: string = ev.currentTarget.entityId;
    this._save({
      ...this._rules,
      [kind]: this._rules[kind].filter((id) => id !== entityId),
    });
  }

  private _removePattern(ev) {
    const kind: "always" | "never" = ev.currentTarget.kind;
    const pattern: string = ev.currentTarget.pattern;
    this._save({
      ...this._rules,
      [GLOBS[kind]]: this._rules[GLOBS[kind]].filter(
        (glob) => glob !== pattern
      ),
    });
  }

  private _pickShowAs(ev) {
    const entityId: string | undefined = ev.detail.value;
    if (entityId) {
      navigate(`${APPLE_HOME_PATH}/entity/${entityId}`);
    }
  }

  protected async promptDiscardChanges(): Promise<boolean> {
    return confirmDiscardChanges(this, this._i18n.localize, false);
  }

  private async _reset() {
    const rules = this._rules;
    switch (this._section) {
      case "types":
        this._save({ ...rules, domains: null });
        break;
      case "where":
        this._setWhere(null);
        break;
      case "exceptions":
        if (
          !(await showConfirmationDialog(this, {
            title: this._i18n.localize(
              "ui.panel.config.apple_home.share.reset_exceptions_title"
            ),
            text: this._i18n.localize(
              "ui.panel.config.apple_home.share.reset_exceptions_text",
              { count: homeKitExceptionCount(rules) }
            ),
            confirmText: this._i18n.localize(
              "ui.panel.config.apple_home.share.reset"
            ),
            destructive: true,
          }))
        ) {
          return;
        }
        this._save({
          ...rules,
          always: [],
          never: [],
          always_globs: [],
          never_globs: [],
        });
        break;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      appleHomePageStyles,
      css`
        .loading {
          display: flex;
          justify-content: center;
        }
        .header-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: var(--ha-space-4);
        }
        .empty {
          opacity: 0.6;
        }
        .pattern-row {
          display: flex;
          align-items: flex-start;
          gap: var(--ha-space-2);
        }
        .add-buttons {
          display: flex;
          flex-wrap: wrap;
          gap: var(--ha-space-2);
        }
        ha-entity-picker + .add-buttons,
        .pattern-row + .add-buttons {
          margin-top: var(--ha-space-4);
        }
        .pattern-row ha-input {
          flex: 1;
        }
        .pattern-row ha-button {
          margin-top: var(--ha-space-2);
        }
        .card-content.select {
          padding-top: var(--ha-space-2);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-share": HaAppleHomeShare;
  }
}
