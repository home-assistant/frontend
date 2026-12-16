import { mdiTuneVertical } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import type { HassEntityState } from "home-assistant-js-websocket";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-icon-button";
import "../../../components/ha-dialog";
import { formattersContext } from "../../../data/context";
import { showMoreInfoDialog } from "../../../dialogs/more-info/show-ha-more-info-dialog";
import { haStyle, haStyleDialog } from "../../../resources/styles";
import type { HomeAssistantFormatters } from "../../../types";
import "./entity-voice-settings";
import type { VoiceSettingsDialogParams } from "./show-dialog-voice-settings";

@customElement("dialog-voice-settings")
class DialogVoiceSettings extends LitElement {
  @state() private _params?: VoiceSettingsDialogParams;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consumeEntityState({ entityIdPath: ["_params", "entityId"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state() private _open = false;

  public showDialog(params: VoiceSettingsDialogParams): void {
    this._params = params;
    this._open = true;
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _viewMoreInfo(): void {
    showMoreInfoDialog(this, {
      entityId: this._params!.entityId,
    });
    this.closeDialog();
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const title =
      (this._stateObj && this._formatEntityName(this._stateObj)) ||
      this._localize("ui.panel.config.entities.picker.unnamed_entity");

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${title}
        @closed=${this._dialogClosed}
      >
        <ha-icon-button
          slot="headerActionItems"
          .label=${this._localize("ui.dialogs.voice-settings.view_entity")}
          .path=${mdiTuneVertical}
          @click=${this._viewMoreInfo}
        ></ha-icon-button>
        <div>
          <entity-voice-settings
            .entityId=${this._params.entityId}
            .entry=${this._params.extEntityReg}
            .exposed=${this._params.exposed}
            @entity-entry-updated=${this._entityEntryUpdated}
            @exposed-entities-changed=${this._exposedEntitiesChanged}
          ></entity-voice-settings>
        </div>
      </ha-dialog>
    `;
  }

  private _entityEntryUpdated(ev: CustomEvent) {
    this._params!.extEntityReg = ev.detail;
    this._params!.entityEntryUpdated?.(ev.detail);
  }

  private _exposedEntitiesChanged() {
    this._params!.exposedEntitiesChanged?.();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-dialog {
          --dialog-content-padding: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-voice-settings": DialogVoiceSettings;
  }
}
