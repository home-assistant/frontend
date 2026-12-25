import type { ContextType } from "@lit/context";
import { mdiCog, mdiMicrophone, mdiPlay } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeEntityState } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import { stopPropagation } from "../../common/dom/stop_propagation";
import {
  computeDeviceName,
  computeDeviceNameDisplay,
} from "../../common/entity/compute_device_name";
import "../../components/ha-select";
import type { HaSelectSelectEvent } from "../../components/ha-select";
import "../../components/ha-tts-voice-picker";
import "../../components/input/ha-input";
import type { AssistPipeline } from "../../data/assist_pipeline";
import {
  isConversationEntityPipeline,
  listAssistPipelines,
  updateAssistPipeline,
} from "../../data/assist_pipeline";
import type { AssistSatelliteConfiguration } from "../../data/assist_satellite";
import {
  assistSatelliteAnnounce,
  setWakeWords,
} from "../../data/assist_satellite";
import { fetchCloudStatus } from "../../data/cloud";
import {
  apiContext,
  devicesContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
} from "../../data/context";
import type { DeviceRegistryEntry } from "../../data/device/device_registry";
import { updateDeviceRegistryEntry } from "../../data/device/device_registry";
import type { InputSelectEntity } from "../../data/input_select";
import { setSelectOption } from "../../data/select";
import {
  fetchEntityConfigFlow,
  showEntityConfigFlow,
} from "../config-flow/entity-config-flow";
import { showVoiceAssistantPipelineDetailDialog } from "../../panels/config/voice-assistants/show-dialog-voice-assistant-pipeline-detail";
import type {
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../types";
import { getTranslation } from "../../util/common-translation";
import { AssistantSetupStyles } from "./styles";
import { STEP } from "./voice-assistant-setup-dialog";

@customElement("ha-voice-assistant-setup-step-success")
export class HaVoiceAssistantSetupStepSuccess extends LitElement {
  @property({ attribute: false })
  public assistConfiguration?: AssistSatelliteConfiguration;

  @property({ attribute: false }) public deviceId!: string;

  @property({ attribute: false }) public assistEntityId?: string;

  @state() private _ttsSettings?: any;

  @state() private _error?: string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: (value) => value?.formatEntityState,
  })
  private _formatEntityState!: HomeAssistantFormatters["formatEntityState"];

  @state()
  @consumeEntityState({
    entityIdPath: ["assistConfiguration", "pipeline_entity_id"],
  })
  private _pipelineEntity?: HassEntityState | null;

  @state()
  @consume({
    context: devicesContext,
    subscribe: true,
    transform: function (this: HaVoiceAssistantSetupStepSuccess, devices) {
      return devices?.[this.deviceId];
    },
    watch: ["deviceId"],
  })
  private _device?: DeviceRegistryEntry;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: ContextType<typeof entitiesContext>;

  private _deviceName?: string;

  protected override willUpdate(changedProperties: PropertyValues): void {
    super.willUpdate(changedProperties);

    if (changedProperties.has("assistConfiguration")) {
      this._setTtsSettings();
      return;
    }
    if (changedProperties.has("_pipelineEntity")) {
      const oldState = changedProperties.get("_pipelineEntity") as
        HassEntityState | null | undefined;
      if (oldState && oldState.state !== this._pipelineEntity?.state) {
        this._setTtsSettings();
      }
    }
  }

  protected override render() {
    const pipelineEntity = this._pipelineEntity as
      InputSelectEntity | null | undefined;

    const device = this._device!;

    return html`<div class="content">
        <img
          src="/static/images/voice-assistant/heart.png"
          alt="Casita Home Assistant logo"
        />
        <h1>
          ${this._i18n.localize(
            "ui.panel.config.voice_assistants.satellite_wizard.success.title"
          )}
        </h1>
        <p class="secondary">
          ${this._i18n.localize(
            "ui.panel.config.voice_assistants.satellite_wizard.success.secondary"
          )}
        </p>
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : nothing
        }
        <div class="rows">
          <div class="row">
            <ha-input
              .label=${this._i18n.localize(
                "ui.panel.config.integrations.config_flow.device_name"
              )}
              .placeholder=${computeDeviceNameDisplay(device, this._i18n.localize)}
              .value=${this._deviceName ?? computeDeviceName(device)}
              @change=${this._deviceNameChanged}
            ></ha-input>
          </div>
          ${
            this.assistConfiguration &&
            this.assistConfiguration.available_wake_words.length > 1
              ? html`<div class="row">
                  <ha-select
                    .label=${this._i18n.localize(
                      "ui.panel.config.voice_assistants.assistants.pipeline.detail.form.wake_word_id"
                    )}
                    .value=${this.assistConfiguration.active_wake_words[0]}
                    @selected=${this._wakeWordPicked}
                    .options=${this.assistConfiguration.available_wake_words.map(
                      (wakeword) => ({
                        value: wakeword.id,
                        label: wakeword.wake_word,
                      })
                    )}
                  ></ha-select>
                  <ha-button
                    appearance="plain"
                    size="s"
                    @click=${this._testWakeWord}
                  >
                    <ha-svg-icon
                      slot="start"
                      .path=${mdiMicrophone}
                    ></ha-svg-icon>
                    ${this._i18n.localize(
                      "ui.panel.config.voice_assistants.satellite_wizard.success.test_wakeword"
                    )}
                  </ha-button>
                </div>`
              : nothing
          }
          ${
            pipelineEntity
              ? html`<div class="row">
                  <ha-select
                    .label=${this._i18n.localize(
                      "ui.panel.config.voice_assistants.assistants.pipeline.devices.pipeline"
                    )}
                    @closed=${stopPropagation}
                    .value=${pipelineEntity?.state}
                    @selected=${this._pipelinePicked}
                    .options=${pipelineEntity?.attributes.options.map(
                      (pipeline) => ({
                        value: pipeline,
                        label: this._formatEntityState(
                          pipelineEntity,
                          pipeline
                        ),
                      })
                    )}
                  >
                  </ha-select>
                  <ha-button
                    appearance="plain"
                    size="s"
                    @click=${this._openPipeline}
                  >
                    <ha-svg-icon slot="start" .path=${mdiCog}></ha-svg-icon>
                    ${this._i18n.localize(
                      "ui.panel.config.voice_assistants.satellite_wizard.success.edit_pipeline"
                    )}
                  </ha-button>
                </div>`
              : nothing
          }
          ${
            this._ttsSettings
              ? html`<div class="row">
                  <ha-tts-voice-picker
                    .engineId=${this._ttsSettings.engine}
                    .language=${this._ttsSettings.language}
                    .value=${this._ttsSettings.voice}
                    @value-changed=${this._voicePicked}
                    @closed=${stopPropagation}
                  ></ha-tts-voice-picker>
                  <ha-button
                    appearance="plain"
                    size="s"
                    @click=${this._testTts}
                  >
                    <ha-svg-icon slot="start" .path=${mdiPlay}></ha-svg-icon>
                    ${this._i18n.localize(
                      "ui.panel.config.voice_assistants.satellite_wizard.success.try_tts"
                    )}
                  </ha-button>
                </div>`
              : nothing
          }
        </div>
      </div>
      <div class="footer">
        <ha-button @click=${this._done}
          >${this._i18n.localize(
            "ui.panel.config.voice_assistants.satellite_wizard.success.done"
          )}</ha-button
        >
      </div>`;
  }

  private async _getPipeline(): Promise<
    [AssistPipeline | undefined, string | undefined | null]
  > {
    if (!this.assistConfiguration?.pipeline_entity_id) {
      return [undefined, undefined];
    }

    const pipelineName = this._pipelineEntity?.state;

    const pipelines = await listAssistPipelines(this._api.callWS);

    let pipeline: AssistPipeline | undefined;

    if (pipelineName === "preferred") {
      pipeline = pipelines.pipelines.find(
        (ppln) => ppln.id === pipelines.preferred_pipeline
      );
    } else {
      pipeline = pipelines.pipelines.find((ppln) => ppln.name === pipelineName);
    }
    return [pipeline, pipelines.preferred_pipeline];
  }

  private _deviceNameChanged(ev) {
    this._deviceName = ev.target.value;
  }

  private async _wakeWordPicked(ev: HaSelectSelectEvent) {
    const option = ev.detail.value;
    if (this.assistConfiguration) {
      this.assistConfiguration.active_wake_words = [option];
    }
    await setWakeWords(this._api.callWS, this.assistEntityId!, [option]);
  }

  private _pipelinePicked(ev: HaSelectSelectEvent) {
    const stateObj = this._pipelineEntity as InputSelectEntity;
    const option = ev.detail.value;
    if (
      option === stateObj.state ||
      !stateObj.attributes.options.includes(option)
    ) {
      return;
    }
    setSelectOption(this._api.callService, stateObj.entity_id, option);
  }

  private async _setTtsSettings() {
    const [pipeline] = await this._getPipeline();
    // A conversation entity that handles audio has its own voice
    if (!pipeline || isConversationEntityPipeline(pipeline)) {
      this._ttsSettings = undefined;
      return;
    }
    this._ttsSettings = {
      engine: pipeline.tts_engine,
      voice: pipeline.tts_voice,
      language: pipeline.tts_language,
    };
  }

  private async _voicePicked(ev) {
    const [pipeline] = await this._getPipeline();

    if (!pipeline) {
      return;
    }

    await updateAssistPipeline(this._api.callWS, pipeline.id, {
      ...pipeline,
      tts_voice: ev.detail.value,
    });
  }

  private async _testTts() {
    const [pipeline] = await this._getPipeline();

    if (!pipeline) {
      return;
    }

    if (pipeline.language !== this._i18n.locale.language) {
      try {
        const result = await getTranslation(null, pipeline.language, false);
        this._announce(result.data["ui.dialogs.tts-try.message_example"]);
        return;
      } catch (_e) {
        // ignore fallback to user language
      }
    }

    this._announce(this._i18n.localize("ui.dialogs.tts-try.message_example"));
  }

  private async _announce(message: string) {
    if (!this.assistEntityId) {
      return;
    }
    await assistSatelliteAnnounce(this._api.callService, this.assistEntityId, {
      message,
      preannounce: false,
    });
  }

  private _testWakeWord() {
    fireEvent(this, "next-step", {
      step: STEP.WAKEWORD,
      nextStep: STEP.SUCCESS,
      updateConfig: true,
    });
  }

  private async _openPipeline() {
    const [pipeline] = await this._getPipeline();

    if (!pipeline) {
      return;
    }

    if (isConversationEntityPipeline(pipeline)) {
      // The integration of the entity holds its settings
      const configFlow = await fetchEntityConfigFlow(
        this._api.callWS,
        this._entities,
        pipeline.id
      );
      if (configFlow) {
        showEntityConfigFlow(this, this._api, configFlow);
      }
      return;
    }

    const cloudStatus = await fetchCloudStatus(this._api.callWS);

    showVoiceAssistantPipelineDetailDialog(this, {
      cloudActiveSubscription:
        cloudStatus.logged_in && cloudStatus.active_subscription,
      pipeline,
      updatePipeline: async (values) => {
        await updateAssistPipeline(this._api.callWS, pipeline!.id, values);
      },
      hideWakeWord: true,
    });
  }

  private async _done() {
    if (this._deviceName) {
      try {
        updateDeviceRegistryEntry(this._api.callWS, this.deviceId, {
          name_by_user: this._deviceName,
        });
      } catch (error: any) {
        this._error = this._i18n.localize(
          "ui.panel.config.voice_assistants.satellite_wizard.success.failed_rename",
          { error: error.message || error }
        );
        return;
      }
    }
    fireEvent(this, "closed");
  }

  static styles = [
    AssistantSetupStyles,
    css`
      ha-tts-voice-picker {
        display: block;
      }
      .footer {
        margin-top: 24px;
      }
      .rows {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: var(--ha-space-4) var(--ha-space-1);
        align-items: center;
      }
      .row {
        display: contents;
      }
      .row > :only-child {
        grid-column: 1 / -1;
      }

      ha-select {
        display: block;
        text-align: start;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-voice-assistant-setup-step-success": HaVoiceAssistantSetupStepSuccess;
  }
}
