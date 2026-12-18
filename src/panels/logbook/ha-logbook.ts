import type { ContextType } from "@lit/context";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import type { LocalizeFunc } from "../../common/translations/localize";
import { throttle } from "../../common/util/throttle";
import "../../components/ha-spinner";
import { SkeletonLoadingController } from "../../components/skeleton/skeleton-loading-controller";
import {
  apiContext,
  configContext,
  connectionContext,
  entityStatesHubContext,
  formattersContext,
  registriesContext,
} from "../../data/context";
import type { LogbookEntry, LogbookStreamMessage } from "../../data/logbook";
import { subscribeLogbook } from "../../data/logbook";
import type { TraceContexts } from "../../data/trace";
import { loadTraceContexts } from "../../data/trace";
import { fetchUsers } from "../../data/user";
import type { EntityStatesHub } from "../../state/entity-states-hub";
import "./ha-logbook-renderer";
import type { LogbookNameDetail } from "./logbook-entry-model";
import { computeLogbookCauseKey, computeRowCause } from "./logbook-entry-model";

interface LogbookTimePeriod {
  now: Date;
  startTime: Date;
  endTime: Date;
  purgeBeforePythonTime: number | undefined;
}

const findStartOfRecentTime = (now: Date, recentTime: number) =>
  new Date(now.getTime() - recentTime * 1000).getTime() / 1000;

const idsChanged = (oldIds?: string[], newIds?: string[]) => {
  if (oldIds === undefined && newIds === undefined) {
    return false;
  }
  if (!oldIds || !newIds || oldIds.length !== newIds.length) {
    return true;
  }
  const newIdSet = new Set(newIds);
  return oldIds.some((val) => !newIdSet.has(val));
};

/**
 * @slot empty - Shown instead of the default text when there is no activity,
 * for surfaces that can offer a way out (e.g. changing the filters).
 */
@customElement("ha-logbook")
export class HaLogbook extends LitElement {
  @property({ attribute: false }) public time!:
    | { range: [Date, Date] }
    | {
        // Seconds
        recent: number;
      };

  @property({ attribute: false }) public entityIds?: string[];

  @property({ attribute: false }) public deviceIds?: string[];

  @property({ attribute: false }) public stateFilter?: string[];

  /** Keys from `computeLogbookCauseKey` to keep. */
  @property({ attribute: false }) public causeFilter?: string[];

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public virtualize = false;

  @property({ type: Boolean, attribute: "no-icon" }) public noIcon = false;

  @property({ type: Boolean, attribute: "graph-color" }) public graphColor =
    false;

  @property({ type: Boolean, attribute: "show-cause" }) public showCause =
    false;

  // How much naming detail an entity row shows; `none` also hides the name when
  // the surface already implies the subject.
  @property({ type: String, attribute: "name-detail" })
  public nameDetail?: LogbookNameDetail;

  @property({ attribute: "show-more-link", type: Boolean })
  public showMoreLink = true;

  @property({ type: Number, attribute: "max-entries" })
  public maxEntries?: number;

  /**
   * While loading, draw a date line and this many entry rows for a skeleton
   * overlay to read, instead of a spinner. Only for a logbook inside an
   * overlay, such as a card's.
   */
  @property({ type: Number, attribute: "placeholder-rows" })
  public placeholderRows = 0;

  @state() private _logbookEntries?: LogbookEntry[];

  @state() private _traceContexts: TraceContexts = {};

  @state() private _userIdToName: Record<string, string> = {};

  @state() private _systemUserIds = new Set<string>();

  @state() private _personUserIds = new Set<string>();

  @state() private _error?: string;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig?: ContextType<typeof configContext>;

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection!: Connection;

  @consume({ context: entityStatesHubContext, subscribe: true })
  private _hub?: EntityStatesHub;

  @consume({ context: registriesContext, subscribe: true })
  private _registries?: ContextType<typeof registriesContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected readonly _skeletonLoading = new SkeletonLoadingController(
    this,
    () =>
      this._hassConfig?.config !== undefined &&
      isComponentLoaded(this._hassConfig.config, "logbook") &&
      !this._error &&
      this._logbookEntries === undefined
  );

  private _unsubLogbook?: Promise<UnsubscribeFunc>;

  private _liveUpdatesEnabled = true;

  private _pendingStreamMessages: LogbookStreamMessage[] = [];

  private _throttleGetLogbookEntries = throttle(
    () => this._getLogBookData(),
    1000
  );

  private _logbookSubscriptionId = 0;

  private _readyConnection?: Connection;

  public getEntries(): LogbookEntry[] {
    return this._shownEntries() ?? [];
  }

  protected render() {
    if (
      !this._hassConfig?.config ||
      !isComponentLoaded(this._hassConfig.config, "logbook")
    ) {
      return nothing;
    }

    if (this._error) {
      return html`<div class="no-entries">
        ${`${this._localize("ui.components.logbook.retrieval_error")}: ${
          this._error
        }`}
      </div>`;
    }

    const entries = this._shownEntries();

    if (entries === undefined) {
      if (this.placeholderRows > 0) {
        // Shaped like the list that replaces it: a date, then entries
        return html`
          <div class="placeholder">
            <div class="placeholder-date" data-skeleton="text"></div>
            ${Array.from(
              { length: this.placeholderRows },
              () => html`
                <div class="placeholder-entry">
                  <span class="placeholder-dot" data-skeleton="round"></span>
                  <span class="placeholder-message" data-skeleton="text"></span>
                  <span class="placeholder-time" data-skeleton="text"></span>
                </div>
              `
            )}
          </div>
        `;
      }

      return html`
        <div class="progress-wrapper" data-skeleton="block">
          <ha-spinner></ha-spinner>
        </div>
      `;
    }

    if (entries.length === 0) {
      return html`<slot name="empty">
        <div class="no-entries">
          ${this._localize("ui.components.logbook.entries_not_found")}
        </div>
      </slot>`;
    }

    return html`
      <ha-logbook-renderer
        .narrow=${this.narrow}
        .virtualize=${this.virtualize}
        .noIcon=${this.noIcon}
        .graphColor=${this.graphColor}
        .showCause=${this.showCause}
        .nameDetail=${this.nameDetail}
        .entries=${this._limitEntries(entries, this.maxEntries)}
        .traceContexts=${this._traceContexts}
        .userIdToName=${this._userIdToName}
        .systemUserIds=${this._systemUserIds}
        @hass-logbook-live=${this._handleLogbookLive}
      ></ha-logbook-renderer>
    `;
  }

  private _shownEntries(): LogbookEntry[] | undefined {
    return this._filterEntriesByCause(
      this._logbookEntries,
      this.causeFilter,
      this._userIdToName,
      this._systemUserIds,
      this._personUserIds,
      this._hub,
      this._registries,
      this._localize
    );
  }

  private _limitEntries = memoizeOne(
    (entries: LogbookEntry[], maxEntries: number | undefined) =>
      maxEntries ? entries.slice(0, maxEntries) : entries
  );

  private _filterEntriesByCause(
    entries: LogbookEntry[] | undefined,
    causeFilter: string[] | undefined,
    userIdToName: Record<string, string>,
    systemUserIds: Set<string>,
    personUserIds: Set<string>,
    hub: EntityStatesHub | undefined,
    registries: ContextType<typeof registriesContext> | undefined,
    localize: LocalizeFunc
  ): LogbookEntry[] | undefined {
    if (!entries || !causeFilter?.length || !hub || !registries) {
      return entries;
    }
    const causes = new Set(causeFilter);
    return entries.filter((entry) =>
      causes.has(
        computeLogbookCauseKey(
          entry,
          computeRowCause(
            hub.states,
            registries,
            localize,
            entry,
            userIdToName,
            systemUserIds
          ),
          personUserIds
        )
      )
    );
  }

  public async refresh(force = false) {
    if (!force && (this._unsubLogbook || this._logbookEntries === undefined)) {
      return;
    }

    this._throttleGetLogbookEntries.cancel();
    this._updateTraceContexts.cancel();
    this._updateUsers.cancel();
    this._unsubscribe(true);

    this._liveUpdatesEnabled = true;

    if (force) {
      this._getLogBookData();
    } else {
      this._throttleGetLogbookEntries();
    }
  }

  protected willUpdate(changedProps: PropertyValues): void {
    if (changedProps.has("_connection")) {
      this._attachReadyListener();
      if (changedProps.get("_connection")) {
        this._handleConnectionReady();
      }
    }

    let changed = changedProps.has("time");

    for (const key of ["entityIds", "deviceIds", "stateFilter"]) {
      if (!changedProps.has(key)) {
        continue;
      }

      const oldValue = changedProps.get(key) as string[] | undefined;
      const curValue = this[key] as string[] | undefined;

      // If they make the filter more specific we want
      // to change the subscription since it will reduce
      // the overhead on the backend as the event stream
      // can be a firehose for all state events.
      if (idsChanged(oldValue, curValue)) {
        changed = true;
        break;
      }
    }

    if (changed) {
      this.refresh(true);
    } else if (changedProps.has("causeFilter")) {
      // A filter without matches removes the renderer, which is what resumes
      // the live updates paused while scrolled down.
      this._setLiveUpdates(true);
    }
  }

  private _handleLogbookLive(ev: CustomEvent) {
    this._setLiveUpdates(ev.detail.enable);
  }

  private _setLiveUpdates(enable: boolean) {
    if (enable && !this._liveUpdatesEnabled) {
      // Process everything we queued up while we were scrolled down
      this._pendingStreamMessages.forEach((msg) =>
        this._processStreamMessage(msg)
      );
      this._pendingStreamMessages = [];
    }
    this._liveUpdatesEnabled = enable;
  }

  private get _filterAlwaysEmptyResults(): boolean {
    const entityIds = this.entityIds;
    const deviceIds = this.deviceIds;

    // If all specified filters are empty lists, we can return an empty list.
    return (
      Boolean(entityIds || deviceIds) &&
      (!entityIds || entityIds.length === 0) &&
      (!deviceIds || deviceIds.length === 0)
    );
  }

  /**
   * Unsubscribe from a logbook stream since
   * - we are unloading the page
   * - we are about to resubscribe
   * - the entity is not being tracked in the logbook
   *   and will not return results ever
   * - the requested start time is in the future
   *
   * In cases where no events are expected, we set this._logbookEntries
   * to an empty list to show a no results message.
   *
   * @param loading Indicates if the page should be put in a loading state again.
   */
  private _unsubscribe(loading: boolean): void {
    if (this._unsubLogbook) {
      this._unsubLogbook.then((unsub) => unsub());
      this._unsubLogbook = undefined;
      this._pendingStreamMessages = [];
      // The stream keeps sending until the backend confirms the unsubscribe,
      // which only goes out once the subscription is set up. Ignore those
      // messages, else its history is added again to that of the next
      // subscription and every entry shows twice.
      this._logbookSubscriptionId++;
    }
    this._logbookEntries = loading ? undefined : [];
  }

  public connectedCallback() {
    super.connectedCallback();
    this._attachReadyListener();
    if (this.hasUpdated) {
      if (this._filterAlwaysEmptyResults) {
        this._unsubscribe(false);
      } else {
        // Ensure clean state before subscribing
        this._subscribeLogbookPeriod(this._calculateLogbookPeriod());
      }
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._detachReadyListener();
    this._unsubscribe(true);
  }

  private _attachReadyListener(): void {
    if (this._readyConnection === this._connection) {
      return;
    }
    this._detachReadyListener();
    this._connection?.addEventListener("ready", this._handleConnectionReady);
    this._readyConnection = this._connection;
  }

  private _detachReadyListener(): void {
    this._readyConnection?.removeEventListener(
      "ready",
      this._handleConnectionReady
    );
    this._readyConnection = undefined;
  }

  private _handleConnectionReady = () => {
    // The old subscription died with the dropped connection and isn't restored
    // server-side. Drop the stale handle and resubscribe from scratch, else the
    // replayed history would duplicate the entries we already have.
    if (!this._unsubLogbook) {
      return;
    }
    this._unsubLogbook = undefined;
    this._logbookEntries = undefined;
    this._pendingStreamMessages = [];
    this._liveUpdatesEnabled = true;
    this._throttleGetLogbookEntries();
  };

  private _calculateLogbookPeriod() {
    const now = new Date();
    if ("range" in this.time) {
      return {
        now: now,
        startTime: this.time.range[0],
        endTime: this.time.range[1],
        purgeBeforePythonTime: undefined,
      } as LogbookTimePeriod;
    }
    if ("recent" in this.time) {
      const purgeBeforePythonTime = findStartOfRecentTime(
        now,
        this.time.recent
      );
      return {
        now: now,
        startTime: new Date(purgeBeforePythonTime * 1000),
        // end streaming one year from now
        endTime: new Date(now.getTime() + 86400 * 365 * 1000),
        purgeBeforePythonTime: findStartOfRecentTime(now, this.time.recent),
      } as LogbookTimePeriod;
    }
    throw new Error("Unexpected time specified");
  }

  private async _subscribeLogbookPeriod(
    logbookPeriod: LogbookTimePeriod
  ): Promise<void> {
    if (this._unsubLogbook) {
      return;
    }

    try {
      this._logbookSubscriptionId++;

      this._unsubLogbook = subscribeLogbook(
        this._connection,
        (streamMessage, subscriptionId) => {
          if (subscriptionId !== this._logbookSubscriptionId) {
            // Ignore messages from previous subscriptions
            return;
          }
          this._processOrQueueStreamMessage(streamMessage);
        },
        logbookPeriod.startTime.toISOString(),
        logbookPeriod.endTime.toISOString(),
        this._logbookSubscriptionId,
        this.entityIds,
        this.deviceIds
      );
      await this._unsubLogbook;
    } catch (err: any) {
      this._unsubLogbook = undefined;
      this._error = err;
    }
  }

  private async _getLogBookData() {
    this._error = undefined;

    if (this._filterAlwaysEmptyResults) {
      this._unsubscribe(false);
      return;
    }

    const logbookPeriod = this._calculateLogbookPeriod();

    if (logbookPeriod.startTime > logbookPeriod.now) {
      // Time Travel not yet invented
      this._unsubscribe(false);
      return;
    }

    this._updateUsers();
    if (this._hassConfig?.user?.is_admin) {
      this._updateTraceContexts();
    }

    this._subscribeLogbookPeriod(logbookPeriod);
  }

  private _nonExpiredRecords = (purgeBeforePythonTime: number | undefined) =>
    !this._logbookEntries
      ? []
      : purgeBeforePythonTime
        ? this._logbookEntries.filter(
            (entry) => entry.when > purgeBeforePythonTime!
          )
        : this._logbookEntries;

  private _processOrQueueStreamMessage = (
    streamMessage: LogbookStreamMessage
  ) => {
    if (this._liveUpdatesEnabled) {
      this._processStreamMessage(streamMessage);
      return;
    }
    this._pendingStreamMessages.push(streamMessage);
  };

  private _processStreamMessage = (streamMessage: LogbookStreamMessage) => {
    const purgeBeforePythonTime =
      "recent" in this.time
        ? findStartOfRecentTime(new Date(), this.time.recent)
        : undefined;

    let eventsFiltered: LogbookEntry[] | undefined;
    if (this.stateFilter && this.stateFilter.length > 0) {
      eventsFiltered = streamMessage.events.filter(
        (e) => e.state && this.stateFilter?.includes(e.state)
      );
    } else {
      eventsFiltered = [...streamMessage.events];
    }

    // Put newest ones on top. Reverse works in-place so
    // make a copy first.
    const newEntries = eventsFiltered.reverse();
    if (!this._logbookEntries || !this._logbookEntries.length) {
      this._logbookEntries = newEntries;
      return;
    }
    if (!newEntries.length) {
      // Empty messages are still sent to
      // indicate no more historical events
      return;
    }
    const nonExpiredRecords = this._nonExpiredRecords(purgeBeforePythonTime);

    // Entries are sorted in descending order with newest first.
    if (!nonExpiredRecords.length) {
      // We have no records left, so we can just replace the list
      this._logbookEntries = newEntries;
    } else if (
      newEntries[newEntries.length - 1].when > // oldest new entry
      nonExpiredRecords[0].when // newest old entry
    ) {
      // The new records are newer than the old records
      // append the old records to the end of the new records
      this._logbookEntries = newEntries.concat(nonExpiredRecords);
    } else if (
      nonExpiredRecords[nonExpiredRecords.length - 1].when > // oldest old entry
      newEntries[0].when // newest new entry
    ) {
      // The new records are older than the old records
      // append the new records to the end of the old records
      this._logbookEntries = nonExpiredRecords.concat(newEntries);
    } else {
      // The new records are in the middle of the old records
      // so we need to re-sort them
      this._logbookEntries = nonExpiredRecords
        .concat(newEntries)
        .sort((a, b) => b.when - a.when);
    }
  };

  private _updateTraceContexts = throttle(async () => {
    this._traceContexts = await loadTraceContexts(this._api.callWS);
  }, 60000);

  private _updateUsers = throttle(async () => {
    const userIdToName = {};
    const systemUserIds = new Set<string>();
    const personUserIds = new Set<string>();

    // Start loading users
    const userProm =
      this._hassConfig?.user?.is_admin && fetchUsers(this._api.callWS);

    // Process persons
    for (const entity of this._hub?.states.values() ?? []) {
      if (
        entity.attributes.user_id &&
        computeStateDomain(entity) === "person"
      ) {
        userIdToName[entity.attributes.user_id] =
          this._formatters.formatEntityName(entity);
        personUserIds.add(entity.attributes.user_id);
      }
    }

    // Process users
    if (userProm) {
      const users = await userProm;
      for (const user of users) {
        if (!(user.id in userIdToName)) {
          userIdToName[user.id] = user.name;
        }
        if (user.system_generated) {
          systemUserIds.add(user.id);
        }
      }
    }

    this._userIdToName = userIdToName;
    this._systemUserIds = systemUserIds;
    this._personUserIds = personUserIds;
  }, 60000);

  static get styles() {
    return [
      css`
        :host {
          display: block;
        }

        :host([virtualize]) {
          height: 100%;
        }

        .no-entries {
          text-align: center;
          padding: 16px;
          color: var(--secondary-text-color);
        }

        .progress-wrapper {
          display: flex;
          justify-content: center;
          height: 100%;
          align-items: center;
          /* Inset like the entries, for the skeleton a card draws over it */
          margin: 0 var(--ha-space-4);
        }

        /* Sized like the renderer's date heading and list entries */
        .placeholder {
          padding: var(--ha-space-2)
            var(--logbook-horizontal-padding, var(--ha-space-4)) 0;
        }

        .placeholder-date {
          width: 40%;
          height: calc(var(--ha-font-size-m) * var(--ha-line-height-normal));
          margin-bottom: var(--ha-space-2);
        }

        .placeholder-entry {
          display: flex;
          align-items: center;
          gap: var(--ha-space-3);
          height: 40px;
        }

        .placeholder-dot {
          flex: none;
          width: 10px;
          height: 10px;
        }

        .placeholder-message {
          flex: 1;
          max-width: 50%;
          height: var(--ha-font-size-m);
        }

        .placeholder-time {
          flex: none;
          width: 72px;
          height: var(--ha-font-size-s);
          margin-inline-start: auto;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-logbook": HaLogbook;
  }
}
