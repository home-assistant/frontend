import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiBug,
  mdiCommentProcessingOutline,
  mdiContentDuplicate,
  mdiDotsVertical,
  mdiHelpCircleOutline,
  mdiPlus,
  mdiRecord,
  mdiStar,
  mdiTrashCan,
} from "@mdi/js";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import type { HASSDomTargetEvent } from "../../../common/dom/fire_event";
import { stopPropagation } from "../../../common/dom/stop_propagation";
import { computeDomain } from "../../../common/entity/compute_domain";
import { formatLanguageCode } from "../../../common/language/format_language";
import { navigate } from "../../../common/navigate";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/item/ha-list-item-button";
import "../../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../../components/item/ha-list-item-switch";
import "../../../components/list/ha-list-base";
import "../../../components/voice-assistant-brand-icon";
import type {
  AssistDebugRecording,
  AssistPipeline,
} from "../../../data/assist_pipeline";
import {
  createAssistPipeline,
  deleteAssistPipeline,
  getAssistDebugRecording,
  isConversationEntityPipeline,
  listAssistPipelines,
  setAssistDebugRecording,
  setAssistPipelinePreferred,
  updateAssistPipeline,
} from "../../../data/assist_pipeline";
import type { CloudStatus } from "../../../data/cloud";
import {
  apiContext,
  configContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type { ExposeEntitySettings } from "../../../data/expose";
import {
  getExposeNewEntities,
  setExposeNewEntities,
} from "../../../data/expose";
import { domainToName } from "../../../data/integration";
import {
  fetchEntityConfigFlow,
  showEntityConfigFlow,
} from "../../../dialogs/config-flow/entity-config-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import { showVoiceCommandDialog } from "../../../dialogs/voice-command-dialog/show-ha-voice-command-dialog";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import { showVoiceAssistantPipelineDetailDialog } from "./show-dialog-voice-assistant-pipeline-detail";

const DEBUG_RECORDING_MINUTES = 30;

interface AssistPrefCounts {
  exposed: number;
  satellites: number;
}

@customElement("assist-pref")
export class AssistPref extends LitElement {
  @property({ attribute: false }) public exposedEntities?: Record<
    string,
    ExposeEntitySettings
  >;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @state() private _pipelines: AssistPipeline[] = [];

  @state() private _preferred: string | null = null;

  @state() private _debugRecording?: AssistDebugRecording;

  private _recordingExpiryTimer?: number;

  @state() private _exposeNew?: boolean;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: HomeAssistant["entities"];

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: AssistPref, states) {
      const exposed =
        this.exposedEntities && states
          ? Object.entries(this.exposedEntities).filter(
              ([entityId, expose]) => expose.conversation && entityId in states
            ).length
          : 0;
      const satellites = states
        ? this._satelliteEntityIds(this._entities).filter(
            (entityId) =>
              states[entityId] && states[entityId].state !== UNAVAILABLE
          ).length
        : 0;
      return this._counts?.exposed === exposed &&
        this._counts.satellites === satellites
        ? this._counts
        : { exposed, satellites };
    },
    watch: ["exposedEntities"],
  })
  private _counts?: AssistPrefCounts;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _satelliteEntityIds = memoizeOne(
    (entities?: HomeAssistant["entities"]) =>
      Object.keys(entities ?? {}).filter(
        (entityId) => computeDomain(entityId) === "assist_satellite"
      )
  );

  protected willUpdate() {
    if (!this.hasUpdated) {
      getExposeNewEntities(this._api.callWS, "conversation").then((value) => {
        this._exposeNew = value.expose_new;
      });
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    listAssistPipelines(this._api.callWS).then((pipelines) => {
      this._pipelines = pipelines.pipelines;
      this._preferred = pipelines.preferred_pipeline;
      if (pipelines.pipelines.some(isConversationEntityPipeline)) {
        // A conversation entity shows the name of its integration
        this._i18n.loadBackendTranslation("title");
      }
    });

    getAssistDebugRecording(this._api.callWS).then((recording) => {
      this._setDebugRecording(recording);
    });
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this._recordingExpiryTimer);
  }

  private _isRecording(pipelineId: string): boolean {
    if (!this._debugRecording) {
      return false;
    }
    const expires = this._debugRecording.pipelines[pipelineId];
    return (
      this._debugRecording.configured_in_yaml ||
      (expires !== undefined && Date.parse(expires) > Date.now())
    );
  }

  private _setDebugRecording(recording: AssistDebugRecording) {
    this._debugRecording = recording;
    this._scheduleRecordingRerender();
  }

  private _scheduleRecordingRerender() {
    window.clearTimeout(this._recordingExpiryTimer);
    const next = Object.values(this._debugRecording?.pipelines ?? {})
      .map((expires) => Date.parse(expires))
      .filter((expires) => expires > Date.now())
      .sort((a, b) => a - b)[0];
    if (next === undefined) {
      return;
    }
    // Rerender when the earliest recording stops
    this._recordingExpiryTimer = window.setTimeout(
      () => {
        this.requestUpdate();
        this._scheduleRecordingRerender();
      },
      next - Date.now() + 1000
    );
  }

  private async _toggleRecording(pipelineId: string) {
    try {
      this._setDebugRecording(
        await setAssistDebugRecording(
          this._api.callWS,
          pipelineId,
          !this._isRecording(pipelineId),
          DEBUG_RECORDING_MINUTES
        )
      );
    } catch {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.voice_assistants.assistants.pipeline.recording.error"
        ),
      });
    }
  }

  protected render() {
    return html`
      <ha-card outlined>
        <h1 class="card-header">
          <voice-assistant-brand-icon .voiceAssistantId=${"conversation"}>
          </voice-assistant-brand-icon
          >Assist
        </h1>
        <div class="header-actions">
          <ha-icon-button
            .label=${this._i18n.localize(
              "ui.panel.config.voice_assistants.assistants.pipeline.link_learn_how_it_works"
            )}
            .path=${mdiHelpCircleOutline}
            href=${documentationUrlForVersion(
              this._hassConfig.config.version,
              "/docs/assist/"
            )}
            target="_blank"
            rel="noreferrer noopener"
            class="icon-link"
          ></ha-icon-button>
        </div>
        <ha-list-base>
          ${this._pipelines.map(
            (pipeline) => html`
              <ha-list-item-button
                .id=${pipeline.id}
                @click=${this._editPipeline}
              >
                <span slot="headline">
                  ${pipeline.name}
                  ${
                    this._preferred === pipeline.id
                      ? html`<ha-svg-icon .path=${mdiStar}></ha-svg-icon>`
                      : ""
                  }
                  ${
                    this._isRecording(pipeline.id)
                      ? html`<ha-svg-icon
                          class="recording"
                          .path=${mdiRecord}
                          title=${this._i18n.localize(
                            "ui.panel.config.voice_assistants.assistants.pipeline.recording.active"
                          )}
                        ></ha-svg-icon>`
                      : nothing
                  }
                </span>
                <span slot="supporting-text">
                  ${
                    isConversationEntityPipeline(pipeline)
                      ? this._integrationName(pipeline.id)
                      : formatLanguageCode(pipeline.language, this._i18n.locale)
                  }
                </span>
                <ha-dropdown
                  slot="end"
                  placement="bottom-end"
                  @click=${stopPropagation}
                  @keydown=${this._handleDropdownKeydown}
                  @wa-select=${this._handlePipelineMenuAction}
                >
                  <ha-icon-button
                    slot="trigger"
                    .label=${this._i18n.localize(
                      "ui.panel.lovelace.editor.menu.open"
                    )}
                    .path=${mdiDotsVertical}
                  ></ha-icon-button>
                  <ha-dropdown-item value="talk" .data=${pipeline.id}>
                    ${this._i18n.localize(
                      "ui.panel.config.voice_assistants.assistants.pipeline.start_conversation"
                    )}
                    <ha-svg-icon
                      slot="icon"
                      .path=${mdiCommentProcessingOutline}
                    ></ha-svg-icon>
                  </ha-dropdown-item>
                  ${
                    isConversationEntityPipeline(pipeline)
                      ? nothing
                      : html`<ha-dropdown-item
                          value="set-preferred"
                          .data=${pipeline.id}
                          .disabled=${this._preferred === pipeline.id}
                        >
                          ${this._i18n.localize(
                            "ui.panel.config.voice_assistants.assistants.pipeline.detail.set_as_preferred"
                          )}
                          <ha-svg-icon
                            slot="icon"
                            .path=${mdiStar}
                          ></ha-svg-icon>
                        </ha-dropdown-item>`
                  }
                  <ha-dropdown-item value="debug" .data=${pipeline.id}>
                    ${this._i18n.localize(
                      "ui.panel.config.voice_assistants.assistants.pipeline.detail.debug"
                    )}
                    <ha-svg-icon slot="icon" .path=${mdiBug}></ha-svg-icon>
                  </ha-dropdown-item>
                  <ha-dropdown-item
                    value="recording"
                    .data=${pipeline.id}
                    .disabled=${
                      !this._debugRecording ||
                      this._debugRecording.configured_in_yaml
                    }
                  >
                    ${
                      this._isRecording(pipeline.id)
                        ? this._i18n.localize(
                            "ui.panel.config.voice_assistants.assistants.pipeline.recording.stop"
                          )
                        : this._i18n.localize(
                            "ui.panel.config.voice_assistants.assistants.pipeline.recording.start",
                            { minutes: DEBUG_RECORDING_MINUTES }
                          )
                    }
                    <ha-svg-icon slot="icon" .path=${mdiRecord}></ha-svg-icon>
                  </ha-dropdown-item>
                  ${
                    isConversationEntityPipeline(pipeline)
                      ? nothing
                      : html`<ha-dropdown-item
                            value="duplicate"
                            .data=${pipeline.id}
                          >
                            ${this._i18n.localize("ui.common.duplicate")}
                            <ha-svg-icon
                              slot="icon"
                              .path=${mdiContentDuplicate}
                            ></ha-svg-icon>
                          </ha-dropdown-item>
                          <wa-divider></wa-divider>
                          <ha-dropdown-item
                            variant="danger"
                            value="delete"
                            .data=${pipeline.id}
                          >
                            ${this._i18n.localize("ui.common.delete")}
                            <ha-svg-icon
                              slot="icon"
                              .path=${mdiTrashCan}
                            ></ha-svg-icon>
                          </ha-dropdown-item>`
                  }
                </ha-dropdown>
              </ha-list-item-button>
            `
          )}
        </ha-list-base>
        <ha-button
          appearance="filled"
          @click=${this._addPipeline}
          class="add"
          size="s"
        >
          ${this._i18n.localize(
            "ui.panel.config.voice_assistants.assistants.pipeline.add_assistant"
          )}
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
        </ha-button>
        <ha-list-item-switch
          wrap-headline
          wrap-supporting-text
          .checked=${this._exposeNew}
          .disabled=${this._exposeNew === undefined}
          @change=${this._exposeNewToggleChanged}
        >
          <span slot="headline"
            >${this._i18n.localize(
              "ui.panel.config.voice_assistants.expose.expose_new_entities"
            )}</span
          >
          <span slot="supporting-text"
            >${this._i18n.localize(
              "ui.panel.config.voice_assistants.expose.expose_new_entities_info"
            )}</span
          >
        </ha-list-item-switch>
        <div class="card-actions">
          <ha-button
            appearance="plain"
            href="/config/voice-assistants/expose?assistants=conversation&historyBack"
          >
            ${this._i18n.localize(
              "ui.panel.config.voice_assistants.assistants.pipeline.exposed_entities",
              {
                number: this._counts?.exposed ?? 0,
              }
            )}
          </ha-button>
          ${
            this._counts?.satellites
              ? html`
                  <ha-button
                    appearance="plain"
                    href="/config/voice-assistants/assist/devices"
                  >
                    ${this._i18n.localize(
                      "ui.panel.config.voice_assistants.assistants.pipeline.assist_devices",
                      { number: this._counts.satellites }
                    )}
                  </ha-button>
                `
              : ""
          }
        </div>
      </ha-card>
    `;
  }

  private async _exposeNewToggleChanged(
    ev: HASSDomTargetEvent<HaListItemSwitch>
  ) {
    const toggle = ev.target;
    if (this._exposeNew === undefined || this._exposeNew === toggle.checked) {
      return;
    }
    try {
      await setExposeNewEntities(
        this._api.callWS,
        "conversation",
        toggle.checked
      );
    } catch (_err: any) {
      toggle.checked = !toggle.checked;
    }
  }

  private _handlePipelineMenuAction(ev: HaDropdownSelectEvent) {
    const value = ev.detail.item.value;
    const id = (ev.detail.item as any).data as string;
    switch (value) {
      case "talk":
        this._talkWithPipeline(id);
        break;
      case "set-preferred":
        this._setPreferredPipeline(id);
        break;
      case "debug":
        this._debugPipeline(id);
        break;
      case "recording":
        this._toggleRecording(id);
        break;
      case "duplicate":
        this._duplicatePipeline(id);
        break;
      case "delete":
        this._deletePipeline(id);
        break;
    }
  }

  private _talkWithPipeline(id: string) {
    showVoiceCommandDialog(this, this._hassConfig.auth.external, {
      pipeline_id: id,
    });
  }

  private async _setPreferredPipeline(id: string) {
    await setAssistPipelinePreferred(this._api.callWS, id);
    this._preferred = id;
  }

  private async _debugPipeline(id: string) {
    navigate(`/config/voice-assistants/debug/${id}`);
  }

  private async _duplicatePipeline(id: string) {
    const pipeline = this._pipelines.find((res) => res.id === id);
    if (!pipeline) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.voice_assistants.assistants.pipeline.duplicate.error_pipeline_not_found"
        ),
      });
      return;
    }

    const { id: _id, ...pipelineWithoutId } = pipeline;
    const newPipeline = {
      ...pipelineWithoutId,
      name: this._i18n.localize(
        "ui.panel.config.voice_assistants.assistants.pipeline.duplicate.name",
        { name: pipeline.name }
      ),
    };

    this._openDialog(newPipeline);
  }

  private async _deletePipeline(id: string) {
    if (this._preferred === id) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.voice_assistants.assistants.pipeline.delete.error_preferred"
        ),
      });
      return;
    }
    const pipeline = this._pipelines.find((res) => res.id === id);
    if (
      !(await showConfirmationDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.voice_assistants.assistants.pipeline.delete.confirm_title",
          { name: pipeline!.name }
        ),
        text: this._i18n.localize(
          "ui.panel.config.voice_assistants.assistants.pipeline.delete.confirm_text",
          { name: pipeline!.name }
        ),
        confirmText: this._i18n.localize("ui.common.delete"),
        destructive: true,
      }))
    ) {
      return;
    }

    await deleteAssistPipeline(this._api.callWS, pipeline!.id);
    this._pipelines = this._pipelines!.filter((res) => res !== pipeline);
  }

  private async _editPipeline(ev) {
    const id = ev.currentTarget.id as string;

    const pipeline = this._pipelines.find((res) => res.id === id);
    if (pipeline && isConversationEntityPipeline(pipeline)) {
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
    this._openDialog(pipeline);
  }

  private _integrationName(entityId: string) {
    const integration = this._entities?.[entityId]?.platform;
    return integration ? domainToName(this._i18n.localize, integration) : "";
  }

  private _addPipeline() {
    this._openDialog();
  }

  private async _openDialog(
    pipeline?: AssistPipeline | Omit<AssistPipeline, "id">
  ): Promise<void> {
    showVoiceAssistantPipelineDetailDialog(this, {
      cloudActiveSubscription:
        this.cloudStatus?.logged_in && this.cloudStatus.active_subscription,
      pipeline,
      createPipeline: async (values) => {
        const created = await createAssistPipeline(this._api.callWS, values);
        this._pipelines = this._pipelines!.concat(created);
      },
      ...(pipeline && "id" in pipeline
        ? {
            updatePipeline: async (values) => {
              const updated = await updateAssistPipeline(
                this._api.callWS,
                pipeline.id,
                values
              );
              const pipelineToUpdate = pipeline as AssistPipeline;
              this._pipelines = this._pipelines!.map((res) =>
                res.id === pipelineToUpdate.id ? updated : res
              );
            },
          }
        : {}),
    });
  }

  private _handleDropdownKeydown(ev: KeyboardEvent) {
    if (ev.key === " " || ev.key === "Enter") {
      ev.stopPropagation();
    }
  }

  static styles = css`
    a {
      color: var(--primary-color);
    }
    .header-actions {
      position: absolute;
      right: 0px;
      inset-inline-end: 0px;
      inset-inline-start: initial;
      top: 24px;
      display: flex;
      flex-direction: row;
    }
    .header-actions .icon-link {
      margin-top: -16px;
      margin-right: 8px;
      margin-inline-end: 8px;
      margin-inline-start: initial;
      direction: var(--direction);
      color: var(--secondary-text-color);
    }
    ha-list-item-button span ha-svg-icon {
      color: currentColor;
      width: 16px;
    }
    ha-list-item-button span ha-svg-icon.recording {
      color: var(--error-color);
    }

    .add {
      margin: 0 16px 16px;
    }
    .card-actions {
      display: flex;
    }
    .card-actions a {
      text-decoration: none;
    }
    .card-header {
      display: flex;
      align-items: center;
      padding-bottom: 0;
    }
    voice-assistant-brand-icon {
      height: 28px;
      margin-right: 16px;
      margin-inline-end: 16px;
      margin-inline-start: initial;
    }

    ha-dropdown {
      font-size: var(--ha-font-size-m);
      font-family: var(--ha-font-family-body);
      letter-spacing: normal;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "assist-pref": AssistPref;
  }
}
