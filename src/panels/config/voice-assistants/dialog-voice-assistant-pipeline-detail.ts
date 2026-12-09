import { mdiDotsVertical } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import "../../../components/ha-button";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-form/ha-form";
import "../../../components/ha-icon-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import type {
  AssistPipeline,
  AssistPipelineMutableParams,
} from "../../../data/assist_pipeline";
import { fetchAssistPipelineLanguages } from "../../../data/assist_pipeline";
import { conversationAgentHandlesAudio } from "../../../data/conversation";
import { haStyleDialog } from "../../../resources/styles";
import type { HomeAssistant } from "../../../types";
import "./assist-pipeline-detail/assist-pipeline-detail-config";
import "./assist-pipeline-detail/assist-pipeline-detail-conversation";
import "./assist-pipeline-detail/assist-pipeline-detail-stt";
import "./assist-pipeline-detail/assist-pipeline-detail-tts";
import "./assist-pipeline-detail/assist-pipeline-detail-wakeword";
import type { VoiceAssistantPipelineDetailsDialogParams } from "./show-dialog-voice-assistant-pipeline-detail";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";

@customElement("dialog-voice-assistant-pipeline-detail")
export class DialogVoiceAssistantPipelineDetail extends DirtyStateProviderMixin<
  Partial<AssistPipeline>
>()(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _params?: VoiceAssistantPipelineDetailsDialogParams;

  @state() private _open = false;

  @state() private _data?: Partial<AssistPipeline>;

  @state() private _hideWakeWord = false;

  @state() private _cloudActive?: boolean;

  @state() private _error?: Record<string, string>;

  @state() private _submitting = false;

  @state() private _supportedLanguages?: string[];

  public showDialog(params: VoiceAssistantPipelineDetailsDialogParams): void {
    this._params = params;
    this._open = true;
    this._error = undefined;
    this._cloudActive = this._params.cloudActiveSubscription;

    if (
      this._params.pipeline &&
      "id" in this._params.pipeline &&
      this._params.pipeline.id
    ) {
      this._data = { ...this._params.pipeline };

      this._hideWakeWord =
        this._params.hideWakeWord || !this._data.wake_word_entity;
      this._initDirtyTracking({ type: "deep" }, this._data);
      // The saved engines may predate the agent's audio support. Clear them,
      // so the dialog matches what it shows and Update can save it.
      if (this._agentHandlesAudio()) {
        this._data = {
          ...this._data,
          stt_engine: null,
          stt_language: null,
          tts_engine: null,
          tts_language: null,
          tts_voice: null,
          wake_word_entity: null,
          wake_word_id: null,
        };
        this._updateDirtyState(this._data);
      }
      return;
    }

    this._hideWakeWord = true;

    let sstDefault: string | undefined;
    let ttsDefault: string | undefined;
    if (this._cloudActive) {
      for (const entity of Object.values(this.hass.entities)) {
        if (entity.platform !== "cloud") {
          continue;
        }
        if (computeDomain(entity.entity_id) === "stt") {
          sstDefault = entity.entity_id;
          if (ttsDefault) {
            break;
          }
        } else if (computeDomain(entity.entity_id) === "tts") {
          ttsDefault = entity.entity_id;
          if (sstDefault) {
            break;
          }
        }
      }
    }
    this._data = {
      ...(this._params.pipeline || {}),
      language:
        this._params.pipeline?.language ||
        (this.hass.config.language || this.hass.locale.language).substring(
          0,
          2
        ),
      stt_engine: this._params.pipeline?.stt_engine || sstDefault,
      tts_engine: this._params.pipeline?.tts_engine || ttsDefault,
    };
    this._initDirtyTracking({ type: "deep" }, this._data);
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    this._data = undefined;
    this._hideWakeWord = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected firstUpdated() {
    this._getSupportedLanguages();
  }

  private async _getSupportedLanguages() {
    const { languages } = await fetchAssistPipelineLanguages(this.hass);
    this._supportedLanguages = languages ?? undefined;
  }

  private _hasWakeWorkEntities = memoizeOne((states: HomeAssistant["states"]) =>
    Object.keys(states).some((entityId) => entityId.startsWith("wake_word."))
  );

  private _agentHandlesAudio(): boolean {
    return conversationAgentHandlesAudio(
      this._data?.conversation_engine
        ? this.hass.states[this._data.conversation_engine]
        : undefined
    );
  }

  protected render() {
    if (!this._params || !this._data) {
      return nothing;
    }

    const agentHandlesAudio = this._agentHandlesAudio();

    const isExistingPipeline =
      this._params.pipeline &&
      "id" in this._params.pipeline &&
      !!this._params.pipeline.id;

    const title =
      isExistingPipeline && this._params.pipeline?.name
        ? this._params.pipeline.name
        : this.hass.localize(
            "ui.panel.config.voice_assistants.assistants.pipeline.detail.add_assistant_title"
          );

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${title}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        ${
          !this._hideWakeWord ||
          this._params.hideWakeWord ||
          agentHandlesAudio ||
          !this._hasWakeWorkEntities(this.hass.states)
            ? nothing
            : html`<ha-dropdown
                slot="headerActionItems"
                @wa-select=${this._handleDropdownSelect}
                placement="bottom-end"
              >
                <ha-icon-button
                  .path=${mdiDotsVertical}
                  .label=${this.hass.localize("ui.common.menu")}
                  slot="trigger"
                ></ha-icon-button>
                <ha-dropdown-item value="show_wake_word">
                  ${this.hass.localize(
                    "ui.panel.config.voice_assistants.assistants.pipeline.detail.add_streaming_wake_word"
                  )}
                </ha-dropdown-item></ha-dropdown
              >`
        }
        <div class="content">
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : nothing
          }
          <assist-pipeline-detail-config
            .hass=${this.hass}
            .data=${this._data}
            .supportedLanguages=${this._supportedLanguages}
            keys="name,language"
            @value-changed=${this._valueChanged}
            ?autofocus=${!isExistingPipeline}
          ></assist-pipeline-detail-config>
          <assist-pipeline-detail-conversation
            .hass=${this.hass}
            .data=${this._data}
            keys="conversation_engine,conversation_language,prefer_local_intents"
            @value-changed=${this._valueChanged}
          ></assist-pipeline-detail-conversation>
          ${
            !this._cloudActive &&
            !agentHandlesAudio &&
            (this._data.tts_engine === "cloud" ||
              this._data.stt_engine === "cloud")
              ? html`
                  <ha-alert alert-type="warning">
                    ${this.hass.localize(
                      "ui.panel.config.voice_assistants.assistants.pipeline.detail.no_cloud_message"
                    )}
                    <ha-button size="s" href="/config/cloud" slot="action">
                      ${this.hass.localize(
                        "ui.panel.config.voice_assistants.assistants.pipeline.detail.no_cloud_action"
                      )}
                    </ha-button>
                  </ha-alert>
                `
              : nothing
          }
          <assist-pipeline-detail-stt
            .hass=${this.hass}
            .data=${this._data}
            keys="stt_engine,stt_language"
            .handledByAgent=${agentHandlesAudio}
            @value-changed=${this._valueChanged}
          ></assist-pipeline-detail-stt>
          <assist-pipeline-detail-tts
            .hass=${this.hass}
            .data=${this._data}
            keys="tts_engine,tts_language,tts_voice"
            .handledByAgent=${agentHandlesAudio}
            @value-changed=${this._valueChanged}
          ></assist-pipeline-detail-tts>
          ${
            this._hideWakeWord || agentHandlesAudio
              ? nothing
              : html`<assist-pipeline-detail-wakeword
                  .hass=${this.hass}
                  .data=${this._data}
                  keys="wake_word_entity,wake_word_id"
                  @value-changed=${this._valueChanged}
                ></assist-pipeline-detail-wakeword>`
          }
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this.hass.localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._updatePipeline}
            .loading=${this._submitting}
            .disabled=${!this.isDirtyState}
          >
            ${
              isExistingPipeline
                ? this.hass.localize(
                    "ui.panel.config.voice_assistants.assistants.pipeline.detail.update_assistant_action"
                  )
                : this.hass.localize(
                    "ui.panel.config.voice_assistants.assistants.pipeline.detail.add_assistant_action"
                  )
            }
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;

    if (action === "show_wake_word") {
      this._hideWakeWord = false;
    }
  }

  private _valueChanged(ev: CustomEvent) {
    this._error = undefined;
    const value = {};
    (ev.currentTarget as any)
      .getAttribute("keys")
      .split(",")
      .forEach((key) => {
        value[key] = ev.detail.value[key];
      });
    this._data = { ...this._data, ...value };
    this._updateDirtyState(this._data);
  }

  private async _updatePipeline() {
    this._submitting = true;
    try {
      const data = this._data!;
      const agentHandlesAudio = this._agentHandlesAudio();
      const values: AssistPipelineMutableParams = {
        name: data.name!,
        language: data.language!,
        conversation_engine: data.conversation_engine!,
        conversation_language: data.conversation_language ?? null,
        prefer_local_intents: data.prefer_local_intents ?? true,
        stt_engine: agentHandlesAudio ? null : (data.stt_engine ?? null),
        stt_language: agentHandlesAudio ? null : (data.stt_language ?? null),
        tts_engine: agentHandlesAudio ? null : (data.tts_engine ?? null),
        tts_language: agentHandlesAudio ? null : (data.tts_language ?? null),
        tts_voice: agentHandlesAudio ? null : (data.tts_voice ?? null),
        // Core runs a streaming wake word only with speech engines
        wake_word_entity: agentHandlesAudio
          ? null
          : (data.wake_word_entity ?? null),
        wake_word_id: agentHandlesAudio ? null : (data.wake_word_id ?? null),
      };
      if (
        this._params!.pipeline &&
        "id" in this._params!.pipeline &&
        !!this._params!.pipeline.id &&
        this._params!.updatePipeline
      ) {
        await this._params!.updatePipeline(values);
      } else if (this._params!.createPipeline) {
        await this._params!.createPipeline(values);
      } else {
        // eslint-disable-next-line no-console
        console.error("No createPipeline function provided");
      }
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: any) {
      this._error = err?.message || "Unknown error";
    } finally {
      this._submitting = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        .content > *:not(:last-child) {
          margin-bottom: 16px;
          display: block;
        }
        ha-alert {
          margin-bottom: 16px;
          display: block;
        }
        a {
          text-decoration: none;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-voice-assistant-pipeline-detail": DialogVoiceAssistantPipelineDetail;
  }
}
