import type { HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { computeDeviceNameDisplay } from "../../../../common/entity/compute_device_name";
import { navigate } from "../../../../common/navigate";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/data-table/ha-data-table";
import type { DataTableColumnContainer } from "../../../../components/data-table/ha-data-table";
import type {
  AssistDevice,
  AssistPipeline,
} from "../../../../data/assist_pipeline";
import {
  listAssistDevices,
  listAssistPipelines,
} from "../../../../data/assist_pipeline";
import {
  apiContext,
  areasContext,
  devicesContext,
  statesContext,
} from "../../../../data/context";
import "../../../../layouts/hass-subpage";
import "../../../../layouts/hass-loading-screen";
import type { HomeAssistant, HomeAssistantApi } from "../../../../types";

interface AssistDeviceExtra extends AssistDevice {
  name: string;
  pipeline: string;
  area: string;
}

@customElement("ha-config-voice-assistants-assist-devices")
class AssistDevicesPage extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @state() private _pipelines: Record<string, AssistPipeline> = {};

  @state() private _preferred: string | null = null;

  @state() private _devices?: AssistDevice[];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _deviceReg!: HomeAssistant["devices"];

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areaReg!: HomeAssistant["areas"];

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates | null, HassEntityStates>({
    transformer: function (this: AssistDevicesPage, states) {
      const pipelineStates: HassEntityStates = {};
      this._devices?.forEach((device) => {
        const stateObj = device.pipeline_entity
          ? states?.[device.pipeline_entity]
          : undefined;
        if (stateObj) {
          pipelineStates[stateObj.entity_id] = stateObj;
        }
      });
      return preserveUnchangedEntityStatesRecord(
        this._pipelineStates,
        pipelineStates
      );
    },
    watch: ["_devices"],
  })
  private _pipelineStates: HassEntityStates = {};

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer => {
      const columns: DataTableColumnContainer<AssistDeviceExtra> = {
        name: {
          title: localize(
            "ui.panel.config.voice_assistants.assistants.pipeline.devices.device"
          ),
          filterable: true,
          sortable: true,
          flex: 2,
        },
        pipeline: {
          title: localize(
            "ui.panel.config.voice_assistants.assistants.pipeline.devices.pipeline"
          ),
          filterable: true,
          sortable: true,
        },
        area: {
          title: localize(
            "ui.panel.config.voice_assistants.assistants.pipeline.devices.area"
          ),
          filterable: true,
          sortable: true,
        },
      };

      return columns;
    }
  );

  private _data = memoizeOne(
    (
      localize: LocalizeFunc,
      deviceReg: HomeAssistant["devices"],
      areaReg: HomeAssistant["areas"],
      states: HassEntityStates,
      pipelines: Record<string, AssistPipeline>,
      preferred: string | null,
      assistDevices: AssistDevice[]
    ): AssistDeviceExtra[] =>
      assistDevices.map((assistDevice) => {
        const device = deviceReg[assistDevice.device_id];
        const selected = assistDevice.pipeline_entity
          ? states[assistDevice.pipeline_entity]?.state
          : undefined;
        const isPreferred = selected === "preferred";
        const pipeline = isPreferred ? preferred : selected;
        const pipelineName =
          (pipeline && pipelines[pipeline]?.name) || pipeline;

        return {
          ...assistDevice,
          name: device ? computeDeviceNameDisplay(device, localize) : "",
          pipeline: isPreferred
            ? localize("ui.components.pipeline-picker.preferred", {
                preferred: pipelineName,
              })
            : pipelineName || "",
          area:
            (device && device.area_id && areaReg[device.area_id]?.name) || "",
        };
      })
  );

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    listAssistPipelines(this._api.callWS).then((pipelines) => {
      const lookup: Record<string, AssistPipeline> = {};
      for (const pipeline of pipelines.pipelines) {
        lookup[pipeline.id] = pipeline;
      }

      this._pipelines = lookup;
      this._preferred = pipelines.preferred_pipeline;
    });

    listAssistDevices(this._api.callWS).then((devices) => {
      this._devices = devices;
    });
  }

  render() {
    if (!this._devices) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/config/voice-assistants/assistants"
        .header=${this._localize(
          "ui.panel.config.voice_assistants.assistants.pipeline.devices.title"
        )}
      >
        <ha-data-table
          clickable
          id="device_id"
          .columns=${this._columns(this._localize)}
          .data=${this._data(
            this._localize,
            this._deviceReg,
            this._areaReg,
            this._pipelineStates,
            this._pipelines,
            this._preferred,
            this._devices
          )}
          auto-height
          @row-click=${this._handleRowClicked}
        ></ha-data-table>
      </hass-subpage>
    `;
  }

  private _handleRowClicked(ev: CustomEvent) {
    const device: AssistDevice = ev.detail.id;
    navigate(`/config/devices/device/${device}`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-voice-assistants-assist-devices": AssistDevicesPage;
  }
}
