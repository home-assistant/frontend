import {
  mdiLock,
  mdiLockOpen,
  mdiLockAlert,
  mdiAlertCircle,
  mdiKeyAlert,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../../common/decorators/transform";
import "../../../../../../components/ha-expansion-panel";
import "../../../../../../components/ha-svg-icon";
import {
  entitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import { haStyle } from "../../../../../../resources/styles";

interface LockEvent {
  event_type: string;
  timestamp: Date;
}

const EVENT_ICONS: Record<string, string> = {
  lock: mdiLock,
  unlock: mdiLockOpen,
  lock_jammed: mdiLockAlert,
  lock_failure: mdiAlertCircle,
  invalid_pin: mdiKeyAlert,
};

const LOCK_STATE_EVENTS: Record<string, string> = {
  locked: "lock",
  unlocked: "unlock",
  jammed: "lock_jammed",
};

@customElement("ha-device-info-matter-lock")
export class HaDeviceInfoMatterLock extends LitElement {
  @property({ attribute: false }) public device!: DeviceRegistryEntry;

  @state() private _lockEntityId?: string;

  @state() private _eventEntityIds: string[] = [];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: HaDeviceInfoMatterLock, states) {
      const picked: HassEntityStates = {};
      if (states && this._lockEntityId) {
        for (const entityId of [this._lockEntityId, ...this._eventEntityIds]) {
          if (states[entityId]) {
            picked[entityId] = states[entityId];
          }
        }
      }
      return preserveUnchangedEntityStatesRecord(this._states, picked);
    },
    watch: ["_lockEntityId", "_eventEntityIds"],
  })
  private _states: HassEntityStates = {};

  public willUpdate(changedProperties: PropertyValues) {
    super.willUpdate(changedProperties);
    if (changedProperties.has("device") || changedProperties.has("_entities")) {
      this._findLockEntity();
    }
  }

  private _findLockEntity(): void {
    if (!this._entities || !this.device) {
      return;
    }

    const entities = Object.values(this._entities);
    const lockEntity = entities.find(
      (entity) =>
        entity.device_id === this.device.id &&
        entity.entity_id.startsWith("lock.")
    );

    this._lockEntityId = lockEntity?.entity_id;

    const eventEntityIds = entities
      .filter(
        (entity) =>
          entity.device_id === this.device.id &&
          entity.entity_id.startsWith("event.")
      )
      .map((entity) => entity.entity_id);
    if (eventEntityIds.join() !== this._eventEntityIds.join()) {
      this._eventEntityIds = eventEntityIds;
    }
  }

  private _events = memoizeOne(
    (
      states: HassEntityStates,
      lockEntityId: string,
      eventEntityIds: string[]
    ): LockEvent[] => {
      const lockState = states[lockEntityId];
      if (!lockState) {
        return [];
      }

      const events: LockEvent[] = [];

      // Add current state as most recent event
      if (LOCK_STATE_EVENTS[lockState.state]) {
        events.push({
          event_type: LOCK_STATE_EVENTS[lockState.state],
          timestamp: new Date(lockState.last_changed),
        });
      }

      for (const entityId of eventEntityIds) {
        const eventState = states[entityId];
        const eventType = eventState?.attributes.event_type as
          string | undefined;
        if (eventType && EVENT_ICONS[eventType]) {
          events.push({
            event_type: eventType,
            timestamp: new Date(eventState.last_changed),
          });
        }
      }

      // Sort by timestamp descending and take the first 10
      return events
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
        .slice(0, 10);
    }
  );

  protected render() {
    if (!this._lockEntityId) {
      return nothing;
    }
    const events = this._events(
      this._states,
      this._lockEntityId,
      this._eventEntityIds
    );

    return html`
      <ha-expansion-panel
        .header=${this._i18n.localize(
          "ui.panel.config.matter.lock.events.title"
        )}
      >
        ${
          events.length === 0
            ? html`<p class="empty">
                ${this._i18n.localize(
                  "ui.panel.config.matter.lock.events.no_events"
                )}
              </p>`
            : html`
                <div class="events-list">
                  ${events.map(
                    (event) => html`
                      <div class="event-row">
                        <ha-svg-icon
                          .path=${EVENT_ICONS[event.event_type] || mdiLock}
                        ></ha-svg-icon>
                        <div class="event-details">
                          <span class="event-description"
                            >${
                              this._i18n.localize(
                                `ui.panel.config.matter.lock.events.types.${event.event_type}` as any
                              ) || event.event_type
                            }</span
                          >
                          <span class="event-time">
                            ${this._formatTime(event.timestamp)}
                          </span>
                        </div>
                      </div>
                    `
                  )}
                </div>
              `
        }
      </ha-expansion-panel>
    `;
  }

  private _formatTime(date: Date): string {
    return date.toLocaleString(this._i18n.locale.language, {
      dateStyle: "short",
      timeStyle: "short",
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        ha-expansion-panel {
          margin: 8px -16px 0;
          --expansion-panel-summary-padding: 0 16px;
          --expansion-panel-content-padding: 0 16px;
          --ha-card-border-radius: var(--ha-border-radius-square);
        }
        .empty {
          text-align: center;
          color: var(--secondary-text-color);
          padding: 16px;
        }
        .events-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 8px 0;
        }
        .event-row {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .event-row ha-svg-icon {
          color: var(--secondary-text-color);
          --mdc-icon-size: 20px;
        }
        .event-details {
          display: flex;
          flex-direction: column;
          flex: 1;
        }
        .event-description {
          font-weight: 500;
        }
        .event-time {
          font-size: 0.875em;
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-device-info-matter-lock": HaDeviceInfoMatterLock;
  }
}
