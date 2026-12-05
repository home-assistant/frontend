import memoizeOne from "memoize-one";
import type { ContextType } from "@lit/context";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { TemplateResult } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { join } from "lit/directives/join";
import { ensureArray } from "../common/array/ensure-array";
import { consume } from "../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../common/decorators/consume-context-entry";
import { transform } from "../common/decorators/transform";
import type { EntityNameType } from "../common/entity/compute_entity_name_display";
import { computeStateDomain } from "../common/entity/compute_state_domain";
import {
  STRINGS_SEPARATOR_DOT,
  TIMESTAMP_STATE_DOMAINS,
} from "../common/const";
import { UNAVAILABLE, UNKNOWN } from "../data/entity/entity";
import {
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../data/context";
import type { StateContent } from "../data/lovelace/state-content";
import {
  getStateContentEntities,
  resolveStateContent,
} from "../data/lovelace/state-content";
import {
  SENSOR_TIMESTAMP_DEVICE_CLASSES,
  SENSOR_DEVICE_CLASS_UPTIME,
} from "../data/sensor";
import type { UpdateEntity } from "../data/update";
import { computeUpdateStateDisplay } from "../data/update";
import "../panels/lovelace/components/hui-timestamp-display";
import type { TimestampRenderingFormat } from "../panels/lovelace/components/types";
import type {
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../types";
import { computeDomain } from "../common/entity/compute_domain";

export const STATE_DISPLAY_SPECIAL_CONTENT = [
  "remaining_time",
  "install_status",
] as const;

// Special handling of state attributes per domain
export const STATE_DISPLAY_SPECIAL_CONTENT_DOMAINS: Record<
  string,
  (typeof STATE_DISPLAY_SPECIAL_CONTENT)[number][]
> = {
  timer: ["remaining_time"],
  update: ["install_status"],
};

// Attributes that should not be shown if their value is 0 */
export const HIDDEN_ZERO_ATTRIBUTES_DOMAINS: Record<string, string[]> = {
  valve: ["current_position"],
  cover: ["current_position"],
  fan: ["percentage"],
  light: ["brightness"],
};

export const DEFAULT_STATE_CONTENT_DOMAINS: Record<string, StateContent> = {
  climate: ["state", "current_temperature"],
  cover: ["state", "current_position"],
  fan: "percentage",
  humidifier: ["state", "current_humidity"],
  light: "brightness",
  timer: "remaining_time",
  update: "install_status",
  valve: ["state", "current_position"],
};

const NAME_CONTENT_TYPES = new Map<string, EntityNameType>([
  ["device_name", "device"],
  ["parent_device_name", "parent_device"],
  ["area_name", "area"],
  ["floor_name", "floor"],
]);

const TIMESTAMP_STATE_PROPS = ["last_updated", "last_changed"];

const TIMESTAMP_CONTENTS = [...TIMESTAMP_STATE_PROPS, "last_triggered"];

type TimestampDomainContent =
  string | { attribute: string; format: TimestampRenderingFormat };

const TIMESTAMP_DOMAIN_CONTENTS: Record<
  string,
  TimestampDomainContent[] | undefined
> = {
  calendar: ["start_time", "end_time"],
  input_datetime: ["timestamp"],
  sun: [
    "next_dawn",
    "next_dusk",
    "next_midnight",
    "next_noon",
    "next_rising",
    "next_setting",
  ],
  timer: [{ attribute: "finishes_at", format: "datetime" }],
};

const findTimestampDomainContent = (
  domain: string,
  content: string
): TimestampDomainContent | undefined =>
  TIMESTAMP_DOMAIN_CONTENTS[domain]?.find(
    (c) => (typeof c === "string" ? c : c.attribute) === content
  );

export const stateContentHasTimestamp = (
  entityId?: string,
  stateObj?: HassEntityState,
  content?: StateContent,
  states?: HassEntityStates
): boolean => {
  const contentArray = ensureArray(content);
  if (
    contentArray?.some((item) => {
      if (typeof item === "string") return false;
      if (item.attribute !== undefined) {
        return (
          TIMESTAMP_CONTENTS.includes(item.attribute) ||
          findTimestampDomainContent(
            computeDomain(item.entity),
            item.attribute
          ) !== undefined
        );
      }
      return stateContentHasTimestamp(
        item.entity,
        states?.[item.entity],
        "state"
      );
    })
  ) {
    return true;
  }
  if (
    content &&
    contentArray.some(
      (c) => typeof c === "string" && TIMESTAMP_CONTENTS.includes(c)
    )
  ) {
    return true;
  }
  if (!entityId) {
    return false;
  }
  const domain = computeDomain(entityId);
  if (!content || contentArray.includes("state")) {
    if (TIMESTAMP_STATE_DOMAINS.has(domain)) {
      return true;
    }
    if (stateObj) {
      const sensorDeviceClass =
        domain === "sensor" ? stateObj.attributes.device_class : "";
      if (SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(sensorDeviceClass)) {
        return true;
      }
    }
  }
  return (
    !!content &&
    contentArray.some(
      (c) =>
        typeof c === "string" &&
        findTimestampDomainContent(domain, c) !== undefined
    )
  );
};

@customElement("state-display")
class StateDisplay extends LitElement {
  @property({ attribute: false }) public stateObj!: HassEntityState;

  @property({ attribute: false }) public content?: StateContent;

  @property({ attribute: false }) public name?: string;

  @property({ attribute: false }) public timeFormat?: TimestampRenderingFormat;

  @property({ type: Boolean, attribute: "timestamp-tooltip" })
  public timestampTooltip = false;

  @property({ type: Boolean, attribute: "dash-unavailable" })
  public dashUnavailable?: boolean;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: StateDisplay, states) {
      return preserveUnchangedEntityStatesRecord(
        this._contentStates,
        getStateContentEntities(this.content, states)
      );
    },
    watch: ["content"],
  })
  private _contentStates?: HassEntityStates;

  protected createRenderRoot() {
    return this;
  }

  private _normalizeContent = memoizeOne(
    (content?: StateContent): StateContent | undefined =>
      content == null
        ? undefined
        : ensureArray(content).map((s) => {
            if (s === "last-updated") return "last_updated";
            if (s === "last-changed") return "last_changed";
            return s;
          })
  );

  private get _content(): StateContent {
    const domain = computeStateDomain(this.stateObj);
    return (
      this._normalizeContent(this.content) ??
      DEFAULT_STATE_CONTENT_DOMAINS[domain] ??
      "state"
    );
  }

  private _computeContent(
    content: string,
    formatters: HomeAssistantFormatters,
    i18n: HomeAssistantInternationalization,
    stateObj: HassEntityState,
    attributeOnly: boolean
  ): TemplateResult<1> | string | undefined {
    const domain = computeStateDomain(stateObj);

    if (!attributeOnly && content === "state") {
      const noValue =
        stateObj.state === UNAVAILABLE || stateObj.state === UNKNOWN;
      if (this.dashUnavailable && noValue) {
        return "—";
      }
      if (
        (SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(
          stateObj.attributes.device_class
        ) ||
          TIMESTAMP_STATE_DOMAINS.has(domain)) &&
        !noValue
      ) {
        return html`
          <hui-timestamp-display
            .ts=${new Date(stateObj.state)}
            .format=${
              this.timeFormat ||
              (stateObj.attributes.device_class === SENSOR_DEVICE_CLASS_UPTIME
                ? "total"
                : "relative")
            }
            capitalize
          ></hui-timestamp-display>
        `;
      }

      return formatters.formatEntityState(stateObj);
    }
    if (
      !attributeOnly &&
      content === "name" &&
      stateObj === this.stateObj &&
      this.name
    ) {
      return html`${this.name}`;
    }
    if (!attributeOnly && content === "entity-id") {
      return stateObj.entity_id;
    }
    const nameType = !attributeOnly && NAME_CONTENT_TYPES.get(content);
    if (nameType) {
      return (
        formatters.formatEntityName(stateObj, { type: nameType }) || undefined
      );
    }

    let relativeDateTime: string | number | undefined;
    const domainContent = findTimestampDomainContent(domain, content);

    if (!attributeOnly && TIMESTAMP_STATE_PROPS.includes(content)) {
      relativeDateTime = stateObj[content];
    } else if (domain === "input_datetime" && content === "timestamp") {
      relativeDateTime = stateObj.attributes.timestamp * 1000;
    } else if (
      TIMESTAMP_CONTENTS.includes(content) ||
      domainContent !== undefined
    ) {
      relativeDateTime = stateObj.attributes[content];
    }

    if (relativeDateTime || relativeDateTime === 0) {
      return html`<hui-timestamp-display
        .ts=${new Date(relativeDateTime)}
        .format=${
          this.timeFormat ||
          (typeof domainContent === "object" ? domainContent.format : undefined)
        }
        capitalize
        .tooltip=${this.timestampTooltip}
      ></hui-timestamp-display>`;
    }

    const specialContent = (STATE_DISPLAY_SPECIAL_CONTENT_DOMAINS[domain] ??
      []) as string[];

    if (!attributeOnly && specialContent.includes(content)) {
      if (content === "install_status") {
        return html`
          ${computeUpdateStateDisplay(
            stateObj as UpdateEntity,
            i18n.localize,
            i18n.locale,
            formatters.formatEntityState
          )}
        `;
      }
      if (content === "remaining_time") {
        import("./ha-timer-remaining-time");
        return html`
          <ha-timer-remaining-time
            .stateObj=${stateObj}
          ></ha-timer-remaining-time>
        `;
      }
    }

    const attribute = stateObj.attributes[content];

    if (
      attribute == null ||
      (HIDDEN_ZERO_ATTRIBUTES_DOMAINS[domain]?.includes(content) && !attribute)
    ) {
      return undefined;
    }

    return formatters.formatEntityAttributeValue(stateObj, content);
  }

  protected render() {
    const formatters = this._formatters;
    const i18n = this._i18n;

    if (!formatters || !i18n) {
      return nothing;
    }

    const stateObj = this.stateObj;
    const contents = ensureArray(this._content);

    const values = contents
      .map((item) => {
        const resolved = resolveStateContent(
          item,
          stateObj,
          this._contentStates
        );
        if (!resolved.stateObj) {
          return this.dashUnavailable
            ? "—"
            : i18n.localize("state.default.unavailable");
        }
        const value = this._computeContent(
          resolved.content,
          formatters,
          i18n,
          resolved.stateObj,
          typeof item !== "string" && item.attribute !== undefined
        );
        return typeof item === "string"
          ? value
          : (value ?? formatters.formatEntityState(resolved.stateObj));
      })
      .filter(Boolean);

    if (!values.length) {
      return html`${formatters.formatEntityState(stateObj)}`;
    }

    return join(values, STRINGS_SEPARATOR_DOT);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "state-display": StateDisplay;
  }
}
