import type { ContextType } from "@lit/context";
import { mdiClose } from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { deepEqual } from "../../common/util/deep-equal";
import { consume } from "../../common/decorators/consume";
import { deepActiveElement } from "../../common/dom/deep-active-element";
import {
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import { computeDomain } from "../../common/entity/compute_domain";
import { supportsFeature } from "../../common/entity/supports-feature";
import type { LocalizeFunc } from "../../common/translations/localize";
import { apiContext, entitiesContext, statesContext } from "../../data/context";
import { extractApiErrorMessage } from "../../data/hassio/common";
import {
  type MediaPlayerEntity,
  MediaPlayerEntityFeature,
  mediaPlayerJoin,
  mediaPlayerUnjoin,
} from "../../data/media-player";
import { haStyleDialog } from "../../resources/styles";
import "../ha-alert";
import "../ha-button";
import "../ha-dialog-footer";
import "../ha-dialog-header";
import "../ha-dialog";
import "./ha-media-player-toggle";
import type { JoinMediaPlayersDialogParams } from "./show-join-media-players-dialog";

// How long to wait for the group to change after a call before the switches
// go back to the real group. Some integrations return without an error when
// nothing changed.
const MEMBERS_UPDATE_TIMEOUT = 5000;

@customElement("dialog-join-media-players")
class DialogJoinMediaPlayers extends LitElement {
  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: DialogJoinMediaPlayers, states) {
      const mediaPlayers: HassEntityStates = {};
      Object.entries(states ?? {}).forEach(([entityId, stateObj]) => {
        if (computeDomain(entityId) === "media_player") {
          mediaPlayers[entityId] = stateObj;
        }
      });
      return preserveUnchangedEntityStatesRecord(this._states, mediaPlayers);
    },
  })
  private _states: HassEntityStates = {};

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _entityId?: string;

  @state() private _groupMembers!: string[];

  @state() private _selectedEntities!: string[];

  @state() private _submitting?: boolean;

  @state() private _error?: string;

  @state() private _open = false;

  // The opened player is a group player, and can't leave its own group
  @state() private _isGroupPlayer = false;

  // Tells a call's result which opening of the dialog it belongs to
  private _openCount = 0;

  // Counts changes to the group, to tell whether a call changed it
  private _membersVersion = 0;

  private _membersTimeout?: number;

  // The control that had focus before an update. Moving a row drops its focus.
  private _focusedControl?: HTMLElement;

  public showDialog(params: JoinMediaPlayersDialogParams): void {
    this._openCount++;
    this._entityId = params.entityId;
    this._error = undefined;
    this._open = true;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (
      !this._entityId ||
      (!changedProps.has("_entityId") && !changedProps.has("_states"))
    ) {
      return;
    }
    const entityId = this._entityId;
    const stateObj = this._states[entityId] as MediaPlayerEntity | undefined;
    const members = stateObj?.attributes.group_members ?? [];
    // The group with its leader first, or just the opened player when alone.
    // A group player, like Music Assistant's, lists only its members and
    // leads them.
    const groupMembers = members.includes(entityId)
      ? members
      : [entityId, ...members];
    const opened = changedProps.has("_entityId");

    if (!opened && deepEqual(groupMembers, this._groupMembers)) {
      return;
    }
    // Follow confirmed members even while a call runs: its state update can
    // arrive before the call returns, and the selection would go stale.
    this._groupMembers = groupMembers;
    this._selectedEntities = groupMembers;
    this._isGroupPlayer = !members.includes(entityId) && members.length > 0;
    this._membersVersion++;
  }

  protected update(changedProps: PropertyValues) {
    const active = deepActiveElement(this.shadowRoot ?? undefined);
    this._focusedControl = active instanceof HTMLElement ? active : undefined;
    super.update(changedProps);
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    const control = this._focusedControl;
    this._focusedControl = undefined;
    if (
      control?.isConnected &&
      deepActiveElement(this.shadowRoot ?? undefined) !== control
    ) {
      control.focus();
    }
  }

  public closeDialog() {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._open = false;
    this._entityId = undefined;
    this._selectedEntities = [];
    this._groupMembers = [];
    clearTimeout(this._membersTimeout);
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._entityId) {
      return nothing;
    }

    const entityId = this._entityId;
    return html`
      <ha-dialog
        .open=${this._open}
        .accessibleLabel=${this._localize("ui.card.media_player.media_players")}
        flexcontent
        @closed=${this._dialogClosed}
      >
        <ha-dialog-header show-border slot="header">
          <ha-icon-button
            .label=${this._localize("ui.common.close")}
            .path=${mdiClose}
            data-dialog="close"
            slot="navigationIcon"
          ></ha-icon-button>
          <span slot="title"
            >${this._localize("ui.card.media_player.media_players")}</span
          >
          <ha-button
            appearance="plain"
            slot="actionItems"
            @click=${this._selectAll}
          >
            ${this._localize("ui.card.media_player.select_all")}
          </ha-button>
        </ha-dialog-header>
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : nothing
        }
        <div class="content" aria-busy=${this._submitting ? "true" : "false"}>
          ${repeat(
            this._rows(entityId),
            (id) => id,
            (id) =>
              html`<ha-media-player-toggle
                .entityId=${id}
                .checked=${this._selectedEntities.includes(id)}
                .disabled=${this._cannotLeave(id)}
                .leader=${this._isLeader(id)}
                .showVolume=${this._groupMembers.includes(id)}
                @change=${this._handleSelectedChange}
              ></ha-media-player-toggle>`
          )}
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button slot="primaryAction" @click=${this.closeDialog}>
            ${this._localize("ui.common.close")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  // The group first, leader on top, then the players that could join it
  private _rows(entityId: string): string[] {
    const groupMembers = this._groupMembers.filter((id) => this._states[id]);
    return [
      ...groupMembers,
      ...this._mediaPlayerEntities(
        entityId,
        this._entities,
        this._states
      ).filter((id) => !groupMembers.includes(id)),
    ];
  }

  private _isLeader(entityId: string): boolean {
    return this._groupMembers.length > 1 && this._groupMembers[0] === entityId;
  }

  // A player alone has no group to leave, and a group player can't leave
  // the group it leads
  private _cannotLeave(entityId: string): boolean {
    return (
      this._groupMembers[0] === entityId &&
      (this._groupMembers.length === 1 || this._isGroupPlayer)
    );
  }

  private _mediaPlayerEntities = memoizeOne(
    (
      entityId: string,
      entities: ContextType<typeof entitiesContext>,
      states: HassEntityStates
    ): string[] => {
      const currentPlatform = entities?.[entityId]?.platform;

      if (!currentPlatform) {
        return [];
      }

      return Object.values(entities)
        .filter((entity) => {
          if (entity.entity_id === entityId) {
            return false;
          }
          if (computeDomain(entity.entity_id) !== "media_player") {
            return false;
          }
          if (entity.platform !== currentPlatform) {
            return false;
          }
          const stateObj = states[entity.entity_id];
          return (
            !!stateObj &&
            supportsFeature(stateObj, MediaPlayerEntityFeature.GROUPING)
          );
        })
        .map((entity) => entity.entity_id);
    }
  );

  private _selectAll() {
    if (!this._entityId) {
      return;
    }
    this._applySelection([
      ...new Set([
        ...this._selectedEntities,
        ...this._mediaPlayerEntities(
          this._entityId,
          this._entities,
          this._states
        ),
      ]),
    ]);
  }

  private _handleSelectedChange(ev) {
    if (this._submitting) {
      // Switches stay enabled during a call so they keep focus, but only
      // one change is sent at a time
      ev.target.checked = this._selectedEntities.includes(ev.target.entityId);
      return;
    }
    const selectedEntities = this._selectedEntities.filter(
      (entityId) => entityId !== ev.target.entityId
    );
    if (ev.target.checked) {
      selectedEntities.push(ev.target.entityId);
    }
    this._applySelection(selectedEntities);
  }

  private async _applySelection(selectedEntities: string[]): Promise<void> {
    if (!this._entityId || this._submitting) {
      return;
    }

    const previous = this._selectedEntities;
    const hasAdded = selectedEntities.some((id) => !previous.includes(id));
    const removed = previous.filter((id) => !selectedEntities.includes(id));

    this._selectedEntities = selectedEntities;
    this._error = undefined;
    clearTimeout(this._membersTimeout);
    const openCount = this._openCount;
    const membersVersion = this._membersVersion;
    // Stays set if the dialog closes, so a reopened dialog can't send changes
    // while this call is still running.
    this._submitting = true;
    try {
      if (hasAdded) {
        // Join through the group leader and send every member: some
        // integrations form a new group with only the players they receive
        // when the target isn't the leader. A leader that was switched off
        // stays in the group until its state updates, so skip it.
        const leader =
          this._groupMembers.find((id) => previous.includes(id)) ??
          this._entityId;
        await mediaPlayerJoin(
          this._api.callService,
          leader,
          selectedEntities.filter((id) => id !== leader)
        );
      }
      await Promise.all(
        removed.map((id) => mediaPlayerUnjoin(this._api.callService, id))
      );
      if (membersVersion === this._membersVersion) {
        this._membersTimeout = window.setTimeout(() => {
          if (
            openCount === this._openCount &&
            membersVersion === this._membersVersion &&
            !this._submitting
          ) {
            this._selectedEntities = this._groupMembers;
          }
        }, MEMBERS_UPDATE_TIMEOUT);
      }
    } catch (err) {
      this._selectedEntities = this._groupMembers;
      // An error from before the dialog was reopened is about another opening
      if (openCount === this._openCount) {
        this._error = extractApiErrorMessage(err, this._localize);
      }
    }
    this._submitting = false;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        .content {
          display: flex;
          flex-direction: column;
          padding-top: var(--ha-space-6);
          row-gap: var(--ha-space-4);
        }

        ha-dialog-header ha-button {
          margin: 6px;
          display: block;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-join-media-players": DialogJoinMediaPlayers;
  }
}
