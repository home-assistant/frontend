import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import type { HASSDomEvent } from "../../../../src/common/dom/fire_event";
import type { ShowDialogParams } from "../../../../src/dialogs/make-dialog-manager";
import { showDialog } from "../../../../src/dialogs/make-dialog-manager";
import type { HomeAssistant } from "../../../../src/types";
import "../../../../src/panels/lovelace/editor/config-elements/hui-tile-card-editor";
import type { HuiTileCardEditor } from "../../../../src/panels/lovelace/editor/config-elements/hui-tile-card-editor";
import type { DemoCardConfig } from "../../components/demo-card";
import { CoverEntityFeature } from "../../../../src/data/cover";
import { LightColorMode } from "../../../../src/data/light";
import { LockEntityFeature } from "../../../../src/data/lock";
import { MediaPlayerEntityFeature } from "../../../../src/data/media-player";
import { VacuumEntityFeature } from "../../../../src/data/vacuum";
import { provideHass } from "../../../../src/fake_data/provide_hass";
import "../../components/demo-cards";
import "../../components/demo-card";
import { mockIcons } from "../../../../demo/src/stubs/icons";
import { ClimateEntityFeature } from "../../../../src/data/climate";
import { FanEntityFeature } from "../../../../src/data/fan";
import type {
  GridCardConfig,
  TileCardConfig,
} from "../../../../src/panels/lovelace/cards/types";

const ENTITIES = [
  {
    entity_id: "light.kitchen",
    state: "on",
    attributes: {
      friendly_name: "Kitchen light",
      supported_color_modes: [LightColorMode.ONOFF],
      color_mode: LightColorMode.ONOFF,
    },
  },
  {
    entity_id: "sensor.kitchen_light_power",
    state: "8.4",
    attributes: {
      friendly_name: "Kitchen light power",
      device_class: "power",
      unit_of_measurement: "W",
    },
  },
  {
    entity_id: "sensor.house_power",
    state: "1250",
    attributes: {
      friendly_name: "House power",
      device_class: "power",
      unit_of_measurement: "W",
    },
  },
  {
    entity_id: "sensor.house_energy_today",
    state: "8.6",
    attributes: {
      friendly_name: "House energy today",
      device_class: "energy",
      unit_of_measurement: "kWh",
    },
  },
  {
    entity_id: "climate.bedroom",
    state: "off",
    attributes: {
      friendly_name: "Bedroom thermostat",
      current_temperature: 24,
      temperature: 22,
      hvac_modes: ["heat", "off"],
    },
  },
  {
    entity_id: "switch.tv_outlet",
    state: "on",
    attributes: {
      friendly_name: "TV outlet",
      device_class: "outlet",
    },
  },
  {
    entity_id: "light.bed_light",
    state: "on",
    attributes: {
      friendly_name: "Bed Light",
      supported_color_modes: [LightColorMode.HS, LightColorMode.COLOR_TEMP],
      color_mode: LightColorMode.HS,
      hs_color: [210, 60],
    },
  },
  {
    entity_id: "light.unavailable",
    state: "unavailable",
    attributes: {
      friendly_name: "Unavailable entity",
    },
  },
  {
    entity_id: "lock.front_door",
    state: "locked",
    attributes: {
      friendly_name: "Front Door Lock",
      device_class: "lock",
      supported_features: LockEntityFeature.OPEN,
    },
  },
  {
    entity_id: "media_player.living_room",
    state: "playing",
    attributes: {
      friendly_name: "Living room speaker",
      supported_features: MediaPlayerEntityFeature.VOLUME_SET,
    },
  },
  {
    entity_id: "climate.thermostat",
    state: "heat",
    attributes: {
      current_temperature: 73,
      min_temp: 45,
      max_temp: 95,
      temperature: 80,
      hvac_modes: ["heat", "cool", "auto", "off"],
      friendly_name: "Thermostat",
      hvac_action: "heating",
    },
  },
  {
    entity_id: "person.paulus",
    state: "home",
    attributes: {
      friendly_name: "Paulus",
    },
  },
  {
    entity_id: "vacuum.first_floor_vacuum",
    state: "docked",
    attributes: {
      friendly_name: "First floor vacuum",
      supported_features:
        VacuumEntityFeature.START +
        VacuumEntityFeature.STOP +
        VacuumEntityFeature.RETURN_HOME,
    },
  },
  {
    entity_id: "cover.kitchen_shutter",
    state: "open",
    attributes: {
      friendly_name: "Kitchen shutter",
      device_class: "shutter",
      supported_features:
        CoverEntityFeature.CLOSE +
        CoverEntityFeature.OPEN +
        CoverEntityFeature.STOP,
    },
  },
  {
    entity_id: "cover.pergola_roof",
    state: "open",
    attributes: {
      friendly_name: "Pergola Roof",
      supported_features:
        CoverEntityFeature.CLOSE_TILT +
        CoverEntityFeature.OPEN_TILT +
        CoverEntityFeature.STOP_TILT,
    },
  },
  {
    entity_id: "input_number.counter",
    state: "1.0",
    attributes: {
      friendly_name: "Counter",
      initial: 0,
      min: 0,
      max: 100,
      step: 1,
      mode: "slider",
    },
  },
  {
    entity_id: "climate.dual_thermostat",
    state: "heat/cool",
    attributes: {
      friendly_name: "Dual thermostat",
      hvac_modes: ["off", "cool", "heat_cool", "auto", "dry", "fan_only"],
      min_temp: 7,
      max_temp: 35,
      fan_modes: ["on_low", "on_high", "auto_low", "auto_high", "off"],
      preset_modes: ["home", "eco", "away"],
      swing_modes: ["auto", "1", "2", "3", "off"],
      current_temperature: 23,
      target_temp_high: 24,
      target_temp_low: 21,
      fan_mode: "auto_low",
      preset_mode: "home",
      swing_horizontal_modes: ["auto", "4", "5", "6", "off"],
      swing_mode: "auto",
      swing_horizontal_mode: "off",
      supported_features:
        ClimateEntityFeature.TURN_ON +
        ClimateEntityFeature.TURN_OFF +
        ClimateEntityFeature.SWING_MODE +
        ClimateEntityFeature.SWING_HORIZONTAL_MODE +
        ClimateEntityFeature.PRESET_MODE +
        ClimateEntityFeature.FAN_MODE +
        ClimateEntityFeature.TARGET_TEMPERATURE_RANGE,
    },
  },
  {
    entity_id: "fan.fan_demo",
    state: "on",
    attributes: {
      friendly_name: "Ceiling fan",
      device_class: "fan",
      direction: "reverse",
      supported_features:
        FanEntityFeature.DIRECTION +
        FanEntityFeature.SET_SPEED +
        FanEntityFeature.OSCILLATE,
    },
  },
  {
    entity_id: "fan.three_speed_fan",
    state: "on",
    attributes: {
      friendly_name: "Desk fan",
      device_class: "fan",
      percentage: 67,
      percentage_step: 100 / 3,
      supported_features: FanEntityFeature.SET_SPEED,
    },
  },
  {
    entity_id: "fan.four_speed_fan",
    state: "on",
    attributes: {
      friendly_name: "Bedroom fan",
      device_class: "fan",
      percentage: 50,
      percentage_step: 25,
      supported_features: FanEntityFeature.SET_SPEED,
    },
  },
  {
    entity_id: "fan.five_speed_fan",
    state: "on",
    attributes: {
      friendly_name: "Attic fan",
      device_class: "fan",
      percentage: 80,
      percentage_step: 20,
      supported_features: FanEntityFeature.SET_SPEED,
    },
  },
  {
    entity_id: "fan.on_off_fan",
    state: "on",
    attributes: {
      friendly_name: "Bathroom fan",
      device_class: "fan",
      percentage: 100,
      percentage_step: 100,
      supported_features: FanEntityFeature.SET_SPEED,
    },
  },
  {
    entity_id: "fan.six_speed_fan",
    state: "on",
    attributes: {
      friendly_name: "Kitchen fan",
      device_class: "fan",
      percentage: 50,
      percentage_step: 100 / 6,
      supported_features: FanEntityFeature.SET_SPEED,
    },
  },
  {
    entity_id: "fan.ten_speed_fan",
    state: "on",
    attributes: {
      friendly_name: "Living room fan",
      device_class: "fan",
      percentage: 70,
      percentage_step: 10,
      supported_features: FanEntityFeature.SET_SPEED,
    },
  },
  {
    entity_id: "fan.eleven_speed_fan",
    state: "on",
    attributes: {
      friendly_name: "Office fan",
      device_class: "fan",
      percentage: 45,
      percentage_step: 100 / 11,
      supported_features: FanEntityFeature.SET_SPEED,
    },
  },
];

const CONFIGS = [
  {
    heading: "Light with power consumption",
    config: {
      type: "tile",
      entity: "light.kitchen",
      state_content: ["state", { entity: "sensor.kitchen_light_power" }],
    },
  },
  {
    heading: "House electricity: power and energy today",
    config: {
      type: "tile",
      entity: "sensor.house_power",
      name: "House electricity",
      state_content: ["state", { entity: "sensor.house_energy_today" }],
    },
  },
  {
    heading: "Bedroom fan with room temperature",
    config: {
      type: "tile",
      entity: "fan.four_speed_fan",
      state_content: [
        "state",
        { entity: "climate.bedroom", attribute: "current_temperature" },
      ],
    },
  },
  {
    heading: "Missing secondary entity",
    config: {
      type: "tile",
      entity: "light.kitchen",
      state_content: ["state", { entity: "sensor.missing" }],
    },
  },
  {
    heading: "Basic example",
    config: {
      type: "tile",
      entity: "switch.tv_outlet",
    },
  },
  {
    heading: "Vertical example",
    config: {
      type: "tile",
      entity: "switch.tv_outlet",
      vertical: true,
    },
  },
  {
    heading: "Custom color",
    config: {
      type: "tile",
      entity: "switch.tv_outlet",
      color: "pink",
    },
  },
  {
    heading: "Whole tile tap action",
    config: {
      type: "tile",
      entity: "switch.tv_outlet",
      color: "pink",
      tap_action: {
        action: "toggle",
      },
      icon_tap_action: {
        action: "none",
      },
    },
  },
  {
    heading: "Unknown entity",
    config: {
      type: "tile",
      entity: "light.unknown",
    },
  },
  {
    heading: "Unavailable entity",
    config: {
      type: "tile",
      entity: "light.unavailable",
    },
  },
  {
    heading: "Climate",
    config: {
      type: "tile",
      entity: "climate.thermostat",
    },
  },
  {
    heading: "Person",
    config: {
      type: "tile",
      entity: "person.paulus",
    },
  },
  {
    heading: "Light brightness feature",
    config: {
      type: "tile",
      entity: "light.bed_light",
      features: [{ type: "light-brightness" }],
    },
  },
  {
    heading: "Light color feature",
    config: {
      type: "tile",
      entity: "light.bed_light",
      features: [{ type: "light-color" }],
    },
  },
  {
    heading: "Light color feature with hue and saturation",
    config: {
      type: "tile",
      entity: "light.bed_light",
      features: [{ type: "light-color", controls: "hue_saturation" }],
    },
  },
  {
    heading: "Light color temperature feature",
    config: {
      type: "tile",
      entity: "light.bed_light",
      features: [{ type: "light-color-temp" }],
    },
  },
  {
    heading: "Lock commands feature",
    config: {
      type: "tile",
      entity: "lock.front_door",
      features: [{ type: "lock-commands" }],
    },
  },
  {
    heading: "Lock open door feature",
    config: {
      type: "tile",
      entity: "lock.front_door",
      features: [{ type: "lock-open-door" }],
    },
  },
  {
    heading: "Media player volume slider feature",
    config: {
      type: "tile",
      entity: "media_player.living_room",
      features: [{ type: "media-player-volume-slider" }],
    },
  },
  {
    heading: "Vacuum commands feature",
    config: {
      type: "tile",
      entity: "vacuum.first_floor_vacuum",
      features: [
        {
          type: "vacuum-commands",
          commands: ["start_pause", "stop", "return_home"],
        },
      ],
    },
  },
  {
    heading: "Cover open close feature",
    config: {
      type: "tile",
      entity: "cover.kitchen_shutter",
      features: [{ type: "cover-open-close" }],
    },
  },
  {
    heading: "Cover tilt feature",
    config: {
      type: "tile",
      entity: "cover.pergola_roof",
      features: [{ type: "cover-tilt" }],
    },
  },
  {
    heading: "Number buttons feature",
    config: {
      type: "tile",
      entity: "input_number.counter",
      features: [{ type: "numeric-input", style: "buttons" }],
    },
  },
  {
    heading: "Dual thermostat feature",
    config: {
      type: "tile",
      entity: "climate.dual_thermostat",
      features: [{ type: "target-temperature" }],
    },
  },
  {
    heading: "Fan direction feature",
    config: {
      type: "tile",
      entity: "fan.fan_demo",
      features: [{ type: "fan-direction" }],
    },
  },
  {
    heading: "Fan speed feature",
    config: {
      type: "tile",
      entity: "fan.fan_demo",
      features: [{ type: "fan-speed" }],
    },
  },
  {
    heading: "Fan speed feature (3 speeds)",
    config: {
      type: "tile",
      entity: "fan.three_speed_fan",
      features: [{ type: "fan-speed" }],
    },
  },
  {
    heading: "Fan speed feature (4 speeds)",
    config: {
      type: "tile",
      entity: "fan.four_speed_fan",
      features: [{ type: "fan-speed" }],
    },
  },
  {
    heading: "Fan speed feature (5 speeds)",
    config: {
      type: "tile",
      entity: "fan.five_speed_fan",
      features: [{ type: "fan-speed" }],
    },
  },
  {
    heading: "Fan speed feature (5 speeds, slider style)",
    config: {
      type: "tile",
      entity: "fan.five_speed_fan",
      features: [{ type: "fan-speed", style: "slider" }],
    },
  },
  {
    heading: "Fan speed feature (off/on, slider style falls back to buttons)",
    config: {
      type: "tile",
      entity: "fan.on_off_fan",
      features: [{ type: "fan-speed", style: "slider" }],
    },
  },
  {
    heading: "Fan speed feature (6 speeds, slider by default)",
    config: {
      type: "tile",
      entity: "fan.six_speed_fan",
      features: [{ type: "fan-speed" }],
    },
  },
  {
    heading: "Fan speed feature (6 speeds, buttons style)",
    config: {
      type: "tile",
      entity: "fan.six_speed_fan",
      features: [{ type: "fan-speed", style: "buttons" }],
    },
  },
  {
    heading: "Fan speed feature (10 speeds, buttons style)",
    config: {
      type: "tile",
      entity: "fan.ten_speed_fan",
      features: [{ type: "fan-speed", style: "buttons" }],
    },
  },
  {
    heading:
      "Fan speed feature (11 speeds, buttons style falls back to slider)",
    config: {
      type: "tile",
      entity: "fan.eleven_speed_fan",
      features: [{ type: "fan-speed", style: "buttons" }],
    },
  },
  {
    heading: "Fan speed feature (half width)",
    config: {
      type: "grid",
      columns: 2,
      square: false,
      cards: [
        {
          type: "tile",
          entity: "fan.four_speed_fan",
          features: [{ type: "fan-speed" }],
        },
        {
          type: "tile",
          entity: "fan.five_speed_fan",
          features: [{ type: "fan-speed" }],
        },
      ],
    },
  },
  {
    heading:
      "Fan speed feature (half width, buttons fall back to a slider when they do not fit)",
    config: {
      type: "grid",
      columns: 2,
      square: false,
      cards: [
        {
          type: "tile",
          entity: "fan.six_speed_fan",
          features: [{ type: "fan-speed", style: "buttons" }],
        },
        {
          type: "tile",
          entity: "fan.ten_speed_fan",
          features: [{ type: "fan-speed", style: "buttons" }],
        },
      ],
    },
  },
  {
    heading: "Fan oscillate feature",
    config: {
      type: "tile",
      entity: "fan.fan_demo",
      features: [{ type: "fan-oscillate" }],
    },
  },
  {
    heading: "Inline features: one feature",
    config: {
      type: "tile",
      entity: "climate.dual_thermostat",
      features_position: "inline",
      features: [{ type: "climate-hvac-modes", style: "dropdown" }],
    },
  },
  {
    heading: "Inline features: two features",
    config: {
      type: "tile",
      entity: "climate.dual_thermostat",
      features_position: "inline",
      features: [
        { type: "climate-hvac-modes", style: "dropdown" },
        { type: "climate-preset-modes", style: "dropdown" },
      ],
    },
  },
  {
    heading: "Inline features: three features",
    config: {
      type: "tile",
      entity: "climate.dual_thermostat",
      features_position: "inline",
      features: [
        { type: "climate-hvac-modes", style: "dropdown" },
        { type: "climate-preset-modes", style: "dropdown" },
        { type: "climate-fan-modes", style: "dropdown" },
      ],
    },
  },
  {
    heading: "Inline features: four features",
    config: {
      type: "tile",
      entity: "climate.dual_thermostat",
      features_position: "inline",
      features: [
        { type: "climate-hvac-modes", style: "dropdown" },
        { type: "climate-preset-modes", style: "dropdown" },
        { type: "climate-fan-modes", style: "dropdown" },
        { type: "climate-swing-modes", style: "dropdown" },
      ],
    },
  },
  {
    heading: "Inline features: five features",
    config: {
      type: "tile",
      entity: "climate.dual_thermostat",
      features_position: "inline",
      features: [
        { type: "climate-hvac-modes", style: "dropdown" },
        { type: "climate-preset-modes", style: "dropdown" },
        { type: "climate-fan-modes", style: "dropdown" },
        { type: "climate-swing-modes", style: "dropdown" },
        { type: "climate-swing-horizontal-modes", style: "dropdown" },
      ],
    },
  },
  {
    heading: "Bottom features: five features",
    config: {
      type: "tile",
      entity: "climate.dual_thermostat",
      features_position: "bottom",
      features: [
        { type: "climate-hvac-modes", style: "dropdown" },
        { type: "climate-preset-modes", style: "dropdown" },
        { type: "climate-fan-modes", style: "dropdown" },
        { type: "climate-swing-modes", style: "dropdown" },
        { type: "climate-swing-horizontal-modes", style: "dropdown" },
      ],
    },
  },
] satisfies DemoCardConfig<TileCardConfig | GridCardConfig>[];

@customElement("demo-lovelace-tile-card")
class DemoTile extends LitElement {
  @state() private hass?: HomeAssistant;

  @state() private _editorConfig: TileCardConfig = {
    type: "tile",
    entity: "light.kitchen",
    state_content: ["state", { entity: "sensor.kitchen_light_power" }],
  };

  @query("hui-tile-card-editor") private _editor?: HuiTileCardEditor;

  public provideHass(el: HTMLElement) {
    Object.assign(el, { hass: this.hass });
  }

  public connectedCallback() {
    super.connectedCallback();
    this.addEventListener("show-dialog", this._dialogManager);
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("show-dialog", this._dialogManager);
  }

  private _dialogManager = (ev: HASSDomEvent<ShowDialogParams<unknown>>) => {
    ev.stopPropagation();
    const { dialogTag, dialogImport, dialogParams, parentElement, addHistory } =
      ev.detail;
    showDialog(
      this,
      dialogTag,
      dialogParams,
      dialogImport,
      parentElement,
      addHistory
    );
  };

  private _configChanged(ev: HASSDomEvent<{ config: TileCardConfig }>) {
    ev.stopPropagation();
    this._editorConfig = ev.detail.config;
  }

  protected render(): TemplateResult {
    if (!this.hass) return html`${nothing}`;
    return html`
      <h2>State content editor</h2>
      <div class="editor">
        <hui-tile-card-editor
          .hass=${this.hass}
          @config-changed=${this._configChanged}
        ></hui-tile-card-editor>
        <demo-card
          .hass=${this.hass}
          .config=${{ heading: "Preview", config: this._editorConfig }}
        ></demo-card>
      </div>
      <demo-cards .hass=${this.hass} .configs=${CONFIGS}></demo-cards>
    `;
  }

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    const hass = provideHass(this);
    hass.updateTranslations(null, "en");
    hass.updateTranslations("lovelace", "en");
    hass
      .addTranslations(
        {
          "component.light.entity_component._.state.on": "On",
          "component.light.entity_component._.state.off": "Off",
          "component.fan.entity_component._.state.on": "On",
          "component.fan.entity_component._.state.off": "Off",
        },
        "en"
      )
      .then(() => hass.updateFormatFunctions());
    hass.addEntities(ENTITIES);
    mockIcons(hass);
  }

  protected updated(changedProperties: PropertyValues) {
    super.updated(changedProperties);
    if (
      changedProperties.has("hass") ||
      changedProperties.has("_editorConfig")
    ) {
      this._editor?.setConfig(this._editorConfig);
    }
  }

  static styles = css`
    .editor {
      max-inline-size: 600px;
      margin-block-end: var(--ha-space-6);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "demo-lovelace-tile-card": DemoTile;
  }
}
