import { mdiContentCopy, mdiPlayCircleOutline, mdiRobot } from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../../../common/decorators/consume-context-entry";
import { storage } from "../../../../common/decorators/storage";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeStateDomain } from "../../../../common/entity/compute_state_domain";
import { supportsFeature } from "../../../../common/entity/supports-feature";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-language-picker";
import "../../../../components/ha-select";
import type {
  HaSelectOption,
  HaSelectSelectEvent,
} from "../../../../components/ha-select";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-textarea";
import type { HaTextArea } from "../../../../components/ha-textarea";
import "../../../../components/ha-tip";
import "../../../../components/item/ha-list-item-base";
import "../../../../components/list/ha-list-base";
import "../../../../components/voice-assistant-brand-icon";
import { showAutomationEditor } from "../../../../data/automation";
import type { CloudStatusLoggedIn } from "../../../../data/cloud";
import { updateCloudPref } from "../../../../data/cloud";
import type { CloudTTSInfo } from "../../../../data/cloud/tts";
import {
  getCloudTTSInfo,
  getCloudTtsLanguages,
} from "../../../../data/cloud/tts";
import {
  apiContext,
  configContext,
  formattersContext,
  statesContext,
} from "../../../../data/context";
import { MediaPlayerEntityFeature } from "../../../../data/media-player";
import { convertTextToSpeech } from "../../../../data/tts";
import { showAlertDialog } from "../../../../dialogs/generic/show-dialog-box";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../../types";
import { showToast } from "../../../../util/toast";
import { cloudSubpageStyle } from "./cloud-subpage-style";

export const getCloudTtsSupportedVoices = (
  language: string,
  info: CloudTTSInfo | undefined
) => {
  const voices: { voiceId: string; voiceName: string }[] = [];

  if (!info) {
    return voices;
  }

  for (const [curLang, voiceId, voiceName] of info.languages) {
    if (curLang === language) {
      voices.push({ voiceId, voiceName });
    }
  }

  return voices;
};

@customElement("cloud-tts-pref")
export class CloudTTSPref extends LitElement {
  @property({ attribute: false }) public cloudStatus?: CloudStatusLoggedIn;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @state() private savingPreferences = false;

  @state() private ttsInfo?: CloudTTSInfo;

  @state() private _loadingExample = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.user?.name,
  })
  private _userName?: string;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: CloudTTSPref, states) {
      const players: HassEntityStates = {};
      for (const [entityId, stateObj] of Object.entries(states ?? {})) {
        if (
          computeStateDomain(stateObj) === "media_player" &&
          supportsFeature(stateObj, MediaPlayerEntityFeature.PLAY_MEDIA)
        ) {
          players[entityId] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(this._mediaPlayers, players);
    },
  })
  private _mediaPlayers: HassEntityStates = {};

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @query("#message") private _messageInput?: HaTextArea;

  @storage({ key: "cloudTtsTryMessage", state: false, subscribe: false })
  private _message!: string;

  @storage({ key: "cloudTtsTryTarget", state: false, subscribe: false })
  private _target!: string;

  protected render() {
    if (!this.cloudStatus || !this.ttsInfo) {
      return nothing;
    }

    const languages = this.getLanguages(this.ttsInfo);
    const defaultVoice = this.cloudStatus.prefs.tts_default_voice;
    const voices = this.getSupportedVoices(defaultVoice[0], this.ttsInfo);

    const target = this._target || "browser";
    const targetOptions = this._getTargetOptions(
      this._mediaPlayers,
      this._formatEntityName,
      this._localize("ui.panel.config.cloud.account.tts.dialog.target_browser")
    );

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._localize("ui.panel.config.cloud.account.tts.title")}
        back-path="/config/cloud/account"
      >
        <div class="content">
          <ha-card outlined>
            <div class="card-header">
              <voice-assistant-brand-icon
                .voiceAssistantId=${"conversation"}
              ></voice-assistant-brand-icon>
              ${this._localize(
                "ui.panel.config.cloud.account.assist.card_title"
              )}
            </div>
            <div class="card-content">
              <p>
                ${this._localize(
                  "ui.panel.config.cloud.account.assist.description"
                )}
              </p>
            </div>
            <div class="card-actions">
              <ha-button
                appearance="plain"
                href="https://www.home-assistant.io/voice_control/"
                target="_blank"
                rel="noreferrer"
              >
                ${this._localize(
                  "ui.panel.config.cloud.account.assist.link_learn_more"
                )}
              </ha-button>
              <ha-button
                appearance="filled"
                href="/config/voice-assistants/assistants"
              >
                ${this._localize(
                  "ui.panel.config.cloud.account.assist.configure"
                )}
              </ha-button>
            </div>
          </ha-card>
          <ha-card
            outlined
            header=${this._localize(
              "ui.panel.config.cloud.account.tts.card_title"
            )}
          >
            <div class="card-content">
              <ha-list-base>
                <ha-list-item-base>
                  <span slot="headline">
                    ${this._localize(
                      "ui.panel.config.cloud.account.tts.default_language"
                    )}
                  </span>
                  <span slot="supporting-text">
                    ${this._localize(
                      "ui.panel.config.cloud.account.tts.default_language_description"
                    )}
                  </span>
                  <ha-language-picker
                    slot="end"
                    .label=${""}
                    .disabled=${this.savingPreferences}
                    .value=${defaultVoice[0]}
                    .languages=${languages}
                    noClearButton
                    @value-changed=${this._handleLanguageChange}
                  >
                  </ha-language-picker>
                </ha-list-item-base>
                <ha-list-item-base>
                  <span slot="headline">
                    ${this._localize(
                      "ui.panel.config.cloud.account.tts.default_voice"
                    )}
                  </span>
                  <span slot="supporting-text">
                    ${this._localize(
                      "ui.panel.config.cloud.account.tts.default_voice_description"
                    )}
                  </span>
                  <ha-select
                    slot="end"
                    .disabled=${this.savingPreferences}
                    .value=${defaultVoice[1]}
                    @selected=${this._handleVoiceChange}
                    .options=${voices.map((voice) => ({
                      value: voice.voiceId,
                      label: voice.voiceName,
                    }))}
                  >
                  </ha-select>
                </ha-list-item-base>
                <ha-list-item-base>
                  <span slot="headline">
                    ${this._localize(
                      "ui.components.media-browser.tts.selected_voice_id"
                    )}
                  </span>
                  <code slot="supporting-text">${defaultVoice[1]}</code>
                  <ha-icon-button
                    slot="end"
                    .path=${mdiContentCopy}
                    .label=${this._localize(
                      "ui.components.media-browser.tts.copy_voice_id"
                    )}
                    @click=${this._copyVoiceId}
                  ></ha-icon-button>
                </ha-list-item-base>
              </ha-list-base>
              <div class="try-tts">
                <span class="try-heading">
                  ${this._localize(
                    "ui.panel.config.cloud.account.tts.dialog.header"
                  )}
                </span>
                <ha-textarea
                  id="message"
                  resize="auto"
                  .label=${this._localize(
                    "ui.panel.config.cloud.account.tts.dialog.message"
                  )}
                  .value=${
                    this._message ||
                    this._localize(
                      "ui.panel.config.cloud.account.tts.dialog.example_message",
                      { name: this._userName ?? "" }
                    )
                  }
                ></ha-textarea>
                <ha-select
                  id="target"
                  .label=${this._localize(
                    "ui.panel.config.cloud.account.tts.dialog.target"
                  )}
                  .value=${target}
                  @selected=${this._handleTargetChanged}
                  .options=${targetOptions}
                ></ha-select>
                <div class="try-actions">
                  <ha-button
                    appearance="plain"
                    .disabled=${target === "browser"}
                    @click=${this._createAutomation}
                  >
                    <ha-svg-icon slot="start" .path=${mdiRobot}></ha-svg-icon>
                    ${this._localize(
                      "ui.panel.config.cloud.account.tts.dialog.create_automation"
                    )}
                  </ha-button>
                  <ha-button
                    appearance="filled"
                    @click=${this._playExample}
                    .disabled=${this._loadingExample}
                  >
                    <ha-svg-icon
                      slot="start"
                      .path=${mdiPlayCircleOutline}
                    ></ha-svg-icon>
                    ${this._localize(
                      "ui.panel.config.cloud.account.tts.dialog.play"
                    )}
                  </ha-button>
                </div>
              </div>
            </div>
            <div class="card-actions">
              <ha-button
                appearance="plain"
                href="https://support.nabucasa.com/hc/en-us/articles/25619386304541"
                target="_blank"
                rel="noreferrer"
              >
                ${this._localize(
                  "ui.panel.config.cloud.account.tts.link_learn_more"
                )}
              </ha-button>
            </div>
          </ha-card>
          <ha-card
            outlined
            header=${this._localize(
              "ui.panel.config.cloud.account.stt.card_title"
            )}
          >
            <div class="card-content">
              <p>
                ${this._localize(
                  "ui.panel.config.cloud.account.stt.description"
                )}
              </p>
            </div>
            <div class="card-actions">
              <ha-button
                appearance="plain"
                href="https://support.nabucasa.com/hc/en-us/articles/29718084245149"
                target="_blank"
                rel="noreferrer"
              >
                ${this._localize(
                  "ui.panel.config.cloud.account.stt.link_learn_more"
                )}
              </ha-button>
            </div>
          </ha-card>
          <ha-tip>
            ${this._localize("ui.panel.config.cloud.account.tts.tip")}
          </ha-tip>
        </div>
      </hass-subpage>
    `;
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (!this.hasUpdated) {
      getCloudTTSInfo(this._api.callWS).then((info) => {
        this.ttsInfo = info;
      });
    }
    if (changedProps.has("cloudStatus")) {
      this.savingPreferences = false;
    }
  }

  private getLanguages = memoizeOne(getCloudTtsLanguages);

  private getSupportedVoices = memoizeOne(getCloudTtsSupportedVoices);

  private _getTargetOptions = memoizeOne(
    (
      mediaPlayers: HassEntityStates,
      formatEntityName: HomeAssistantFormatters["formatEntityName"],
      browserLabel: string
    ): HaSelectOption[] => [
      { value: "browser", label: browserLabel },
      ...Object.values(mediaPlayers).map((entity) => ({
        value: entity.entity_id,
        label: formatEntityName(entity),
      })),
    ]
  );

  private async _copyVoiceId(ev: Event) {
    ev.preventDefault();
    await copyToClipboard(this.cloudStatus!.prefs.tts_default_voice[1]);
    showToast(this, {
      message: this._localize("ui.common.copied_clipboard"),
    });
  }

  private _handleTargetChanged(ev: HaSelectSelectEvent) {
    this._target = ev.detail.value;
    this.requestUpdate("_target");
  }

  private async _playExample() {
    const message = this._messageInput?.value;
    if (!message) {
      return;
    }
    this._message = message;

    const target = this._target || "browser";
    if (target === "browser") {
      // The audio element must be created + played from a user action (iOS).
      const audio = new Audio();
      audio.play();
      this._playBrowser(message, audio);
    } else {
      this._api.callService("tts", "cloud_say", {
        entity_id: target,
        message,
      });
    }
  }

  private _createAutomation() {
    const message = this._messageInput!.value!;
    this._message = message;
    showAutomationEditor({
      action: [
        {
          service: "tts.cloud_say",
          data: { entity_id: this._target, message },
        },
      ],
    });
  }

  private async _playBrowser(message: string, audio: HTMLAudioElement) {
    this._loadingExample = true;
    const [language, voice] = this.cloudStatus!.prefs.tts_default_voice;

    let url: string;
    try {
      const result = await convertTextToSpeech(this._api.callApi, {
        platform: "cloud",
        message,
        language,
        options: { voice },
      });
      url = result.path;
    } catch (err: any) {
      this._loadingExample = false;
      showAlertDialog(this, {
        text: this._localize(
          "ui.panel.config.cloud.account.tts.unable_load_example",
          { error: err.error || err.body || err }
        ),
        warning: true,
      });
      return;
    }
    audio.src = url;
    audio.addEventListener("canplaythrough", () => {
      audio.play();
    });
    audio.addEventListener("playing", () => {
      this._loadingExample = false;
    });
    audio.addEventListener("error", () => {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.cloud.account.tts.error_playing_audio"
        ),
      });
      this._loadingExample = false;
    });
  }

  private async _handleLanguageChange(ev) {
    if (ev.detail.value === this.cloudStatus!.prefs.tts_default_voice[0]) {
      return;
    }
    this.savingPreferences = true;
    const language = ev.detail.value;

    const curVoice = this.cloudStatus!.prefs.tts_default_voice[1];
    const voices = this.getSupportedVoices(language, this.ttsInfo);
    const newVoice = voices.find((item) => item.voiceId === curVoice)
      ? curVoice
      : voices[0].voiceId;

    try {
      await updateCloudPref(this._api.callWS, {
        tts_default_voice: [language, newVoice],
      });
      fireEvent(this, "ha-refresh-cloud-status");
    } catch (err: any) {
      this.savingPreferences = false;
      // eslint-disable-next-line no-console
      console.error(err);
      showAlertDialog(this, {
        text: `Unable to save default language. ${err}`,
        warning: true,
      });
    }
  }

  private async _handleVoiceChange(ev: HaSelectSelectEvent) {
    const voice = ev.detail.value;
    if (!voice || voice === this.cloudStatus!.prefs.tts_default_voice[1]) {
      return;
    }
    this.savingPreferences = true;
    const language = this.cloudStatus!.prefs.tts_default_voice[0];

    try {
      await updateCloudPref(this._api.callWS, {
        tts_default_voice: [language, voice],
      });
      fireEvent(this, "ha-refresh-cloud-status");
    } catch (err: any) {
      this.savingPreferences = false;
      // eslint-disable-next-line no-console
      console.error(err);
      showAlertDialog(this, {
        text: `Unable to save default voice. ${err}`,
        warning: true,
      });
    }
  }

  static styles = [
    haStyle,
    cloudSubpageStyle,
    css`
      a {
        color: var(--primary-color);
      }
      .card-header {
        display: flex;
        align-items: center;
        gap: var(--ha-space-3);
      }
      .card-content {
        padding-left: 0;
        padding-right: 0;
      }
      .card-content p {
        color: var(--secondary-text-color);
        padding-inline: var(--ha-space-4);
        margin: 0;
      }
      .try-tts {
        padding-inline: var(--ha-space-4);
        margin-top: var(--ha-space-3);
      }
      .try-heading {
        display: block;
        font-weight: var(--ha-font-weight-medium);
        margin-bottom: var(--ha-space-2);
      }
      .try-tts ha-textarea,
      .try-tts ha-select {
        display: block;
        width: 100%;
        margin-bottom: var(--ha-space-2);
      }
      .try-actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--ha-space-2);
        flex-wrap: wrap;
      }
      ha-list-base {
        --ha-row-item-padding-inline: var(--ha-space-4);
      }
      ha-language-picker,
      ha-select {
        min-width: 210px;
      }
      @media all and (max-width: 450px) {
        ha-language-picker,
        ha-select {
          min-width: 160px;
          width: 160px;
        }
      }
      .card-actions {
        display: flex;
        justify-content: space-between;
      }
      ha-tip {
        max-width: 600px;
        margin: 0 auto;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "cloud-tts-pref": CloudTTSPref;
  }
}
