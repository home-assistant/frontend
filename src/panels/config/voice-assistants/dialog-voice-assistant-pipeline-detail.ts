import { mdiDotsVertical } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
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
import {
  fetchAssistPipelineLanguages,
  isAssistGreetingValid,
} from "../../../data/assist_pipeline";
import {
  apiContext,
  configContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../data/context";
import { haStyleDialog } from "../../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../../types";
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
  @state() private _params?: VoiceAssistantPipelineDetailsDialogParams;

  @state() private _open = false;

  @state() private _data?: Partial<AssistPipeline>;

  @state() private _hideWakeWord = false;

  @state() private _cloudActive?: boolean;

  @state() private _error?: Record<string, string>;

  @state() private _submitting = false;

  @state() private _supportedLanguages?: string[];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: DialogVoiceAssistantPipelineDetail, states) {
      if (!this._open) {
        return this._hasWakeWordEntities;
      }
      return Object.keys(states ?? {}).some((entityId) =>
        entityId.startsWith("wake_word.")
      );
    },
    watch: ["_open"],
  })
  private _hasWakeWordEntities = false;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: HomeAssistant["entities"];

  @consume({ context: configContext, subscribe: true })
  private _hassConfig?: HomeAssistantConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  public showDialog(params: VoiceAssistantPipelineDetailsDialogParams): void {
    this._params = params;
    this._open = true;
    this._error = undefined;
    this._cloudActive = this._params.cloudActiveSubscription;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    if (changedProps.has("_params") && this._params) {
      this._initData(this._params);
    }
    if (changedProps.has("_open") && this._open && !this._supportedLanguages) {
      this._getSupportedLanguages();
    }
  }

  private _initData(params: VoiceAssistantPipelineDetailsDialogParams) {
    if (params.pipeline && "id" in params.pipeline && params.pipeline.id) {
      this._data = { ...params.pipeline };

      this._hideWakeWord = params.hideWakeWord || !this._data.wake_word_entity;
      this._initDirtyTracking({ type: "deep" }, this._data);
      return;
    }

    this._hideWakeWord = true;

    let sstDefault: string | undefined;
    let ttsDefault: string | undefined;
    if (this._cloudActive) {
      for (const entity of Object.values(this._entities ?? {})) {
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
      ...(params.pipeline || {}),
      language:
        params.pipeline?.language ||
        (
          this._hassConfig?.config.language || this._i18n.locale.language
        ).substring(0, 2),
      stt_engine: params.pipeline?.stt_engine || sstDefault,
      tts_engine: params.pipeline?.tts_engine || ttsDefault,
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

  private async _getSupportedLanguages() {
    const { languages } = await fetchAssistPipelineLanguages(this._api.callWS);
    this._supportedLanguages = languages ?? undefined;
  }

  protected render() {
    if (!this._params || !this._data) {
      return nothing;
    }

    const isExistingPipeline =
      this._params.pipeline &&
      "id" in this._params.pipeline &&
      !!this._params.pipeline.id;

    const title =
      isExistingPipeline && this._params.pipeline?.name
        ? this._params.pipeline.name
        : this._i18n.localize(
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
          !this._hasWakeWordEntities
            ? nothing
            : html`<ha-dropdown
                slot="headerActionItems"
                @wa-select=${this._handleDropdownSelect}
                placement="bottom-end"
              >
                <ha-icon-button
                  .path=${mdiDotsVertical}
                  .label=${this._i18n.localize("ui.common.menu")}
                  slot="trigger"
                ></ha-icon-button>
                <ha-dropdown-item value="show_wake_word">
                  ${this._i18n.localize(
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
            .data=${this._data}
            .supportedLanguages=${this._supportedLanguages}
            keys="name,language,greeting"
            @value-changed=${this._valueChanged}
            ?autofocus=${!isExistingPipeline}
          ></assist-pipeline-detail-config>
          <assist-pipeline-detail-conversation
            .data=${this._data}
            keys="conversation_engine,conversation_language,prefer_local_intents"
            @value-changed=${this._valueChanged}
          ></assist-pipeline-detail-conversation>
          ${
            !this._cloudActive &&
            (this._data.tts_engine === "cloud" ||
              this._data.stt_engine === "cloud")
              ? html`
                  <ha-alert alert-type="warning">
                    ${this._i18n.localize(
                      "ui.panel.config.voice_assistants.assistants.pipeline.detail.no_cloud_message"
                    )}
                    <ha-button size="s" href="/config/cloud" slot="action">
                      ${this._i18n.localize(
                        "ui.panel.config.voice_assistants.assistants.pipeline.detail.no_cloud_action"
                      )}
                    </ha-button>
                  </ha-alert>
                `
              : nothing
          }
          <assist-pipeline-detail-stt
            .data=${this._data}
            keys="stt_engine,stt_language"
            @value-changed=${this._valueChanged}
          ></assist-pipeline-detail-stt>
          <assist-pipeline-detail-tts
            .data=${this._data}
            keys="tts_engine,tts_language,tts_voice"
            @value-changed=${this._valueChanged}
          ></assist-pipeline-detail-tts>
          ${
            this._hideWakeWord
              ? nothing
              : html`<assist-pipeline-detail-wakeword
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
            ${this._i18n.localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._updatePipeline}
            .loading=${this._submitting}
            .disabled=${!this.isDirtyState || !isAssistGreetingValid(this._data?.greeting)}
          >
            ${
              isExistingPipeline
                ? this._i18n.localize(
                    "ui.panel.config.voice_assistants.assistants.pipeline.detail.update_assistant_action"
                  )
                : this._i18n.localize(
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
    if (!isAssistGreetingValid(this._data?.greeting)) {
      return;
    }
    this._submitting = true;
    try {
      const data = this._data!;
      const values: AssistPipelineMutableParams = {
        name: data.name!,
        language: data.language!,
        greeting: data.greeting?.trim() || null,
        conversation_engine: data.conversation_engine!,
        conversation_language: data.conversation_language ?? null,
        prefer_local_intents: data.prefer_local_intents ?? true,
        stt_engine: data.stt_engine ?? null,
        stt_language: data.stt_language ?? null,
        tts_engine: data.tts_engine ?? null,
        tts_language: data.tts_language ?? null,
        tts_voice: data.tts_voice ?? null,
        wake_word_entity: data.wake_word_entity ?? null,
        wake_word_id: data.wake_word_id ?? null,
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
