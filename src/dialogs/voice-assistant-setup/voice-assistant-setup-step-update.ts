import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-spinner";
import "../../components/progress/ha-progress-ring";
import { apiContext } from "../../data/context";
import { ON, UNAVAILABLE } from "../../data/entity/entity";
import {
  updateCanInstall,
  type UpdateEntity,
  updateIsInstalling,
  updateUsesProgress,
} from "../../data/update";
import { AssistantSetupStyles } from "./styles";

@customElement("ha-voice-assistant-setup-step-update")
export class HaVoiceAssistantSetupStepUpdate extends LitElement {
  @property({ attribute: false }) public updateEntityId?: string;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consumeEntityState({ entityIdPath: ["updateEntityId"] })
  private _updateEntity?: HassEntityState | null;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _updated = false;

  private _refreshTimeout?: number;

  protected override willUpdate(changedProperties: PropertyValues): void {
    super.willUpdate(changedProperties);

    if (!this.updateEntityId) {
      this._nextStep();
      return;
    }

    if (this.hasUpdated && changedProperties.has("_updateEntity")) {
      const oldState = changedProperties.get("_updateEntity") as
        HassEntityState | null | undefined;
      const newState = this._updateEntity;
      if (
        (oldState?.state === UNAVAILABLE && newState?.state !== UNAVAILABLE) ||
        (oldState?.state !== ON && newState?.state === ON)
      ) {
        // Device is rebooted, let's move on
        this._tryUpdate(false);
        return;
      }
    }

    if (changedProperties.has("updateEntityId")) {
      this._tryUpdate(true);
    }
  }

  protected override render() {
    if (!this.updateEntityId || !this._updateEntity) {
      return nothing;
    }

    const stateObj = this._updateEntity as UpdateEntity;

    const progressIsNumeric = stateObj && updateUsesProgress(stateObj);

    return html`<div class="content">
      <img
        src="/static/images/voice-assistant/update.png"
        alt="Casita Home Assistant loading logo"
      />
      <h1>
        ${
          stateObj &&
          (stateObj.state === "unavailable" || updateIsInstalling(stateObj))
            ? this._localize(
                "ui.panel.config.voice_assistants.satellite_wizard.update.title"
              )
            : this._localize(
                "ui.panel.config.voice_assistants.satellite_wizard.update.checking"
              )
        }
      </h1>
      <p class="secondary">
        ${this._localize(
          "ui.panel.config.voice_assistants.satellite_wizard.update.secondary"
        )}
      </p>
      ${
        progressIsNumeric
          ? html`
              <ha-progress-ring
                .value=${stateObj.attributes.update_percentage as number}
              ></ha-progress-ring>
            `
          : html`<ha-spinner></ha-spinner>`
      }
      <p>
        ${
          stateObj?.state === UNAVAILABLE
            ? "Restarting voice assistant"
            : progressIsNumeric
              ? `Installing ${stateObj.attributes.update_percentage}%`
              : ""
        }
      </p>
    </div>`;
  }

  private async _tryUpdate(refreshUpdate: boolean) {
    clearTimeout(this._refreshTimeout);
    if (!this.updateEntityId) {
      return;
    }
    const updateEntity = this._updateEntity as UpdateEntity | null | undefined;
    if (
      updateEntity &&
      updateEntity.state === ON &&
      updateCanInstall(updateEntity)
    ) {
      this._updated = true;
      await this._api.callService(
        "update",
        "install",
        {},
        { entity_id: updateEntity.entity_id }
      );
    } else if (refreshUpdate) {
      await this._api.callService(
        "homeassistant",
        "update_entity",
        {},
        { entity_id: this.updateEntityId }
      );
      this._refreshTimeout = window.setTimeout(() => {
        this._nextStep();
      }, 10000);
    } else {
      this._nextStep();
    }
  }

  private _nextStep() {
    fireEvent(this, "next-step", {
      noPrevious: true,
      updateConfig: this._updated,
    });
  }

  static styles = [
    AssistantSetupStyles,
    css`
      ha-progress-ring,
      ha-spinner {
        margin-top: 24px;
        margin-bottom: 24px;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-voice-assistant-setup-step-update": HaVoiceAssistantSetupStepUpdate;
  }
}
