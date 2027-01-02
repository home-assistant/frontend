import type { HassServiceTarget } from "home-assistant-js-websocket";
import type { EntityNameItem } from "../../../common/entity/compute_entity_name_display";
import type { EntityContent } from "../../../common/entity/entity_content";
import type { MapStyleConfig } from "../../../common/map/map-styles";
import type { LocalizeKeys } from "../../../common/translations/localize";
import type { HaDurationData } from "../../../components/ha-duration-input";
import type { MapCardMarkerLabelMode } from "../../../components/map/ha-map";
import type {
  EnergyResourceType,
  EnergySourceByType,
  MeteredResourceType,
} from "../../../data/energy";
import type { SecurityAlertEntityConfig } from "../../../data/frontend";
import type { ActionConfig } from "../../../data/lovelace/config/action";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import type {
  Statistic,
  StatisticPeriod,
  StatisticType,
} from "../../../data/recorder";
import type { MediaSelectorValue } from "../../../data/selector";
import type { TimeFormat } from "../../../data/translation";
import type { ForecastType } from "../../../data/weather";
import type {
  FullCalendarView,
  ThemeMode,
  TranslationDict,
} from "../../../types";
import type {
  LovelaceCardFeatureConfig,
  LovelaceCardFeaturePosition,
} from "../card-features/types";
import type { LegacyStateFilter } from "../common/evaluate-filter";
import type {
  Condition,
  VisibilityCondition,
} from "../common/validate-condition";
import type { HuiImage } from "../components/hui-image";
import type { LogbookNameDetail } from "../../logbook/logbook-entry-model";
import type { TimestampRenderingFormat } from "../components/types";
import type { LovelaceElementConfig } from "../elements/types";
import type {
  EntityConfig,
  EntityFilterEntityConfig,
  LovelaceRowConfig,
} from "../entity-rows/types";
import type { LovelaceHeaderFooterConfig } from "../header-footer/types";
import type { LovelaceHeadingBadgeConfig } from "../heading-badges/types";
import type { HomeSummary } from "../strategies/home/helpers/home-summaries";
import type {
  PICTURE_ELEMENTS_EDITOR_BRIDGE,
  PictureElementsEditorBridge,
} from "./picture-elements/editor-bridge";

export type AlarmPanelCardConfigState =
  "arm_away" | "arm_home" | "arm_night" | "arm_vacation" | "arm_custom_bypass";

export interface AlarmPanelCardConfig extends LovelaceCardConfig {
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  states?: AlarmPanelCardConfigState[];
  theme?: string;
}

export interface CalendarCardConfig extends LovelaceCardConfig {
  entities: string[];
  initial_view?: FullCalendarView;
  title?: string;
  theme?: string;
  show_add_event?: boolean;
  add_event_style?: "below" | "on_top" | "header";
  add_event_size?: "small" | "medium" | "large";
}

export interface ConditionalCardConfig extends LovelaceCardConfig {
  card: LovelaceCardConfig;
  conditions: VisibilityCondition[];
}

export interface EmptyStateButtonConfig {
  text: string;
  icon?: string;
  appearance?: "accent" | "filled" | "outlined" | "plain";
  variant?: "brand" | "neutral" | "success" | "warning" | "danger";
  tap_action: ActionConfig;
}

export interface EmptyStateCardConfig extends LovelaceCardConfig {
  content_only?: boolean;
  placeholder?: boolean;
  icon?: string;
  icon_color?: string;
  title?: string;
  content?: string;
  buttons?: EmptyStateButtonConfig[];
}

export interface EntityCardConfig extends LovelaceCardConfig {
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  icon?: string;
  color?: string;
  attribute?: string;
  unit?: string;
  theme?: string;
  state_color?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface EntitiesCardEntityConfig extends EntityConfig {
  type?: string;
  secondary?: EntityContent;
  /** @deprecated use `secondary` instead */
  secondary_info?: string | string[];
  action_name?: string;
  action?: string;
  /** @deprecated use "action" instead */
  service?: string;
  // "service_data" is kept for backwards compatibility. Replaced by "data".
  service_data?: Record<string, unknown>;
  data?: Record<string, unknown>;
  url?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  /** @deprecated use `color` instead */
  state_color?: boolean;
  color?: string;
  show_name?: boolean;
  show_icon?: boolean;
}

export interface EntitiesCardConfig extends LovelaceCardConfig {
  type: "entities";
  show_header_toggle?: boolean;
  title?: string;
  entities: (LovelaceRowConfig | string)[];
  theme?: string;
  icon?: string;
  header?: LovelaceHeaderFooterConfig;
  footer?: LovelaceHeaderFooterConfig;
  /** @deprecated use `color` instead */
  state_color?: boolean;
  color?: string;
}

export type AreaCardDisplayType = "compact" | "icon" | "picture" | "camera";
export interface AreaCardConfig extends LovelaceCardConfig {
  area?: string;
  name?: string;
  color?: string;
  navigation_path?: string;
  display_type?: AreaCardDisplayType;
  /** @deprecated Use `display_type` instead */
  show_camera?: boolean;
  camera_view?: HuiImage["cameraView"];
  aspect_ratio?: string;
  sensor_classes?: string[];
  alert_classes?: string[];
  features?: LovelaceCardFeatureConfig[];
  features_position?: LovelaceCardFeaturePosition;
  exclude_entities?: string[];
  vertical?: boolean;
  tap_action?: ActionConfig;
  image_tap_action?: ActionConfig;
}

export interface ButtonCardConfig extends LovelaceCardConfig {
  entity?: string;
  name?: string | EntityNameItem | EntityNameItem[];
  show_name?: boolean;
  icon?: string;
  icon_height?: string;
  show_icon?: boolean;
  theme?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  /** @deprecated use `color` instead */
  state_color?: boolean;
  show_state?: boolean;
  color?: string;
}

export interface EnergyCardBaseConfig extends LovelaceCardConfig {
  collection_key?: string;
}

export interface EnergyCardConfig extends EnergyCardBaseConfig {
  title?: string;
}

export interface EnergyCardSankeyConfig extends EnergyCardConfig {
  layout?: "auto" | "vertical" | "horizontal";
  group_by_floor?: boolean;
  group_by_area?: boolean;
  max_devices?: number;
  show_values?: boolean;
  show_untracked?: boolean;
  combine_sources?: boolean;
}

export interface EnergyDateSelectorCardConfig extends EnergyCardBaseConfig {
  vertical_opening_direction?: "auto" | "up" | "down";
  opening_direction?: "auto" | "right" | "left" | "center" | "inline";
  disable_compare?: boolean;
  show_combine_sources?: boolean;
}

export interface EnergyDistributionCardConfig extends EnergyCardConfig {
  type: "energy-distribution";
  link_dashboard?: boolean;
}
export interface EnergyUsageGraphCardConfig extends EnergyCardConfig {
  type: "energy-usage-graph";
  show_legend?: boolean;
  expand_legend?: boolean;
  combine_sources?: boolean;
}

export interface EnergySolarGraphCardConfig extends EnergyCardConfig {
  type: "energy-solar-graph";
  combine_sources?: boolean;
}

interface EnergyCardResourceGraphConfig extends EnergyCardConfig {
  combine_sources?: boolean;
}

export interface EnergyResourceGraphCardConfig extends EnergyCardResourceGraphConfig {
  type: "energy-resource-graph";
  resource: MeteredResourceType;
}

export interface EnergyGasGraphCardConfig extends EnergyCardResourceGraphConfig {
  type: "energy-gas-graph";
}

export interface EnergyHeatGraphCardConfig extends EnergyCardResourceGraphConfig {
  type: "energy-heat-graph";
}

export interface EnergyWaterGraphCardConfig extends EnergyCardResourceGraphConfig {
  type: "energy-water-graph";
}

export type ResourceGraphCardConfig =
  | EnergyResourceGraphCardConfig
  | EnergyGasGraphCardConfig
  | EnergyHeatGraphCardConfig
  | EnergyWaterGraphCardConfig;

export interface EnergyResourceSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "energy-resource-sankey";
  resource: MeteredResourceType;
}

export interface GasSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "gas-sankey";
}

export interface HeatSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "heat-sankey";
}

export interface WaterSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "water-sankey";
}

export type ResourceSankeyCardConfig =
  | EnergyResourceSankeyCardConfig
  | GasSankeyCardConfig
  | HeatSankeyCardConfig
  | WaterSankeyCardConfig;

export interface EnergyResourceFlowSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "energy-resource-flow-sankey";
  resource: MeteredResourceType;
}

export interface GasFlowSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "gas-flow-sankey";
}

export interface HeatFlowSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "heat-flow-sankey";
}

export interface WaterFlowSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "water-flow-sankey";
}

export type ResourceFlowSankeyCardConfig =
  | EnergyResourceFlowSankeyCardConfig
  | GasFlowSankeyCardConfig
  | HeatFlowSankeyCardConfig
  | WaterFlowSankeyCardConfig;

export interface EnergyCardDevicesGraphConfig extends EnergyCardConfig {
  resource?: EnergyResourceType;
  max_devices?: number;
  hide_compound_stats?: boolean;
  modes?: ("bar" | "pie")[];
  expand_legend?: boolean;
}

export type DevicesGraphCardConfig =
  | EnergyDevicesGraphCardConfig
  | GasDevicesGraphCardConfig
  | HeatDevicesGraphCardConfig
  | WaterDevicesGraphCardConfig;

export interface EnergyDevicesGraphCardConfig extends EnergyCardDevicesGraphConfig {
  type: "energy-devices-graph";
}

export interface GasDevicesGraphCardConfig extends EnergyCardDevicesGraphConfig {
  type: "gas-devices-graph";
}

export interface HeatDevicesGraphCardConfig extends EnergyCardDevicesGraphConfig {
  type: "heat-devices-graph";
}

export interface WaterDevicesGraphCardConfig extends EnergyCardDevicesGraphConfig {
  type: "water-devices-graph";
}

export interface EnergyCardDevicesDetailGraphConfig extends EnergyCardConfig {
  resource?: EnergyResourceType;
  max_devices?: number;
  expand_legend?: boolean;
}

export interface EnergyDevicesDetailGraphCardConfig extends EnergyCardDevicesDetailGraphConfig {
  type: "energy-devices-detail-graph";
}

export interface GasDevicesDetailGraphCardConfig extends EnergyCardDevicesDetailGraphConfig {
  type: "gas-devices-detail-graph";
}

export interface HeatDevicesDetailGraphCardConfig extends EnergyCardDevicesDetailGraphConfig {
  type: "heat-devices-detail-graph";
}

export interface WaterDevicesDetailGraphCardConfig extends EnergyCardDevicesDetailGraphConfig {
  type: "water-devices-detail-graph";
}

export interface EnergySourcesTableCardConfig extends EnergyCardConfig {
  type: "energy-sources-table";
  types?: (keyof EnergySourceByType)[];
  show_only_totals?: boolean;
  combine_sources?: boolean;
}

export interface EnergySolarGaugeCardConfig extends EnergyCardConfig {
  type: "energy-solar-consumed-gauge";
}

export interface EnergySelfSufficiencyGaugeCardConfig extends EnergyCardConfig {
  type: "energy-self-sufficiency-gauge";
}

export interface EnergyGridNeutralityGaugeCardConfig extends EnergyCardConfig {
  type: "energy-grid-neutrality-gauge";
}

export interface EnergyGridBalanceCardConfig extends EnergyCardConfig {
  type: "energy-grid-balance";
}

export interface EnergyCarbonGaugeCardConfig extends EnergyCardConfig {
  type: "energy-carbon-consumed-gauge";
}

export interface PowerSourcesGraphCardConfig extends EnergyCardConfig {
  type: "power-sources-graph";
  show_legend?: boolean;
  expand_legend?: boolean;
  combine_sources?: boolean;
}

export interface EnergySankeyCardConfig extends EnergyCardSankeyConfig {
  type: "energy-sankey";
}

export interface PowerSankeyCardConfig extends EnergyCardSankeyConfig {
  type: "power-sankey";
}

export type SankeyCardConfig =
  | EnergySankeyCardConfig
  | PowerSankeyCardConfig
  | ResourceSankeyCardConfig
  | ResourceFlowSankeyCardConfig;

export interface EntityFilterCardConfig extends LovelaceCardConfig {
  type: "entity-filter";
  entities: (EntityFilterEntityConfig | string)[];
  state_filter?: LegacyStateFilter[];
  conditions: Condition[];
  card?: Partial<LovelaceCardConfig>;
  show_empty?: boolean;
}

export interface ErrorCardConfig extends LovelaceCardConfig {
  error?: string;
  message?: string;
  message_translation_key?: LocalizeKeys;
  origConfig?: LovelaceCardConfig;
  severity?: "warning" | "error";
}

export interface SeverityConfig {
  green?: number;
  yellow?: number;
  red?: number;
}

export interface GaugeSegment {
  from: number;
  color: string;
  label?: string;
}

export interface GaugeCardConfig extends LovelaceCardConfig {
  entity: string;
  attribute?: string;
  name?: string | EntityNameItem | EntityNameItem[];
  unit?: string;
  min?: number;
  max?: number;
  severity?: SeverityConfig;
  color?: string;
  theme?: string;
  needle?: boolean;
  segments?: GaugeSegment[];
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface ActionsConfig {
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface ConfigEntity extends EntityConfig, ActionsConfig {}

export interface PictureGlanceEntityConfig extends ConfigEntity {
  show_state?: boolean;
  attribute?: string;
  prefix?: string;
  suffix?: string;
}

export interface GlanceConfigEntity extends ConfigEntity {
  show_last_changed?: boolean;
  image?: string;
  show_state?: boolean;
  /** @deprecated use `color` instead */
  state_color?: boolean;
  color?: string;
  time_format?: TimestampRenderingFormat;
}

export interface GlanceCardConfig extends LovelaceCardConfig {
  show_name?: boolean;
  show_state?: boolean;
  show_icon?: boolean;
  title?: string;
  theme?: string;
  entities: (string | GlanceConfigEntity)[];
  columns?: number;
  /** @deprecated use `color` instead */
  state_color?: boolean;
  color?: string;
}

export interface HumidifierCardConfig extends LovelaceCardConfig {
  entity: string;
  theme?: string;
  name?: string | EntityNameItem | EntityNameItem[];
  show_current_as_primary?: boolean;
  features?: LovelaceCardFeatureConfig[];
}

export interface IframeCardConfig extends LovelaceCardConfig {
  allow_open_top_navigation?: boolean;
  aspect_ratio?: string;
  disable_sandbox?: boolean;
  title?: string;
  allow?: string;
  url: string;
  hide_background?: boolean;
}

export interface LightCardConfig extends LovelaceCardConfig {
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  theme?: string;
  icon?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface LogbookCardConfig extends LovelaceCardConfig {
  type: "logbook";
  /**
   * @deprecated Use target instead
   */
  entities?: string[];
  target: HassServiceTarget;
  title?: string;
  hours_to_show?: number;
  theme?: string;
  state_filter?: string[];
  name_detail?: "auto" | LogbookNameDetail;
}

export interface MapEntityConfig extends EntityConfig {
  label_mode?: MapCardMarkerLabelMode;
  attribute?: string;
  unit?: string;
  focus?: boolean;
  name?: string;
  color?: string;
}

export interface GeoLocationSourceConfig {
  source: string;
  label_mode?: MapCardMarkerLabelMode;
  attribute?: string;
  unit?: string;
  focus?: boolean;
}

export interface MapCardConfig extends LovelaceCardConfig {
  type: "map";
  title?: string;
  aspect_ratio?: string;
  auto_fit?: boolean;
  fit_zones?: boolean;
  show_zone_radius?: boolean;
  default_zoom?: number;
  show_all?: boolean;
  entities?: (MapEntityConfig | string)[];
  hours_to_show?: number;
  geo_location_sources?: (GeoLocationSourceConfig | string)[];
  dark_mode?: boolean;
  theme_mode?: ThemeMode;
  map_style?: MapStyleConfig;
  cluster?: boolean;
  conditions?: Condition[];
  scale_ruler?: boolean;
}

export interface MarkdownCardConfig extends LovelaceCardConfig {
  type: "markdown";
  content: string;
  text_only?: boolean;
  title?: string;
  card_size?: number;
  entity_ids?: string | string[];
  theme?: string;
  show_empty?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface ClockCardConfig extends LovelaceCardConfig {
  type: "clock";
  title?: string;
  clock_style?: "digital" | "analog";
  clock_size?: "small" | "medium" | "large";
  show_seconds?: boolean | undefined;
  seconds_motion?: "continuous" | "tick";
  time_format?: TimeFormat;
  time_zone?: string;
  no_background?: boolean;
  date_format?: ClockCardDateFormat;
  // Analog clock options
  border?: boolean;
  ticks?: "none" | "quarter" | "hour" | "minute";
  face_style?: "markers" | "numbers_upright" | "roman";
}

export type ClockCardDatePart =
  | "weekday-short"
  | "weekday-long"
  | "day-numeric"
  | "day-2-digit"
  | "month-short"
  | "month-long"
  | "month-numeric"
  | "month-2-digit"
  | "year-2-digit"
  | "year-numeric"
  | "separator-dash"
  | "separator-slash"
  | "separator-dot"
  | "separator-comma"
  | "separator-new-line";

export type ClockCardDatePreset = "short" | "medium" | "long" | "full" | "iso";

/**
 * A preset name, or a custom list of date parts in display order.
 */
export type ClockCardDateFormat = ClockCardDatePreset | ClockCardDatePart[];

export interface DateCardConfig extends LovelaceCardConfig {
  type: "date";
  title?: string;
  date_size?: "small" | "medium" | "large";
  date_format?: ClockCardDateFormat;
  time_zone?: string;
  no_background?: boolean;
}

export interface MediaControlCardConfig extends LovelaceCardConfig {
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  theme?: string;
}

export interface GraphEntityConfig {
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  color?: string;
}

export interface HistoryGraphCardConfig extends LovelaceCardConfig {
  entities: (GraphEntityConfig | string)[];
  hours_to_show?: number;
  title?: string;
  show_names?: boolean;
  label_position?: "side" | "below";
  logarithmic_scale?: boolean;
  min_y_axis?: number;
  max_y_axis?: number;
  fit_y_data?: boolean;
  split_device_classes?: boolean;
  expand_legend?: boolean;
}

export interface StatisticsGraphCardConfig extends EnergyCardBaseConfig {
  entities: (GraphEntityConfig | string)[];
  unit?: string;
  days_to_show?: number;
  period?: "auto" | StatisticPeriod;
  stat_types?: StatisticType | StatisticType[];
  chart_type?: "line" | "bar" | "line-stack" | "bar-stack";
  min_y_axis?: number;
  max_y_axis?: number;
  fit_y_data?: boolean;
  hide_legend?: boolean;
  logarithmic_scale?: boolean;
  energy_date_selection?: boolean;
  expand_legend?: boolean;
}

export interface StatisticCardConfig extends EnergyCardBaseConfig {
  name?: string | EntityNameItem | EntityNameItem[];
  entities: (EntityConfig | string)[];
  period:
    | {
        fixed_period?: { start: string; end: string };
        calendar?: { period: string; offset?: number };
        rolling_window?: { duration: HaDurationData; offset: HaDurationData };
      }
    | "energy_date_selection"; // Maintained for legacy compatibility, use new key instead.
  energy_date_selection?: boolean;
  stat_type: keyof Statistic;
  theme?: string;
}

export interface PictureCardConfig extends LovelaceCardConfig {
  image?: string | MediaSelectorValue;
  image_entity?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  theme?: string;
  alt_text?: string;
}

export interface PictureElementsCardConfig extends LovelaceCardConfig {
  title?: string;
  image?: string | MediaSelectorValue;
  image_entity?: string;
  camera_image?: string;
  camera_view?: HuiImage["cameraView"];
  state_image?: Record<string, unknown>;
  state_filter?: string[];
  aspect_ratio?: string;
  entity?: string;
  elements: LovelaceElementConfig[];
  theme?: string;
  dark_mode_image?: string | MediaSelectorValue;
  dark_mode_filter?: string;
  [PICTURE_ELEMENTS_EDITOR_BRIDGE]?: PictureElementsEditorBridge;
}

export interface PictureEntityCardConfig extends LovelaceCardConfig {
  entity: string;
  show_entity_picture?: boolean;
  name?: string | EntityNameItem | EntityNameItem[];
  image?: string | MediaSelectorValue;
  camera_image?: string;
  camera_view?: HuiImage["cameraView"];
  state_image?: Record<string, unknown>;
  state_filter?: string[];
  aspect_ratio?: string;
  fit_mode?: "cover" | "contain" | "fill";
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  show_name?: boolean;
  show_state?: boolean;
  theme?: string;
}

export interface PictureGlanceCardConfig extends LovelaceCardConfig {
  entities: (string | PictureGlanceEntityConfig)[];
  title?: string;
  image?: string | MediaSelectorValue;
  image_entity?: string;
  camera_image?: string;
  camera_view?: HuiImage["cameraView"];
  state_image?: Record<string, unknown>;
  state_filter?: string[];
  aspect_ratio?: string;
  fit_mode?: "cover" | "contain" | "fill";
  entity?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  show_state?: boolean;
  theme?: string;
}

export interface PlantAttributeTarget extends EventTarget {
  value?: string;
}

export interface PlantStatusCardConfig extends LovelaceCardConfig {
  name?: string | EntityNameItem | EntityNameItem[];
  entity: string;
  theme?: string;
}

export interface SensorCardConfig extends LovelaceCardConfig {
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  icon?: string;
  color?: string;
  graph?: string;
  unit?: string;
  detail?: number;
  theme?: string;
  hours_to_show?: number;
  limits?: {
    min?: number;
    max?: number;
  };
}

export interface TodoListCardConfig extends LovelaceCardConfig {
  title?: string;
  theme?: string;
  entity?: string;
  hide_completed?: boolean;
  hide_create?: boolean;
  hide_section_headers?: boolean;
  sort?: string;
  due_date_period?: {
    calendar?: { period: string; offset?: number };
  };
}

export interface TimerListCardConfig extends LovelaceCardConfig {
  title?: string;
  theme?: string;
  entity?: string;
  hide_create?: boolean;
}

export interface StackCardConfig extends LovelaceCardConfig {
  cards: LovelaceCardConfig[];
  title?: string;
}

export interface GridCardConfig extends StackCardConfig {
  columns?: number;
  square?: boolean;
}

export interface ThermostatCardConfig extends LovelaceCardConfig {
  entity: string;
  theme?: string;
  name?: string | EntityNameItem | EntityNameItem[];
  show_current_as_primary?: boolean;
  features?: LovelaceCardFeatureConfig[];
}

export interface WeatherForecastCardConfig extends LovelaceCardConfig {
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  show_current?: boolean;
  show_forecast?: boolean;
  forecast_type?: ForecastType;
  forecast_slots?: number;
  secondary_info_attribute?: keyof TranslationDict["ui"]["card"]["weather"]["attributes"];
  round_temperature?: boolean;
  theme?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface TileActionsConfig {
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  icon_tap_action?: ActionConfig;
  icon_hold_action?: ActionConfig;
  icon_double_tap_action?: ActionConfig;
}

export interface TileCardConfig extends LovelaceCardConfig, TileActionsConfig {
  entity: string;
  primary?: EntityContent;
  secondary?: EntityContent;
  /** @deprecated Use `primary` instead */
  name?: string | EntityNameItem | EntityNameItem[];
  /** @deprecated Use an empty `secondary` instead */
  hide_state?: boolean;
  /** @deprecated Use `secondary` instead */
  state_content?: string | string[];
  icon?: string;
  color?: string;
  show_entity_picture?: boolean;
  vertical?: boolean;
  features?: LovelaceCardFeatureConfig[];
  features_position?: LovelaceCardFeaturePosition;
  time_format?: TimestampRenderingFormat;
}

export interface HeadingCardConfig extends LovelaceCardConfig {
  heading_style?: "title" | "subtitle";
  heading?: string;
  icon?: string;
  tap_action?: ActionConfig;
  badges?: LovelaceHeadingBadgeConfig[];
  /** @deprecated Use `badges` instead */
  entities?: LovelaceHeadingBadgeConfig[];
}

export interface HomeSummaryCard extends LovelaceCardConfig {
  summary: HomeSummary;
  alert_entities?: SecurityAlertEntityConfig[];
  hidden_entities?: string[];
  hide_empty?: boolean;
  vertical?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface ShortcutCardConfig extends LovelaceCardConfig {
  label?: string;
  description?: string;
  icon?: string;
  color?: string;
  vertical?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface AlertCardConfig extends LovelaceCardConfig {
  type: "alert";
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  icon?: string;
  alert_color?: string;
  clear_color?: string;
  pulse?: boolean;
  hide_state?: boolean;
  vertical?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface ToggleGroupCardConfig extends LovelaceCardConfig {
  title: string;
  entities: string[];
  color?: string;
  vertical?: boolean;
}

export interface DistributionEntityConfig extends EntityConfig {
  color?: string;
}

export interface DistributionCardConfig extends LovelaceCardConfig {
  type: "distribution";
  title?: string;
  entities: (string | DistributionEntityConfig)[];
  expand_legend?: boolean;
}

export interface DiscoveredDevicesCardConfig extends LovelaceCardConfig {
  hide_empty?: boolean;
  vertical?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface RepairsCardConfig extends LovelaceCardConfig {
  hide_empty?: boolean;
  vertical?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface UpdatesCardConfig extends LovelaceCardConfig {
  hide_empty?: boolean;
  vertical?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}
