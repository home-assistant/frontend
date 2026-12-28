import type { HassEntityState } from "home-assistant-js-websocket";
import type { ContextType } from "@lit/context";
import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiDotsVertical,
  mdiDownload,
  mdiInformationOutline,
  mdiPencil,
  mdiRayEndArrow,
  mdiRayStartArrow,
  mdiRefresh,
} from "@mdi/js";
import type { CSSResultGroup, TemplateResult, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import {
  fireEvent,
  type HASSDomTargetEvent,
} from "../../../common/dom/fire_event";
import { navigate, replaceCurrentUrl } from "../../../common/navigate";
import { computeRTL } from "../../../common/util/compute_rtl";
import { debounce } from "../../../common/util/debounce";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-tab-group";
import "../../../components/ha-tab-group-tab";
import "../../../components/trace/ha-trace-blueprint-config";
import "../../../components/trace/ha-trace-config";
import "../../../components/trace/ha-trace-logbook";
import "../../../components/trace/ha-trace-path-details";
import "../../../components/trace/ha-trace-timeline";
import "../../../components/trace/hat-script-graph";
import type { NodeInfo } from "../../../components/trace/hat-script-graph";
import type { AutomationEntity } from "../../../data/automation";
import {
  apiContext,
  configContext,
  entitiesContext,
  fireRelatedContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  manifestsContext,
  servicesContext,
  statesContext,
} from "../../../data/context";
import type { DomainManifestLookup } from "../../../data/integration";
import { buildTraceLabels } from "../../../data/trace-labels";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import type { LogbookEntry } from "../../../data/logbook";
import { getLogbookDataForContext } from "../../../data/logbook";
import type {
  AutomationTrace,
  AutomationTraceExtended,
} from "../../../data/trace";
import { getTracePath, loadTrace, loadTraces } from "../../../data/trace";
import { TraceRunController } from "../../../data/trace-run-controller";
import { TraceTree } from "../../../data/trace-tree";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-subpage";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistantFormatters, Route } from "../../../types";
import { fileDownload } from "../../../util/file_download";
import "../../../components/ha-trace-picker";
import "../../../components/ha-split-panel";
import type { HaSplitPanel } from "../../../components/ha-split-panel";

const TABS = ["details", "timeline", "logbook", "automation_config"] as const;

const STORAGE_KEY_SPLIT_POSITION = "automation-trace-split-position";
const DEFAULT_SPLIT_POSITION = 20;

@customElement("ha-automation-trace")
export class HaAutomationTrace extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state()
  @consumeEntityState({ entityIdPath: ["_entityId"] })
  private _stateObj?: HassEntityState | null;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public automationId!: string;

  @property({ attribute: false }) public automations!: AutomationEntity[];

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state()
  @consume({ context: manifestsContext, subscribe: true })
  _manifests?: DomainManifestLookup;

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityRegistry?: EntityRegistryEntry[];

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state() private _entityId?: string;

  @state() private _traces?: AutomationTrace[];

  @state() private _runId?: string;

  @state() private _selected?: NodeInfo;

  @state() private _trace?: AutomationTraceExtended;

  @state() private _logbookEntries?: LogbookEntry[];

  @state() private _traceNotFound = false;

  @state() private _view: (typeof TABS)[number] | "blueprint" = "details";

  @state() private _splitPosition = DEFAULT_SPLIT_POSITION;

  private _traceTree = memoizeOne(
    (trace: AutomationTraceExtended) => new TraceTree(trace)
  );

  private _runNavigation = new TraceRunController(this, {
    tracePath: () => getTracePath("automation", this.automationId),
    shownRunId: () => this._runId,
    loadRun: (runId) => {
      this._selected = undefined;
      this._loadTraces(runId);
    },
  });

  /**
   * `states` changes on every state event, so comparing it would rebuild every
   * label each time. The run already happened, so only the trace, the
   * registries the descriptions read and the language can change the result.
   */
  private _traceLabels = memoizeOne(
    buildTraceLabels,
    (
      [trace, entityRegistry, localize, , , , , , formatters, manifests],
      [pTrace, pEntityRegistry, pLocalize, , , , , , pFormatters, pManifests]
    ) =>
      trace === pTrace &&
      entityRegistry === pEntityRegistry &&
      localize === pLocalize &&
      formatters === pFormatters &&
      manifests === pManifests
  );

  private get _isRTL() {
    return computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );
  }

  protected render(): TemplateResult {
    const stateObj = this._stateObj;

    const title =
      (stateObj && this._formatters.formatEntityName(stateObj)) ||
      this._entityId;

    let devButtons: TemplateResult | string = "";
    if (__DEV__) {
      devButtons = html`<div style="position: absolute; right: 0; z-index: 1;">
        <button @click=${this._importTrace}>Import trace</button>
        <button @click=${this._loadLocalStorageTrace}>Load stored trace</button>
      </div>`;
    }

    return html`
      ${devButtons}
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/config/automation/dashboard"
        .header=${title}
        .scrollable=${this.narrow}
      >
        ${
          !this.narrow && stateObj?.attributes.id
            ? html`
                <ha-button
                  appearance="plain"
                  size="s"
                  class="trace-link"
                  href="/config/automation/edit/${encodeURIComponent(
                    stateObj.attributes.id
                  )}"
                  slot="toolbar-icon"
                >
                  ${this._i18n.localize(
                    "ui.panel.config.automation.trace.edit_automation"
                  )}
                </ha-button>
              `
            : nothing
        }
        <ha-dropdown
          slot="toolbar-icon"
          @wa-select=${this._handleDropdownSelect}
        >
          <ha-icon-button
            slot="trigger"
            .label=${this._i18n.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>

          <ha-dropdown-item .disabled=${!stateObj} value="show_info">
            ${this._i18n.localize("ui.panel.config.automation.editor.show_info")}
            <ha-svg-icon
              slot="icon"
              .path=${mdiInformationOutline}
            ></ha-svg-icon>
          </ha-dropdown-item>

          ${
            stateObj?.attributes.id && this.narrow
              ? html`
                  <ha-dropdown-item value="edit_automation">
                    ${this._i18n.localize(
                      "ui.panel.config.automation.trace.edit_automation"
                    )}
                    <ha-svg-icon slot="icon" .path=${mdiPencil}></ha-svg-icon>
                  </ha-dropdown-item>
                `
              : nothing
          }

          <wa-divider></wa-divider>

          <ha-dropdown-item value="refresh">
            ${this._i18n.localize("ui.panel.config.automation.trace.refresh")}
            <ha-svg-icon slot="icon" .path=${mdiRefresh}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item .disabled=${!this._trace} value="download_trace">
            ${this._i18n.localize(
              "ui.panel.config.automation.trace.download_trace"
            )}
            <ha-svg-icon slot="icon" .path=${mdiDownload}></ha-svg-icon>
          </ha-dropdown-item>
        </ha-dropdown>

        <div class="toolbar">
          ${
            this._traces && this._traces.length > 0
              ? html`
                  <ha-icon-button
                    .label=${this._i18n.localize(
                      "ui.panel.config.automation.trace.older_trace"
                    )}
                    .path=${
                      computeRTL(
                        this._i18n.language,
                        this._i18n.translationMetadata.translations
                      )
                        ? mdiRayStartArrow
                        : mdiRayEndArrow
                    }
                    .disabled=${
                      this._traces[this._traces.length - 1].run_id ===
                      this._runId
                    }
                    @click=${this._pickOlderTrace}
                  ></ha-icon-button>
                  <ha-trace-picker
                    .traces=${this._traces}
                    .value=${this._runId}
                    @value-changed=${this._pickTrace}
                  ></ha-trace-picker>
                  <ha-icon-button
                    .label=${this._i18n.localize(
                      "ui.panel.config.automation.trace.newer_trace"
                    )}
                    .path=${
                      computeRTL(
                        this._i18n.language,
                        this._i18n.translationMetadata.translations
                      )
                        ? mdiRayEndArrow
                        : mdiRayStartArrow
                    }
                    .disabled=${this._traces[0].run_id === this._runId}
                    @click=${this._pickNewerTrace}
                  ></ha-icon-button>
                `
              : ""
          }
        </div>

        ${
          this._traces === undefined
            ? html`<div class="container">
                ${this._i18n.localize("ui.common.loading")}
              </div>`
            : this._traces.length === 0
              ? html`<div class="container">
                  ${this._i18n.localize(
                    "ui.panel.config.automation.trace.no_traces_found"
                  )}
                </div>`
              : this._trace === undefined
                ? this._traceNotFound
                  ? html`<div class="container">
                      <ha-alert alert-type="warning">
                        ${this._i18n.localize(
                          "ui.panel.config.automation.trace.trace_no_longer_available"
                        )}
                        <ha-button
                          slot="action"
                          appearance="plain"
                          @click=${this._refreshAfterMissingTrace}
                        >
                          ${this._i18n.localize(
                            "ui.panel.config.automation.trace.refresh"
                          )}
                        </ha-button>
                      </ha-alert>
                    </div>`
                  : nothing
                : html`
                    <div class="main">
                      ${
                        this.narrow
                          ? this._renderPanes()
                          : html`
                              <ha-split-panel
                                class="split"
                                dir=${this._isRTL ? "rtl" : "ltr"}
                                .position=${
                                  this._isRTL
                                    ? 100 - this._splitPosition
                                    : this._splitPosition
                                }
                                .defaultPosition=${
                                  this._isRTL
                                    ? 100 - DEFAULT_SPLIT_POSITION
                                    : DEFAULT_SPLIT_POSITION
                                }
                                @wa-reposition=${this._splitRepositioned}
                              >
                                ${this._renderPanes()}
                              </ha-split-panel>
                            `
                      }
                    </div>
                  `
        }
      </hass-subpage>
    `;
  }

  private _renderPanes(): TemplateResult {
    const { trackedNodes, renderedNodes } = this._traceTree(this._trace!);

    return html`
      <div class="graph" slot="start">
        <hat-script-graph
          .trace=${this._trace}
          .selected=${this._selected?.path}
          .labels=${
            this._trace
              ? this._traceLabels(
                  this._trace,
                  this._entityRegistry,
                  this._i18n.localize,
                  this._i18n.locale,
                  this._config.config,
                  this._states,
                  this._entities,
                  this._services,
                  this._formatters,
                  this._manifests
                )
              : undefined
          }
          @graph-node-selected=${this._pickNode}
        ></hat-script-graph>
      </div>

      <div class="info" slot="end">
        <ha-tab-group @wa-tab-show=${this._handleTabChanged}>
          ${TABS.map(
            (view) => html`
              <ha-tab-group-tab
                slot="nav"
                .active=${this._view === view}
                .panel=${view}
              >
                ${this._i18n.localize(
                  `ui.panel.config.automation.trace.tabs.${view}`
                )}
              </ha-tab-group-tab>
            `
          )}
          ${
            this._trace!.blueprint_inputs
              ? html`
                  <ha-tab-group-tab
                    slot="nav"
                    .active=${this._view === "blueprint"}
                    panel="blueprint"
                  >
                    ${this._i18n.localize(
                      `ui.panel.config.automation.trace.tabs.blueprint_config`
                    )}
                  </ha-tab-group-tab>
                `
              : ""
          }
        </ha-tab-group>
        ${
          this._selected === undefined || this._logbookEntries === undefined
            ? nothing
            : this._view === "details"
              ? html`
                  <ha-trace-path-details
                    .narrow=${this.narrow}
                    .trace=${this._trace}
                    .selected=${this._selected}
                    .logbookEntries=${this._logbookEntries}
                    .trackedNodes=${trackedNodes}
                    .renderedNodes=${renderedNodes}
                  ></ha-trace-path-details>
                `
              : this._view === "automation_config"
                ? html`
                    <ha-trace-config .trace=${this._trace}></ha-trace-config>
                  `
                : this._view === "logbook"
                  ? html`
                      <ha-trace-logbook
                        .narrow=${this.narrow}
                        .trace=${this._trace}
                        .logbookEntries=${this._logbookEntries}
                      ></ha-trace-logbook>
                    `
                  : this._view === "blueprint"
                    ? html`
                        <ha-trace-blueprint-config
                          .trace=${this._trace}
                        ></ha-trace-blueprint-config>
                      `
                    : html`
                        <ha-trace-timeline
                          .trace=${this._trace}
                          .logbookEntries=${this._logbookEntries}
                          .selected=${this._selected}
                          @value-changed=${this._timelinePathPicked}
                        ></ha-trace-timeline>
                      `
        }
      </div>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    this._i18n.loadBackendTranslation("triggers");
    this._i18n.loadBackendTranslation("conditions");

    const storedPosition = localStorage?.[STORAGE_KEY_SPLIT_POSITION];
    if (storedPosition) {
      const parsed = parseFloat(storedPosition);
      if (!isNaN(parsed) && parsed > 0 && parsed < 100) {
        this._splitPosition = parsed;
      }
    }

    if (!this.automationId) {
      return;
    }

    const params = new URLSearchParams(location.search);
    this._loadTraces(params.get("run_id") || undefined);
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);

    // Only reset if automationId has changed and we had one before.
    if (changedProps.get("automationId")) {
      this._traces = undefined;
      this._entityId = undefined;
      this._runId = undefined;
      this._selected = undefined;
      this._trace = undefined;
      this._logbookEntries = undefined;
      if (this.automationId) {
        // A link from another trace reuses this page and names the run.
        const params = new URLSearchParams(location.search);
        this._loadTraces(params.get("run_id") || undefined);
      }
    }

    if (changedProps.has("_runId") && this._runId) {
      this._trace = undefined;
      this._logbookEntries = undefined;
      this._loadTrace();
      this._runNavigation.writeRunIdToUrl(this._runId);
    }

    if (
      (changedProps.has("automationId") || changedProps.has("automations")) &&
      this.automationId &&
      !this._entityId
    ) {
      const automation = this.automations.find(
        (entity: AutomationEntity) => entity.attributes.id === this.automationId
      );
      this._entityId = automation?.entity_id;
    }

    if (
      changedProps.has("automationId") ||
      changedProps.has("_entityId") ||
      changedProps.has("_entityRegistry")
    ) {
      this._setRelatedContext();
    }
  }

  private _setRelatedContext() {
    const areaId = this._entityId
      ? this._entityRegistry?.find(
          (entry) => entry.entity_id === this._entityId
        )?.area_id
      : undefined;
    fireRelatedContext(
      this,
      areaId
        ? {
            itemType: "area",
            itemId: areaId,
          }
        : undefined
    );
  }

  private _pickOlderTrace() {
    const curIndex = this._traces!.findIndex((tr) => tr.run_id === this._runId);
    this._pickRun(this._traces![curIndex + 1].run_id);
  }

  private _pickNewerTrace() {
    const curIndex = this._traces!.findIndex((tr) => tr.run_id === this._runId);
    this._pickRun(this._traces![curIndex - 1].run_id);
  }

  private _pickTrace(ev) {
    this._pickRun(ev.detail.value);
  }

  private _pickRun(runId: string) {
    this._runNavigation.cancelLinkRequest();
    this._runId = runId;
    this._selected = undefined;
  }

  private _pickNode(ev) {
    this._selected = ev.detail;
  }

  private _splitRepositioned(ev: HASSDomTargetEvent<HaSplitPanel>) {
    const position = this._isRTL
      ? 100 - ev.target.position
      : ev.target.position;
    // Ignore reposition events caused by applying the current position.
    if (position === this._splitPosition) {
      return;
    }

    this._splitPosition = position;
    this._storeSplitPosition();
  }

  private _storeSplitPosition = debounce(
    () => {
      localStorage[STORAGE_KEY_SPLIT_POSITION] = String(this._splitPosition);
    },
    500,
    false
  );

  private async _refreshTraces() {
    const runId = this._runId;
    // Keep the run of a link that is still loading.
    await this._loadTraces(this._runNavigation.requestedRunId);
    if (runId && runId === this._runId && this._trace?.state === "running") {
      this._loadTrace();
    }
  }

  // Drop the missing run first, so the newest run is shown without the dialog
  // repeating what the alert already said.
  private _refreshAfterMissingTrace() {
    this._traces = undefined;
    this._runId = undefined;
    this._selected = undefined;
    this._loadTraces();
  }

  private async _loadTraces(runId?: string) {
    const request = this._runNavigation.startListRequest(runId);
    const traces = await loadTraces(
      this._api.callWS,
      "automation",
      this.automationId
    );
    if (!this._runNavigation.isLatestListRequest(request)) {
      return;
    }
    this._runNavigation.endListRequest();
    this._traces = traces;
    // Newest will be on top.
    this._traces.reverse();

    if (runId) {
      this._runId = runId;
    }

    // Check if current run ID still exists
    if (
      this._runId &&
      !this._traces.some((trace) => trace.run_id === this._runId)
    ) {
      this._runId = undefined;
      this._selected = undefined;

      // If we came here from a trace passed into the url, clear it.
      if (runId) {
        const params = new URLSearchParams(location.search);
        params.delete("run_id");
        replaceCurrentUrl(`${location.pathname}?${params.toString()}`);
      }

      await showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.automation.trace.trace_no_longer_available"
        ),
      });
      if (!this._runNavigation.isLatestListRequest(request)) {
        return;
      }
    }

    // See if we can set a default runID
    if (!this._runId && this._traces.length > 0) {
      this._runId = this._traces[0].run_id;
    }
  }

  private async _loadTrace() {
    const request = this._runNavigation.startTraceRequest();
    const runId = this._runId!;
    this._traceNotFound = false;
    let trace: AutomationTraceExtended;
    try {
      trace = await loadTrace(
        this._api.callWS,
        "automation",
        this.automationId,
        runId
      );
    } catch (err: unknown) {
      if ((err as { code?: string }).code !== "not_found") {
        throw err;
      }
      if (
        this._runNavigation.isLatestTraceRequest(request) &&
        runId === this._runId
      ) {
        this._traceNotFound = true;
      }
      return;
    }
    const logbookEntries = isComponentLoaded(this._config.config, "logbook")
      ? await getLogbookDataForContext(
          this._api.callWS,
          trace.timestamp.start,
          trace.context.id
        )
      : [];

    // Another run was picked, or the same run loaded again, meanwhile.
    if (
      !this._runNavigation.isLatestTraceRequest(request) ||
      runId !== this._runId
    ) {
      return;
    }
    this._logbookEntries = logbookEntries;
    this._trace = trace;
  }

  private _downloadTrace() {
    const json = JSON.stringify(
      {
        trace: this._trace,
        logbookEntries: this._logbookEntries,
      },
      undefined,
      2
    );
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    fileDownload(
      url,
      `trace ${this._entityId} ${this._trace!.timestamp.start}.json`
    );
  }

  private _importTrace() {
    const traceText = prompt(
      this._i18n.localize(
        "ui.panel.config.automation.trace.enter_downloaded_trace"
      )
    );
    if (!traceText) {
      return;
    }
    window.localStorage.setItem("devTrace", traceText);
    this._loadLocalTrace(traceText);
  }

  private _loadLocalStorageTrace() {
    const devTrace = window.localStorage.getItem("devTrace");
    if (devTrace) {
      this._loadLocalTrace(devTrace);
    }
  }

  private _loadLocalTrace(traceText: string) {
    const traceInfo = JSON.parse(traceText);
    this._trace = traceInfo.trace;
    this._logbookEntries = traceInfo.logbookEntries;
  }

  private _handleTabChanged(ev: CustomEvent) {
    this._view = ev.detail.name as typeof this._view;
  }

  private _timelinePathPicked(ev: CustomEvent) {
    const path = ev.detail.value;
    const nodes = this._traceTree(this._trace!).trackedNodes;
    if (nodes[path]) {
      this._selected = nodes[path];
    }
  }

  private _showInfo() {
    if (!this._entityId) {
      return;
    }
    fireEvent(this, "hass-more-info", { entityId: this._entityId });
  }

  private _navigateToAutomation() {
    if (this._stateObj) {
      navigate(
        `/config/automation/edit/${encodeURIComponent(this._stateObj.attributes.id)}`
      );
    }
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;

    if (!action) {
      return;
    }

    switch (action) {
      case "show_info":
        this._showInfo();
        break;
      case "refresh":
        this._refreshTraces();
        break;
      case "download_trace":
        this._downloadTrace();
        break;
      case "edit_automation":
        this._navigateToAutomation();
        break;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .toolbar {
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: var(--ha-font-size-xl);
          height: var(--header-height);
          padding: 4px;
          font-weight: var(--ha-font-weight-normal);
          color: var(--app-header-text-color, white);
          border-bottom: var(--app-header-border-bottom, none);
          box-sizing: border-box;
        }

        .main {
          flex: 1;
          min-height: 0;
          display: flex;
          overflow: hidden;
        }

        :host([narrow]) .main {
          flex: none;
          height: auto;
          flex-direction: column;
          overflow: visible;
        }

        .container {
          padding: 16px;
        }

        .container ha-alert {
          display: block;
          max-width: var(--ha-content-width-narrow);
          margin: 0 auto;
        }

        ha-split-panel.split {
          flex: 1;
          min-height: 0;
          min-width: 0;
          --ha-split-panel-min: 10%;
          --ha-split-panel-max: 80%;
          --ha-split-panel-divider-hit-area: var(--ha-space-4);
        }

        ha-split-panel.split[dir="rtl"] {
          --ha-split-panel-min: 20%;
          --ha-split-panel-max: 90%;
        }

        .graph {
          background: var(
            --ha-panel-background,
            var(--primary-background-color)
          );
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          min-width: 0;
          min-height: 0;
        }
        hat-script-graph {
          flex: 1;
          min-width: 0;
          min-height: 0;
        }
        :host([narrow]) .graph {
          max-width: 100%;
          overflow: visible;
          height: auto;
        }
        :host([narrow]) hat-script-graph {
          overflow: visible;
          flex: none;
        }
        .info {
          flex: 1;
          min-width: 0;
          min-height: 0;
          overflow-y: auto;
          background: var(--ha-card-background, var(--card-background-color));
        }
        ha-tab-group {
          background: var(
            --ha-panel-toolbar-background,
            var(--ha-panel-background, var(--primary-background-color))
          );
          border-bottom: 1px solid var(--divider-color);
        }
        ha-tab-group-tab::part(base) {
          padding: 2px 16px;
        }
        :host([narrow]) .info {
          overflow: visible;
        }
        .trace-link {
          text-decoration: none;
        }

        ha-trace-picker {
          flex-grow: 1;
          max-width: 500px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-trace": HaAutomationTrace;
  }
}
