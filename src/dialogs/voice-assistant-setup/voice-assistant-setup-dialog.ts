import { mdiMenuDown } from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { fireEvent, type HASSDomEvent } from "../../common/dom/fire_event";
import { computeDomain } from "../../common/entity/compute_domain";
import { formatLanguageCode } from "../../common/language/format_language";
import "../../components/chips/ha-assist-chip";
import "../../components/ha-dialog";
import "../../components/ha-dropdown";
import "../../components/ha-icon-button-prev";
import type { HaDropdownSelectEvent } from "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import { getLanguageOptions } from "../../components/ha-language-picker";
import type { AssistSatelliteConfiguration } from "../../data/assist_satellite";
import { fetchAssistSatelliteConfiguration } from "../../data/assist_satellite";
import {
  apiContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import { getLanguageScores } from "../../data/conversation";
import { UNAVAILABLE } from "../../data/entity/entity";
import type { EntityRegistryDisplayEntry } from "../../data/entity/entity_registry";
import { haStyleDialog } from "../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantInternationalization,
  ValueChangedEvent,
} from "../../types";
import type { VoiceAssistantSetupDialogParams } from "./show-voice-assistant-setup-dialog";
import "./voice-assistant-setup-step-area";
import "./voice-assistant-setup-step-change-wake-word";
import "./voice-assistant-setup-step-check";
import "./voice-assistant-setup-step-cloud";
import "./voice-assistant-setup-step-local";
import "./voice-assistant-setup-step-pipeline";
import "./voice-assistant-setup-step-success";
import "./voice-assistant-setup-step-update";
import "./voice-assistant-setup-step-wake-word";

const findDomainEntityId = (
  deviceEntities: EntityRegistryDisplayEntry[] | undefined,
  domain: string
): string | undefined =>
  deviceEntities?.find((ent) => computeDomain(ent.entity_id) === domain)
    ?.entity_id;

export const enum STEP {
  INIT,
  UPDATE,
  CHECK,
  WAKEWORD,
  AREA,
  PIPELINE,
  SUCCESS,
  CLOUD,
  LOCAL,
  CHANGE_WAKEWORD,
}

@customElement("ha-voice-assistant-setup-dialog")
export class HaVoiceAssistantSetupDialog extends LitElement {
  @state() private _params?: VoiceAssistantSetupDialogParams;

  @state() private _open = false;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  @transform<
    HomeAssistant["entities"] | null,
    EntityRegistryDisplayEntry[] | undefined
  >({
    transformer: function (this: HaVoiceAssistantSetupDialog, entities) {
      if (!this._params || !entities) {
        return undefined;
      }
      const deviceId = this._params.deviceId;
      return Object.values(entities).filter(
        (entity) => entity.device_id === deviceId
      );
    },
    watch: ["_open", "_params"],
  })
  private _deviceEntities?: EntityRegistryDisplayEntry[];

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates | null, boolean | undefined>({
    transformer: function (this: HaVoiceAssistantSetupDialog, states) {
      if (!this._open) {
        return this._assistUnavailable;
      }
      const entityId = findDomainEntityId(
        this._deviceEntities,
        "assist_satellite"
      );
      return !!entityId && states?.[entityId]?.state === UNAVAILABLE;
    },
    watch: ["_open", "_params", "_deviceEntities"],
  })
  private _assistUnavailable?: boolean;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _step: STEP = STEP.INIT;

  @state() private _assistConfiguration?: AssistSatelliteConfiguration;

  @state() private _error?: string;

  @state() private _language?: string;

  @state() private _languages: string[] = [];

  @state() private _localOption?: string;

  private _previousSteps: STEP[] = [];

  private _nextStep?: STEP;

  private _startedParams?: VoiceAssistantSetupDialogParams;

  public showDialog(params: VoiceAssistantSetupDialogParams): void {
    this._params = params;
    this._open = true;
  }

  public closeDialog(): void {
    this._open = false;
  }

  protected willUpdate(changedProps: PropertyValues) {
    if (changedProps.has("_step") && this._step === STEP.PIPELINE) {
      this._getLanguages();
    }
  }

  protected updated() {
    if (
      this._params &&
      this._deviceEntities &&
      this._step === STEP.INIT &&
      this._startedParams !== this._params
    ) {
      this._startedParams = this._params;
      this._start(this._params);
    }
  }

  private async _start(params: VoiceAssistantSetupDialogParams) {
    await this._fetchAssistConfiguration();
    if (this._params === params) {
      this._step = STEP.UPDATE;
    }
  }

  private _dialogClosed() {
    this._open = false;
    this._params = undefined;
    this._startedParams = undefined;
    this._assistConfiguration = undefined;
    this._previousSteps = [];
    this._nextStep = undefined;
    this._step = STEP.INIT;
    this._language = undefined;
    this._languages = [];
    this._localOption = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const assistSatelliteEntityId = findDomainEntityId(
      this._deviceEntities,
      "assist_satellite"
    );

    const hideNavigationIcon =
      this._step === STEP.LOCAL ||
      (this._step === STEP.UPDATE && !this._previousSteps.length);

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._i18n.localize(
          "ui.panel.config.voice_assistants.satellite_wizard.title"
        )}
        prevent-scrim-close
        @closed=${this._dialogClosed}
      >
        ${
          hideNavigationIcon
            ? html`<span slot="headerNavigationIcon"></span>`
            : this._previousSteps.length
              ? html`<ha-icon-button-prev
                  slot="headerNavigationIcon"
                  .label=${this._i18n.localize("ui.common.back") ?? "Back"}
                  @click=${this._goToPreviousStep}
                ></ha-icon-button-prev>`
              : nothing
        }
        ${
          this._step === STEP.WAKEWORD || this._step === STEP.AREA
            ? html`<ha-button
                @click=${this._goToNextStep}
                class="skip-btn"
                slot="headerActionItems"
                >${this._i18n.localize(
                  "ui.panel.config.voice_assistants.satellite_wizard.skip"
                )}</ha-button
              >`
            : this._step === STEP.PIPELINE
              ? this._language
                ? html`<ha-dropdown
                    slot="headerActionItems"
                    @wa-select=${this._handlePickLanguage}
                  >
                    <ha-assist-chip
                      .label=${formatLanguageCode(
                        this._language,
                        this._i18n.locale
                      )}
                      slot="trigger"
                    >
                      <ha-svg-icon
                        slot="trailing-icon"
                        .path=${mdiMenuDown}
                      ></ha-svg-icon
                    ></ha-assist-chip>
                    ${getLanguageOptions(
                      this._languages,
                      false,
                      false,
                      this._i18n.locale
                    ).map(
                      (lang) =>
                        html`<ha-dropdown-item
                          .value=${lang.id}
                          .selected=${this._language === lang.id}
                        >
                          ${lang.primary}
                        </ha-dropdown-item>`
                    )}
                  </ha-dropdown>`
                : nothing
              : nothing
        }
        <div
          class="content"
          @next-step=${this._goToNextStep}
          @prev-step=${this._goToPreviousStep}
        >
          ${
            this._step === STEP.UPDATE
              ? html`<ha-voice-assistant-setup-step-update
                  .updateEntityId=${findDomainEntityId(
                    this._deviceEntities,
                    "update"
                  )}
                ></ha-voice-assistant-setup-step-update>`
              : this._error
                ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
                : this._assistUnavailable
                  ? html`<ha-alert alert-type="error"
                      >${this._i18n.localize(
                        "ui.panel.config.voice_assistants.satellite_wizard.not_available"
                      )}</ha-alert
                    >`
                  : this._step === STEP.CHECK
                    ? html`<ha-voice-assistant-setup-step-check
                        .assistEntityId=${assistSatelliteEntityId}
                      ></ha-voice-assistant-setup-step-check>`
                    : this._step === STEP.WAKEWORD
                      ? html`<ha-voice-assistant-setup-step-wake-word
                          .assistConfiguration=${this._assistConfiguration}
                          .assistEntityId=${assistSatelliteEntityId}
                          .deviceEntities=${this._deviceEntities}
                        ></ha-voice-assistant-setup-step-wake-word>`
                      : this._step === STEP.CHANGE_WAKEWORD
                        ? html`
                            <ha-voice-assistant-setup-step-change-wake-word
                              .assistConfiguration=${this._assistConfiguration}
                              .assistEntityId=${assistSatelliteEntityId}
                            ></ha-voice-assistant-setup-step-change-wake-word>
                          `
                        : this._step === STEP.AREA
                          ? html`
                              <ha-voice-assistant-setup-step-area
                                .deviceId=${this._params.deviceId}
                              ></ha-voice-assistant-setup-step-area>
                            `
                          : this._step === STEP.PIPELINE
                            ? html`<ha-voice-assistant-setup-step-pipeline
                                .languages=${this._languages}
                                .language=${this._language}
                                .assistConfiguration=${this._assistConfiguration}
                                .assistEntityId=${assistSatelliteEntityId}
                                @language-changed=${this._languageChanged}
                              ></ha-voice-assistant-setup-step-pipeline>`
                            : this._step === STEP.CLOUD
                              ? html`<ha-voice-assistant-setup-step-cloud></ha-voice-assistant-setup-step-cloud>`
                              : this._step === STEP.LOCAL
                                ? html`<ha-voice-assistant-setup-step-local
                                    .language=${this._language}
                                    .localOption=${this._localOption}
                                    .assistConfiguration=${
                                      this._assistConfiguration
                                    }
                                  ></ha-voice-assistant-setup-step-local>`
                                : this._step === STEP.SUCCESS
                                  ? html`<ha-voice-assistant-setup-step-success
                                      .assistConfiguration=${
                                        this._assistConfiguration
                                      }
                                      .assistEntityId=${assistSatelliteEntityId}
                                      .deviceId=${this._params.deviceId}
                                    ></ha-voice-assistant-setup-step-success>`
                                  : nothing
          }
        </div>
      </ha-dialog>
    `;
  }

  private async _getLanguages() {
    if (this._languages.length) {
      return;
    }

    const scores = await getLanguageScores(this._api.callWS);

    this._languages = Object.entries(scores.languages)
      .filter(
        ([_lang, score]) =>
          score.cloud > 0 || score.full_local > 0 || score.focused_local > 0
      )
      .map(([lang, _score]) => lang);

    this._language =
      scores.preferred_language &&
      this._languages.includes(scores.preferred_language)
        ? scores.preferred_language
        : undefined;
  }

  private async _fetchAssistConfiguration() {
    try {
      this._assistConfiguration = await fetchAssistSatelliteConfiguration(
        this._api.callWS,
        findDomainEntityId(this._deviceEntities, "assist_satellite")!
      );
    } catch (err: any) {
      this._error = err.message;
    }
  }

  private _handlePickLanguage(ev: HaDropdownSelectEvent) {
    this._language = ev.detail.item.value;
  }

  private _languageChanged(ev: ValueChangedEvent<string | undefined>) {
    if (!ev.detail.value) {
      return;
    }
    this._language = ev.detail.value;
  }

  private _goToPreviousStep() {
    if (!this._previousSteps.length) {
      return;
    }
    this._step = this._previousSteps.pop()!;
  }

  private async _goToNextStep(ev?: HASSDomEvent<HASSDomEvents["next-step"]>) {
    if (ev?.detail?.updateConfig) {
      await this._fetchAssistConfiguration();
    }
    if (ev?.detail?.nextStep) {
      this._nextStep = ev.detail.nextStep;
    }
    if (!ev?.detail?.noPrevious) {
      this._previousSteps.push(this._step);
    }
    if (ev?.detail?.step) {
      this._step = ev.detail.step;
      if (ev.detail.step === STEP.LOCAL) {
        this._localOption = ev.detail.option;
      }
    } else if (this._nextStep) {
      this._step = this._nextStep;
      this._nextStep = undefined;
    } else {
      this._step += 1;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        ha-dialog {
          --dialog-content-padding: 0;
        }
        @media all and (max-width: 450px), all and (max-height: 500px) {
          .content {
            height: calc(100vh - 56px);
          }
        }
        .skip-btn {
          margin-top: 6px;
        }
        ha-alert {
          margin: 24px;
          display: block;
        }
        ha-dropdown {
          height: 48px;
          display: flex;
          align-items: center;
          margin-right: 12px;
          margin-inline-end: 12px;
          margin-inline-start: initial;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-voice-assistant-setup-dialog": HaVoiceAssistantSetupDialog;
  }

  interface HASSDomEvents {
    "next-step":
      | {
          step?: STEP;
          updateConfig?: boolean;
          noPrevious?: boolean;
          nextStep?: STEP;
          option?: string;
        }
      | undefined;
    "prev-step": undefined;
    "language-changed": { value: string };
  }
}
