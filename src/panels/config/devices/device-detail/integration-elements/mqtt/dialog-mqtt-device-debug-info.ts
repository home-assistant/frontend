import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../../common/decorators/consume";
import {
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import { computeDeviceNameDisplay } from "../../../../../../common/entity/compute_device_name";
import { fireEvent } from "../../../../../../common/dom/fire_event";
import "../../../../../../components/ha-dialog-footer";
import "../../../../../../components/ha-switch";
import "../../../../../../components/ha-dialog";
import "../../../../../../components/ha-button";
import type { HaSwitch } from "../../../../../../components/ha-switch";
import {
  apiContext,
  formattersContext,
  statesContext,
} from "../../../../../../data/context";
import type { MQTTDeviceDebugInfo } from "../../../../../../data/mqtt";
import { fetchMQTTDebugInfo } from "../../../../../../data/mqtt";
import { haStyleDialog } from "../../../../../../resources/styles";
import type { HomeAssistantFormatters } from "../../../../../../types";
import "./mqtt-discovery-payload";
import "./mqtt-messages";
import type { MQTTDeviceDebugInfoDialogParams } from "./show-dialog-mqtt-device-debug-info";

@customElement("dialog-mqtt-device-debug-info")
class DialogMQTTDeviceDebugInfo extends LitElement {
  @state() private _params?: MQTTDeviceDebugInfoDialogParams;

  @state() private _debugInfo?: MQTTDeviceDebugInfo;

  @state() private _open = false;

  @state() private _showAsYaml = true;

  @state() private _showDeserialized = true;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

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
    transformer: function (this: DialogMQTTDeviceDebugInfo, states) {
      const picked: HassEntityStates = {};
      if (states && this._debugInfo) {
        for (const { entity_id } of this._debugInfo.entities) {
          if (states[entity_id]) {
            picked[entity_id] = states[entity_id];
          }
        }
      }
      return preserveUnchangedEntityStatesRecord(this._states, picked);
    },
    watch: ["_debugInfo"],
  })
  private _states: HassEntityStates = {};

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  public async showDialog(
    params: MQTTDeviceDebugInfoDialogParams
  ): Promise<void> {
    this._params = params;
    this._open = true;
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._reset();
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("_params") && this._params) {
      const params = this._params;
      fetchMQTTDebugInfo(this._api.callWS, params.device.id).then((results) => {
        if (this._params === params) {
          this._debugInfo = results;
        }
      });
    }
  }

  protected render() {
    if (!this._params || !this._debugInfo) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        width="large"
        header-title=${this._localize(
          "ui.dialogs.mqtt_device_debug_info.title",
          {
            device: computeDeviceNameDisplay(
              this._params.device,
              this._localize
            ),
          }
        )}
        @closed=${this._dialogClosed}
      >
        <h4>
          ${this._localize("ui.dialogs.mqtt_device_debug_info.payload_display")}
        </h4>
        <div>
          <ha-switch
            .checked=${this._showDeserialized}
            @change=${this._showDeserializedChanged}
            autofocus
            >${this._localize(
              "ui.dialogs.mqtt_device_debug_info.deserialize"
            )}</ha-switch
          >
        </div>
        <div>
          <ha-switch
            .checked=${this._showAsYaml}
            @change=${this._showAsYamlChanged}
            >${this._localize(
              "ui.dialogs.mqtt_device_debug_info.show_as_yaml"
            )}</ha-switch
          >
        </div>
        <h4>${this._localize("ui.dialogs.mqtt_device_debug_info.entities")}</h4>
        <ul class="entitylist">
          ${
            this._debugInfo.entities.length
              ? this._renderEntities()
              : html`
                  ${this._localize(
                    "ui.dialogs.mqtt_device_debug_info.no_entity_debug_info"
                  )}
                `
          }
        </ul>
        <h4>${this._localize("ui.dialogs.mqtt_device_debug_info.triggers")}</h4>
        <ul class="triggerlist">
          ${
            this._debugInfo.triggers.length
              ? this._renderTriggers()
              : html`
                  ${this._localize(
                    "ui.dialogs.mqtt_device_debug_info.no_trigger_debug_info"
                  )}
                `
          }
        </ul>
        <ha-dialog-footer slot="footer">
          <ha-button slot="primaryAction" @click=${this._close}>
            ${this._localize("ui.common.close")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _close(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._reset();
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _reset(): void {
    this._open = false;
    this._params = undefined;
    this._debugInfo = undefined;
  }

  private _showAsYamlChanged(ev: Event): void {
    this._showAsYaml = (ev.target as HaSwitch).checked;
  }

  private _showDeserializedChanged(ev: Event): void {
    this._showDeserialized = (ev.target as HaSwitch).checked;
  }

  private _renderEntities(): TemplateResult {
    return html`
      ${this._debugInfo!.entities.map(
        (entity) => html`
          <li class="entitylistitem">
            ${this._formatEntityName(this._states[entity.entity_id], {
              type: "entity",
            })}
            (<code>${entity.entity_id}</code>)
            <br />MQTT discovery data:
            <ul class="discoverydata">
              <li>
                Topic:
                <code>${entity.discovery_data.topic}</code>
              </li>
              <li>
                <mqtt-discovery-payload
                  .payload=${entity.discovery_data.payload}
                  .showAsYaml=${this._showAsYaml}
                  .summary=${"Payload"}
                >
                </mqtt-discovery-payload>
              </li>
            </ul>
            Subscribed topics:
            <ul>
              ${entity.subscriptions.map(
                (topic) => html`
                  <li>
                    <code>${topic.topic}</code>
                    <mqtt-messages
                      direction="Received"
                      .messages=${topic.messages}
                      .showDeserialized=${this._showDeserialized}
                      .showAsYaml=${this._showAsYaml}
                      .subscribedTopic=${topic.topic}
                      .summary=${this._localize(
                        "ui.dialogs.mqtt_device_debug_info.recent_messages",
                        { n: topic.messages.length }
                      )}
                    >
                    </mqtt-messages>
                  </li>
                `
              )}
            </ul>
            Transmitted messages:
            <ul>
              ${entity.transmitted.map(
                (topic) => html`
                  <li>
                    <code>${topic.topic}</code>
                    <mqtt-messages
                      direction="Transmitted"
                      .messages=${topic.messages}
                      .showDeserialized=${this._showDeserialized}
                      .showAsYaml=${this._showAsYaml}
                      .subscribedTopic=${topic.topic}
                      .summary=${this._localize(
                        "ui.dialogs.mqtt_device_debug_info.recent_tx_messages",
                        { n: topic.messages.length }
                      )}
                    >
                    </mqtt-messages>
                  </li>
                `
              )}
            </ul>
          </li>
        `
      )}
    `;
  }

  private _renderTriggers(): TemplateResult {
    return html`
      ${this._debugInfo!.triggers.map(
        (trigger) => html`
          <li class="triggerlistitem">
            MQTT discovery data:
            <ul class="discoverydata">
              <li>
                Topic:
                <code>${trigger.discovery_data?.topic}</code>
              </li>
              <li>
                <mqtt-discovery-payload
                  .payload=${trigger.discovery_data?.payload ?? ""}
                  .showAsYaml=${this._showAsYaml}
                  .summary=${"Payload"}
                >
                </mqtt-discovery-payload>
              </li>
            </ul>
          </li>
        `
      )}
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        ha-switch {
          margin: 16px;
        }
        .discoverydata {
          list-style-type: none;
          margin: 4px;
          padding-left: 16px;
          padding-inline-start: 16px;
          padding-inline-end: initial;
        }
        .entitylistitem {
          margin-bottom: 12px;
        }
        .triggerlistitem {
          margin-bottom: 12px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-mqtt-device-debug-info": DialogMQTTDeviceDebugInfo;
  }
}
