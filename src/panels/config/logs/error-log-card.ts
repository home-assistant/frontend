import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiArrowCollapseDown,
  mdiCircle,
  mdiDotsVertical,
  mdiDownload,
  mdiFolderTextOutline,
  mdiFormatListNumbered,
  mdiMenuDown,
  mdiRefresh,
  mdiWrap,
  mdiWrapDisabled,
} from "@mdi/js";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import {
  css,
  type CSSResultGroup,
  html,
  LitElement,
  nothing,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { classMap } from "lit/directives/class-map";

import { IntersectionController } from "@lit-labs/observers/intersection-controller.js";
import type { ContextType } from "@lit/context";
import { customElement, property, query, state } from "lit/decorators";
import "../../../components/chips/ha-assist-chip";
import "../../../components/ha-alert";
import "../../../components/ha-ansi-to-html";
import type { HaAnsiToHtml } from "../../../components/ha-ansi-to-html";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/skeleton/ha-skeleton-log";
import {
  fadeInArrival,
  skeletonArrivalStyles,
} from "../../../components/skeleton/skeleton-arrival";

import { getSignedPath } from "../../../data/auth";

import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { atLeastVersion } from "../../../common/config/version";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent, type HASSDomEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { debounce } from "../../../common/util/debounce";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import type { ConnectionStatus } from "../../../data/connection-status";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
} from "../../../data/context";
import {
  downloadIntegrationLog,
  fetchErrorLog,
  getCoreLogFileDownloadUnavailableReason,
  getErrorLogDownloadUrl,
  subscribeIntegrationLog,
} from "../../../data/error_log";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import {
  fetchHassioBoots,
  fetchHassioLogs,
  fetchHassioLogsFollow,
  fetchHassioLogsFollowSkip,
  fetchHassioLogsLegacy,
  getHassioLogDownloadUrl,
} from "../../../data/hassio/supervisor";
import { domainToName } from "../../../data/integration";
import { LogStreamMerger } from "../../../data/log_backlog";
import { formatListWithAnds } from "../../../common/string/format-list";
import { haStyleScrollbar } from "../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantConnection,
} from "../../../types";
import { fileDownload } from "../../../util/file_download";
import { showDownloadLogsDialog } from "./show-dialog-download-logs";

const NUMBER_OF_LINES = 100;
// Matches the live log dialog on the integration page
const INTEGRATION_LOG_LINE_LIMIT = 5000;
// Every subscription gets its lines of a log flush in a message of its own
const INTEGRATION_LOG_MERGE_DELAY = 100;

// Lines shown around each search match, as a failure's cause is often logged
// on the lines next to its summary.
const SEARCH_CONTEXT_LINES = 3;

@customElement("error-log-card")
class ErrorLogCard extends LitElement {
  @property() public filter = "";

  @property() public header?: string;

  @property() public provider?: string;

  @property({ attribute: false }) public integrations?: string[];

  @property({ attribute: "allow-switch", type: Boolean }) public allowSwitch =
    false;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: HomeAssistantConfig;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  @query(".error-log") private _logElement?: HTMLElement;

  @query("#scroll-top-marker") private _scrollTopMarkerElement?: HTMLElement;

  @query("#scroll-bottom-marker")
  private _scrollBottomMarkerElement?: HTMLElement;

  @query("ha-ansi-to-html") private _ansiToHtmlElement?: HaAnsiToHtml;

  @state() private _firstCursor?: string;

  @state() private _scrolledToBottomController =
    new IntersectionController<boolean>(this, {
      callback(this: IntersectionController<boolean>, entries) {
        return entries[0].isIntersecting;
      },
    });

  @state() private _scrolledToTopController =
    new IntersectionController<boolean>(this, {});

  @state() private _newLogsIndicator?: boolean;

  @state() private _error?: string;

  @state() private _logStreamAborter?: AbortController;

  // Responses of an earlier load are ignored once the log source changes
  private _loadId = 0;

  @state() private _streamSupported?: boolean;

  @state() private _loadingState: "loading" | "empty" | "loaded" = "loading";

  @state() private _loadingPrevState?: "loading" | "end" | "loaded";

  // Whether the skeleton showed and the log hasn't arrived since, so it fades
  // in once it takes the skeleton's place, even when the waiting message
  // showed in between
  private _awaitingLog = false;

  private _logArriving = false;

  @state() private _noSearchResults = false;

  @state() private _numberOfLines?: number;

  @state() private _boot = 0;

  @state() private _boots?: number[];

  @state() private _showBootsSelect = false;

  @state() private _wrapLines = true;

  @state() private _integrationLive = false;

  private _integrationUnsubs?: Promise<UnsubscribeFunc>[];

  private _integrationMergeTimeout?: number;

  private _integrationLines: string[] = [];

  protected render(): TemplateResult {
    const integrationLog = this._isIntegrationLog();

    const streaming = integrationLog
      ? this._integrationLive
      : this._streamSupported &&
        this.provider &&
        isComponentLoaded(this._config.config, "hassio") &&
        this._loadingState !== "loading";

    const hasBoots =
      !integrationLog && this._streamSupported && Array.isArray(this._boots);

    const localize = this._localize;
    const logFileDownloadUnavailableReason =
      !integrationLog && (!this.provider || this.provider === "core")
        ? getCoreLogFileDownloadUnavailableReason(this._config.config)
        : undefined;

    return html`
      <div class="error-log-intro">
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : nothing
        }
        <ha-card outlined>
          <div class="header">
            <h1 class="card-header">
              ${this.header || localize("ui.panel.config.logs.show_full_logs")}
            </h1>
            <div class="action-buttons">
              ${
                hasBoots && this._showBootsSelect
                  ? html`
                      <ha-dropdown @wa-select=${this._handleOverflowAction}>
                        <ha-assist-chip
                          slot="trigger"
                          .title=${localize(
                            "ui.panel.config.logs.haos_boots_title"
                          )}
                          .label=${
                            this._boot === 0
                              ? localize("ui.panel.config.logs.current")
                              : this._boot === -1
                                ? localize("ui.panel.config.logs.previous")
                                : localize(
                                    "ui.panel.config.logs.startups_ago",
                                    {
                                      boot: this._boot * -1,
                                    }
                                  )
                          }
                        >
                          <ha-svg-icon
                            slot="trailing-icon"
                            .path=${mdiMenuDown}
                          ></ha-svg-icon
                        ></ha-assist-chip>

                        ${this._boots!.map(
                          (boot) => html`
                            <ha-dropdown-item
                              .value=${`boot_${boot}`}
                              .selected=${boot === this._boot}
                            >
                              ${
                                boot === 0
                                  ? localize("ui.panel.config.logs.current")
                                  : boot === -1
                                    ? localize("ui.panel.config.logs.previous")
                                    : localize(
                                        "ui.panel.config.logs.startups_ago",
                                        { boot: boot * -1 }
                                      )
                              }
                            </ha-dropdown-item>
                            ${
                              boot === 0
                                ? html`<wa-divider></wa-divider>`
                                : nothing
                            }
                          `
                        )}
                      </ha-dropdown>
                    `
                  : nothing
              }
              ${
                logFileDownloadUnavailableReason
                  ? nothing
                  : html`<ha-icon-button
                      .path=${mdiDownload}
                      @click=${this._downloadLogs}
                      .label=${localize("ui.panel.config.logs.download_logs")}
                    ></ha-icon-button>`
              }
              <ha-icon-button
                .path=${this._wrapLines ? mdiWrapDisabled : mdiWrap}
                @click=${this._toggleLineWrap}
                .label=${localize(
                  `ui.panel.config.logs.${this._wrapLines ? "full_width" : "wrap_lines"}`
                )}
              ></ha-icon-button>
              ${
                !streaming || this._error
                  ? html`<ha-icon-button
                      .path=${mdiRefresh}
                      @click=${this._handleRefresh}
                      .label=${localize("ui.common.refresh")}
                    ></ha-icon-button>`
                  : nothing
              }
              ${
                (this.allowSwitch && this.provider === "core") || hasBoots
                  ? html`
                      <ha-dropdown @wa-select=${this._handleOverflowAction}>
                        <ha-icon-button
                          slot="trigger"
                          .path=${mdiDotsVertical}
                          .label=${localize("ui.common.menu")}
                        ></ha-icon-button>
                        ${
                          this.allowSwitch && this.provider === "core"
                            ? html`<ha-dropdown-item value="switch-log-view">
                                <ha-svg-icon
                                  slot="icon"
                                  .path=${mdiFolderTextOutline}
                                ></ha-svg-icon>
                                ${this._localize(
                                  "ui.panel.config.logs.show_condensed_logs"
                                )}
                              </ha-dropdown-item>`
                            : nothing
                        }
                        ${
                          hasBoots
                            ? html`<ha-dropdown-item value="toggle-boots">
                                <ha-svg-icon
                                  slot="icon"
                                  .path=${mdiFormatListNumbered}
                                ></ha-svg-icon>
                                ${localize(
                                  `ui.panel.config.logs.${this._showBootsSelect ? "hide" : "show"}_haos_boots`
                                )}
                              </ha-dropdown-item>`
                            : nothing
                        }
                      </ha-dropdown>
                    `
                  : nothing
              }
            </div>
          </div>
          <div class="card-content error-log ha-scrollbar">
            <div id="scroll-top-marker"></div>
            ${
              this._loadingPrevState === "loading"
                ? html`<ha-skeleton-log
                    lines="3"
                    .label=${localize("ui.panel.config.logs.loading_log")}
                  ></ha-skeleton-log>`
                : nothing
            }
            ${
              logFileDownloadUnavailableReason
                ? html`<ha-alert alert-type="warning">
                    ${localize(
                      `ui.panel.config.logs.log_file_disabled.${logFileDownloadUnavailableReason}`
                    )}
                  </ha-alert>`
                : this._loadingState === "loading"
                  ? // Lines kept while reconnecting stay visible, unless the search hides them all
                    this._ansiToHtmlElement?.hasLines &&
                    !(this.filter && this._noSearchResults)
                    ? nothing
                    : html`<ha-skeleton-log
                        .label=${localize("ui.panel.config.logs.loading_log")}
                      ></ha-skeleton-log>`
                  : this._loadingState === "empty"
                    ? html`<div class="arriving">
                        ${
                          integrationLog
                            ? localize(
                                "ui.panel.config.logs.integration_log_waiting",
                                {
                                  integration: formatListWithAnds(
                                    this._i18n.locale,
                                    this.integrations!.map((domain) =>
                                      domainToName(this._localize, domain)
                                    )
                                  ),
                                }
                              )
                            : localize("ui.panel.config.logs.no_errors")
                        }
                      </div>`
                    : nothing
            }
            ${
              this._loadingState === "loaded" &&
              this.filter &&
              this._noSearchResults
                ? html`<div>
                    ${localize("ui.panel.config.logs.no_issues_search", {
                      term: this.filter,
                    })}
                  </div>`
                : nothing
            }
            <ha-ansi-to-html
              ?wrap-disabled=${!this._wrapLines}
              .contextLines=${SEARCH_CONTEXT_LINES}
              .expandLabel=${this._expandLabel}
            ></ha-ansi-to-html>
            <div id="scroll-bottom-marker"></div>
          </div>
          <ha-button
            class="new-logs-indicator ${classMap({
              visible:
                (this._newLogsIndicator &&
                  !this._scrolledToBottomController.value) ||
                false,
            })}"
            size="s"
            appearance="filled"
            @click=${this._scrollToBottom}
          >
            <ha-svg-icon
              .path=${mdiArrowCollapseDown}
              slot="start"
            ></ha-svg-icon>
            ${localize("ui.panel.config.logs.scroll_down_button")}
            <ha-svg-icon .path=${mdiArrowCollapseDown} slot="end"></ha-svg-icon>
          </ha-button>
          ${
            streaming && this._boot === 0 && !this._error
              ? html`<div class="live-indicator">
                  <ha-svg-icon path=${mdiCircle}></ha-svg-icon>
                  ${localize("ui.panel.config.logs.live")}
                </div>`
              : nothing
          }
        </ha-card>
      </div>
    `;
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (!this.hasUpdated) {
      this._streamSupported = atLeastVersion(
        this._config.config.version,
        2024,
        11
      );

      // just needs to be loaded once, because only the host endpoints provide boots information
      this._loadBoots();

      window.addEventListener(
        "connection-status",
        this._handleConnectionStatus
      );

      this._i18n.loadFragmentTranslation("config");
    }

    if (changedProps.has("provider") || changedProps.has("integrations")) {
      this._boot = 0;
      this._loadLogs();
    }

    // As render decides: lines kept while reconnecting show instead
    const showSkeleton =
      this._loadingState === "loading" &&
      !(
        this._ansiToHtmlElement?.hasLines &&
        !(this.filter && this._noSearchResults)
      );

    if (showSkeleton) {
      this._awaitingLog = true;
    }

    this._logArriving =
      this._awaitingLog && !showSkeleton && this._loadingState === "loaded";

    if (this._loadingState === "loaded") {
      this._awaitingLog = false;
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    this._scrolledToBottomController.observe(this._scrollBottomMarkerElement!);

    this._scrolledToTopController.callback = this._handleTopScroll;
    this._scrolledToTopController.observe(this._scrollTopMarkerElement!);
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);

    if (this._logArriving && this._ansiToHtmlElement) {
      this._logArriving = false;
      fadeInArrival(this._ansiToHtmlElement);
    }

    if (this._newLogsIndicator && this._scrolledToBottomController.value) {
      this._newLogsIndicator = false;
    }

    if (
      changedProps.has("filter") ||
      (changedProps.has("_loadingState") &&
        this._loadingState === "loaded" &&
        this.filter)
    ) {
      this._debounceSearch();
    } else if (changedProps.has("_localize") && this.filter) {
      // The hidden lines buttons are built outside Lit, so relabel them.
      this._ansiToHtmlElement?.filterLines(this.filter);
    }

    if (
      changedProps.has("_loadingState") &&
      this._loadingState === "loaded" &&
      this._scrolledToTopController.value &&
      this._firstCursor &&
      !this._loadingPrevState
    ) {
      this._loadMoreLogs();
    }
  }

  connectedCallback() {
    super.connectedCallback();
    // The settings panel is kept while away, the log stopped when it was
    // detached
    if (this.hasUpdated) {
      window.addEventListener(
        "connection-status",
        this._handleConnectionStatus
      );
      this._loadLogs();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();

    if (this._logStreamAborter) {
      this._logStreamAborter.abort();
    }

    this._unsubscribeIntegrationLog();

    window.removeEventListener(
      "connection-status",
      this._handleConnectionStatus
    );
  }

  private async _downloadLogs(): Promise<void> {
    if (this._isIntegrationLog()) {
      downloadIntegrationLog(
        this.integrations!.join("_"),
        this._integrationLines
      );
      return;
    }

    if (
      (!this.provider || this.provider === "core") &&
      getCoreLogFileDownloadUnavailableReason(this._config.config)
    ) {
      return;
    }

    if (this._streamSupported && this.provider) {
      showDownloadLogsDialog(this, {
        header: this.header,
        provider: this.provider,
        defaultLineCount: this._numberOfLines,
        boot: this._boot,
      });
    } else {
      const timeString = new Date().toISOString().replace(/:/g, "-");
      const downloadUrl =
        this.provider && this.provider !== "core"
          ? getHassioLogDownloadUrl(this.provider)
          : getErrorLogDownloadUrl(this._config.config);
      const logFileName =
        this.provider && this.provider !== "core"
          ? `${this.provider}_${timeString}.log`
          : `home-assistant_${timeString}.log`;

      const signedUrl = await getSignedPath(this._api.callWS, downloadUrl);
      fileDownload(signedUrl.path, logFileName);
    }
  }

  private async _loadLogs(retry = false): Promise<void> {
    const loadId = ++this._loadId;
    this._error = undefined;
    this._loadingState = "loading";
    this._numberOfLines = retry ? (this._numberOfLines ?? 0) : 0;

    if (!retry) {
      this._loadingPrevState = undefined;
      this._firstCursor = undefined;
      this._ansiToHtmlElement?.clear();
    }

    this._unsubscribeIntegrationLog();

    if (this._isIntegrationLog()) {
      if (this._logStreamAborter) {
        this._logStreamAborter.abort();
        this._logStreamAborter = undefined;
      }
      this._subscribeIntegrationLog();
      return;
    }

    if (
      (!this.provider || this.provider === "core") &&
      getCoreLogFileDownloadUnavailableReason(this._config.config)
    ) {
      this._loadingState = "loaded";
      return;
    }

    const streamLogs =
      this._streamSupported &&
      isComponentLoaded(this._config.config, "hassio") &&
      this.provider;

    try {
      if (this._logStreamAborter) {
        this._logStreamAborter.abort();
        this._logStreamAborter = undefined;
      }

      if (streamLogs) {
        this._logStreamAborter = new AbortController();

        if (!retry) {
          // check if there are any logs at all
          const testResponse = await fetchHassioLogs(
            this._api,
            this.provider!,
            `entries=:-1:`,
            this._boot
          );
          const testLogs = await testResponse.text();
          if (loadId !== this._loadId) {
            return;
          }
          if (!testLogs.trim()) {
            this._loadingState = "empty";
          }
        }

        let response: Response;

        if (retry && this._firstCursor) {
          response = await fetchHassioLogsFollowSkip(
            this._api,
            this.provider!,
            this._logStreamAborter.signal,
            this._firstCursor,
            this._numberOfLines,
            NUMBER_OF_LINES,
            this._boot
          );
        } else {
          response = await fetchHassioLogsFollow(
            this._api,
            this.provider!,
            this._logStreamAborter.signal,
            NUMBER_OF_LINES,
            this._boot
          );
        }

        if (loadId !== this._loadId) {
          return;
        }

        if (response.headers.has("X-First-Cursor")) {
          this._firstCursor = response.headers.get("X-First-Cursor")!;
        }

        if (!response.body) {
          throw new Error("No stream body found");
        }

        this._loadingState = "empty";

        let tempLogLine = "";

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let done = false;

        while (!done) {
          // eslint-disable-next-line no-await-in-loop
          const { value, done: readerDone } = await reader.read();
          done = readerDone;

          if (value) {
            const chunk = decoder.decode(value, { stream: !done });
            const scrolledToBottom = this._scrolledToBottomController.value;
            const lines = `${tempLogLine}${chunk}`
              .split("\n")
              .filter((line) => line.trim() !== "");

            // handle edge case where the last line is not complete
            if (chunk.endsWith("\n")) {
              tempLogLine = "";
            } else {
              tempLogLine = lines.splice(-1, 1)[0];
            }

            if (lines.length) {
              const hadLines = this._ansiToHtmlElement?.hasLines;
              this._ansiToHtmlElement?.parseLinesToColoredPre(lines);
              this._numberOfLines += lines.length;

              // A stream's first lines take the place of what showed while it
              // opened, so they fade in as they're written. Later chunks, and
              // lines kept through a reconnect, show as they are.
              if (!hadLines && this._ansiToHtmlElement) {
                fadeInArrival(this._ansiToHtmlElement);
                // Faded in here, so not again once the state says loaded
                this._awaitingLog = false;
              }

              if (this._loadingState === "empty") {
                // delay to avoid loading older logs immediately
                setTimeout(() => {
                  this._loadingState = "loaded";
                }, 100);
              }
            }

            if (scrolledToBottom && this._logElement) {
              this._scrollToBottom();
            } else {
              this._newLogsIndicator = true;
            }

            // first chunk loads successfully, reset retry param
            retry = false;
          }
        }
      } else {
        // fallback to old method
        this._streamSupported = false;
        let logs = "";

        if (isComponentLoaded(this._config.config, "hassio") && this.provider) {
          logs = await fetchHassioLogsLegacy(this._api, this.provider);
        } else {
          logs = await fetchErrorLog(this._api);
        }

        if (loadId !== this._loadId) {
          return;
        }

        if (logs) {
          this._ansiToHtmlElement?.parseTextToColoredPre(logs);
          this._loadingState = "loaded";
          this._scrollToBottom();
        }
      }
    } catch (err: any) {
      if (err.name === "AbortError" || loadId !== this._loadId) {
        return;
      }

      // The stream can fail if the connection is lost or firefox service worker intercept the connection
      if (!retry && streamLogs) {
        this._loadLogs(true);
        return;
      }

      this._error = this._localize("ui.panel.config.logs.failed_get_logs", {
        provider: this.provider,
        error: extractApiErrorMessage(err),
      });
    }
  }

  private _isIntegrationLog(): boolean {
    return (
      !!this.integrations?.length &&
      (!this.provider || this.provider === "core")
    );
  }

  private _subscribeIntegrationLog() {
    // The backlog is sent again on every subscription
    this._integrationLines = [];
    this._ansiToHtmlElement?.clear();
    // Show the skeleton again now the retained lines are gone
    this.requestUpdate();

    // Each subscription starts with the integration's backlog, which are
    // merged in time order with the lines sent meanwhile once all arrived.
    // After that every flush of the log sends a batch to each subscription,
    // so the batches of a flush are merged too.
    const integrations = this.integrations!;
    const merger = new LogStreamMerger(
      integrations.length,
      INTEGRATION_LOG_LINE_LIMIT
    );
    const batches: string[][] = integrations.map(() => []);
    const backlogReceived = integrations.map(() => false);

    const addBatches = () => {
      this._integrationMergeTimeout = undefined;
      if (this._integrationUnsubs !== unsubs) {
        return;
      }
      const lines = merger.merge(batches);
      for (const batch of batches) {
        batch.length = 0;
      }
      this._addIntegrationLines(lines);
    };

    const unsubs = integrations.map((integration, index) =>
      subscribeIntegrationLog(
        this._connection.connection,
        integration,
        (lines) => {
          if (this._integrationUnsubs !== unsubs) {
            return;
          }
          batches[index].push(...lines);
          backlogReceived[index] = true;
          if (
            backlogReceived.every(Boolean) &&
            this._integrationMergeTimeout === undefined
          ) {
            this._integrationMergeTimeout = window.setTimeout(
              addBatches,
              INTEGRATION_LOG_MERGE_DELAY
            );
          }
        }
      )
    );
    this._integrationUnsubs = unsubs;
    Promise.all(unsubs).then(
      () => {
        if (this._integrationUnsubs !== unsubs) {
          return;
        }
        this._integrationLive = true;
        if (this._loadingState === "loading") {
          this._loadingState = "empty";
        }
      },
      () => {
        if (this._integrationUnsubs !== unsubs) {
          return;
        }
        this._unsubscribeIntegrationLog();
        this._loadingState = "loaded";
        this._error = this._localize(
          "ui.panel.config.logs.integration_log_unsupported"
        );
      }
    );
  }

  private _unsubscribeIntegrationLog() {
    this._integrationUnsubs?.forEach((unsub) =>
      unsub.then((unsubscribe) => unsubscribe()).catch(() => undefined)
    );
    this._integrationUnsubs = undefined;
    clearTimeout(this._integrationMergeTimeout);
    this._integrationMergeTimeout = undefined;
    this._integrationLive = false;
  }

  private _addIntegrationLines(lines: string[]) {
    const newLines = lines.flatMap((line) => line.split("\n"));
    if (!newLines.length) {
      return;
    }
    const scrolledToBottom = this._scrolledToBottomController.value;
    this._integrationLines.push(...newLines);
    this._integrationLines.splice(
      0,
      this._integrationLines.length - INTEGRATION_LOG_LINE_LIMIT
    );
    this._ansiToHtmlElement?.parseLinesToColoredPre(newLines);
    this._ansiToHtmlElement?.trimLines(INTEGRATION_LOG_LINE_LIMIT);
    if (this.filter) {
      this._noSearchResults = !this._ansiToHtmlElement?.filterLines(
        this.filter
      );
    }
    this._loadingState = "loaded";

    if (scrolledToBottom) {
      this._scrollToBottom();
    } else {
      this._newLogsIndicator = true;
    }
  }

  private _debounceSearch = debounce(() => {
    this._noSearchResults = !this._ansiToHtmlElement?.filterLines(this.filter);

    if (!this.filter) {
      this._scrollToBottom();
    }
  }, 150);

  private _expandLabel = (count: number) =>
    this._localize("ui.panel.config.logs.show_hidden_lines", { count });

  private _debounceScrollToBottom = debounce(() => {
    this._logElement!.scrollTop = this._logElement!.scrollHeight;
  }, 300);

  private _scrollToBottom(): void {
    if (this._logElement) {
      this._newLogsIndicator = false;
      if (this.provider !== "core") {
        this._logElement!.scrollTo(0, this._logElement!.scrollHeight);
      } else {
        this._debounceScrollToBottom();
      }
    }
  }

  private _handleConnectionStatus = (ev: HASSDomEvent<ConnectionStatus>) => {
    if (ev.detail === "disconnected" && this._logStreamAborter) {
      this._logStreamAborter.abort();
      this._loadingState = "loading";
    }
    if (ev.detail === "disconnected" && this._integrationUnsubs) {
      // The subscriptions ended with the connection
      this._integrationUnsubs = undefined;
      this._integrationLive = false;
      this._loadingState = "loading";
    }
    if (ev.detail === "connected") {
      this._loadLogs(true);
    }
  };

  private async _loadMoreLogs() {
    if (
      !this._firstCursor ||
      this._loadingPrevState === "loading" ||
      this._loadingState !== "loaded" ||
      !this._logElement ||
      !this.provider
    ) {
      return;
    }
    const scrolledToBottom = this._scrolledToBottomController.value;
    const scrollPositionFromBottom =
      this._logElement.scrollHeight - this._logElement.scrollTop;
    this._loadingPrevState = "loading";
    const loadId = this._loadId;
    const response = await fetchHassioLogs(
      this._api,
      this.provider,
      `entries=${this._firstCursor}:-100:100`,
      this._boot
    );
    if (loadId !== this._loadId) {
      return;
    }

    if (response.headers.has("X-First-Cursor")) {
      if (this._firstCursor === response.headers.get("X-First-Cursor")!) {
        this._loadingPrevState = "end";
        return;
      }
      this._firstCursor = response.headers.get("X-First-Cursor")!;
    }

    const body = await response.text();
    if (loadId !== this._loadId) {
      return;
    }

    if (body) {
      const lines = body
        .split("\n")
        .filter((line) => line.trim() !== "")
        .reverse();

      this._ansiToHtmlElement?.parseLinesToColoredPre(lines, true);
      this._numberOfLines! += lines.length;
      this._loadingPrevState = "loaded";
    } else {
      this._loadingPrevState = "end";
    }

    if (scrolledToBottom) {
      this._scrollToBottom();
    } else if (this._loadingPrevState !== "end" && this._logElement) {
      window.requestAnimationFrame(() => {
        this._logElement!.scrollTop =
          this._logElement!.scrollHeight - scrollPositionFromBottom;
      });
    }
  }

  private _handleTopScroll = (entries) => {
    const isVisible = entries[0].isIntersecting;
    if (
      this._firstCursor &&
      isVisible &&
      this._loadingState === "loaded" &&
      (!this._loadingPrevState || this._loadingPrevState === "loaded") &&
      !this.filter
    ) {
      this._loadMoreLogs();
    }
    return isVisible;
  };

  private async _loadBoots() {
    if (
      this._streamSupported &&
      isComponentLoaded(this._config.config, "hassio")
    ) {
      try {
        const { data } = await fetchHassioBoots(this._api);
        const boots = Object.keys(data.boots)
          .map(Number)
          .sort((a, b) => b - a);

        // only show boots select when there are more than one boot
        if (boots.length > 1) {
          this._boots = boots;
        }
      } catch (err: any) {
        // eslint-disable-next-line no-console
        console.error(err);
      }
    }
  }

  private _toggleLineWrap() {
    this._wrapLines = !this._wrapLines;
  }

  private _handleRefresh() {
    this._loadLogs();
  }

  private _handleOverflowAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail.item.value;

    if (!action) {
      return;
    }

    if (action.startsWith("boot_")) {
      this._setBoot(Number(action.substring(5)));
      return;
    }

    switch (action) {
      case "switch-log-view":
        // @ts-ignore
        fireEvent(this, "switch-log-view");
        break;
      case "toggle-boots":
        this._showBootsSelect = !this._showBootsSelect;
        break;
    }
  }

  private _setBoot(boot: number) {
    this._boot = boot;
    this._loadLogs();
  }

  static styles: CSSResultGroup = css`
    ${haStyleScrollbar}
    ${skeletonArrivalStyles}

    :host {
      direction: var(--direction);
    }
    .error-log-intro {
      text-align: center;
      margin: var(--error-log-card-margin, 16px);
    }

    ha-card {
      padding-top: 8px;
      position: relative;
    }

    ha-card.hidden {
      display: none;
    }

    ha-card .action-buttons {
      display: flex;
      align-items: center;
      height: 100%;
    }

    .header {
      display: flex;
      justify-content: space-between;
      padding: 0 16px;
    }

    .card-header {
      color: var(--ha-card-header-color, var(--primary-text-color));
      font-family: var(--ha-card-header-font-family, inherit);
      font-size: var(--ha-card-header-font-size, var(--ha-font-size-2xl));
      letter-spacing: -0.012em;
      line-height: var(--ha-line-height-expanded);
      display: block;
      margin-block-start: 0px;
      font-weight: var(--ha-font-weight-normal);
      white-space: nowrap;
      max-width: calc(100% - 150px);
      overflow: hidden;
      text-overflow: ellipsis;
    }

    ha-icon-button {
      float: right;
    }

    .card-content {
      margin-top: -8px;
    }

    .error-log {
      position: relative;
      font-family: var(--ha-font-family-code);
      clear: both;
      text-align: start;
      padding-top: 16px;
      padding-bottom: 16px;
      overflow: auto;
      min-height: var(--error-log-card-height, calc(100vh - 255px));
      max-height: var(--error-log-card-height, calc(100vh - 255px));
      border-top: 1px solid var(--divider-color);
      direction: ltr;
    }

    .error-log > div {
      overflow: auto;
      overflow-wrap: break-word;
    }

    ha-skeleton-log {
      --ha-skeleton-log-padding: var(--ha-space-4);
    }

    ha-skeleton-log[lines] {
      --ha-skeleton-log-padding: var(--ha-space-2) 0;
    }

    .error-log > div:hover {
      background-color: var(--secondary-background-color);
    }

    .new-logs-indicator {
      overflow: hidden;
      position: absolute;
      bottom: 4px;
      left: 4px;
      height: 0;
      transition: height 0.4s ease-out;
    }

    .new-logs-indicator.visible {
      height: 32px;
    }

    .error {
      color: var(--error-color);
    }

    .warning {
      color: var(--warning-color);
    }

    ha-assist-chip {
      --ha-assist-chip-container-shape: 10px;
      --ha-assist-chip-trailing-space: 8px;
    }

    @keyframes breathe {
      from {
        opacity: 0.8;
      }
      to {
        opacity: 0;
      }
    }

    .live-indicator {
      position: absolute;
      bottom: 0;
      inset-inline-end: 16px;
      border-top-right-radius: 8px;
      border-top-left-radius: 8px;
      background-color: var(--primary-color);
      color: var(--text-primary-color);
      padding: 4px 8px;
      opacity: 0.8;
    }
    .live-indicator ha-svg-icon {
      animation: breathe 1s cubic-bezier(0.5, 0, 1, 1) infinite alternate;
      height: 14px;
      width: 14px;
    }

    .download-link {
      color: var(--text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "error-log-card": ErrorLogCard;
  }
}
