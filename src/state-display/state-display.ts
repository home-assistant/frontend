import memoizeOne from "memoize-one";
import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { join } from "lit/directives/join";
import { ensureArray } from "../common/array/ensure-array";
import { consume } from "../common/decorators/consume";
import type { EntityNameType } from "../common/entity/compute_entity_name_display";
import { computeStateDomain } from "../common/entity/compute_state_domain";
import { hasDateState } from "../common/entity/parse_date_state";
import {
  STRINGS_SEPARATOR_DOT,
  TIMESTAMP_STATE_DOMAINS,
} from "../common/const";
import {
  formattersContext,
  internationalizationContext,
} from "../data/context";
import { SENSOR_TIMESTAMP_DEVICE_CLASSES } from "../data/sensor";
import { computeDomain } from "../common/entity/compute_domain";
import { getDefaultStateContentParts } from "../common/entity/entity_content";
import { entityContentToStateContent } from "../common/entity/legacy_state_content";
import {
  findTimestampDomainContent,
  renderEntityAttribute,
  renderEntityState,
  TIMESTAMP_ATTRIBUTES,
  type EntityValue,
  type EntityValueOptions,
} from "../components/entity/render-entity-value";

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

type StateContent = string | string[];

const NAME_CONTENT_TYPES = new Map<string, EntityNameType>([
  ["device_name", "device"],
  ["parent_device_name", "parent_device"],
  ["area_name", "area"],
  ["floor_name", "floor"],
]);

const TIMESTAMP_STATE_PROPS = ["last_updated", "last_changed"] as const;

type TimestampStateProp = (typeof TIMESTAMP_STATE_PROPS)[number];

const TIMESTAMP_CONTENTS: string[] = [
  ...TIMESTAMP_STATE_PROPS,
  ...TIMESTAMP_ATTRIBUTES,
];

const isTimestampStateProp = (content: string): content is TimestampStateProp =>
  (TIMESTAMP_STATE_PROPS as readonly string[]).includes(content);

export const stateContentHasDate = (
  entityId?: string,
  stateObj?: HassEntityState,
  content?: StateContent
): boolean =>
  !!entityId &&
  !!stateObj &&
  hasDateState(stateObj) &&
  (!content || ensureArray(content).includes("state"));

export const stateContentHasTimestamp = (
  entityId?: string,
  stateObj?: HassEntityState,
  content?: StateContent
): boolean => {
  const contentArray = ensureArray(content);
  if (content && contentArray.some((c) => TIMESTAMP_CONTENTS.includes(c))) {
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
      (c) => findTimestampDomainContent(domain, c) !== undefined
    )
  );
};

@customElement("state-display")
class StateDisplay extends LitElement {
  @property({ attribute: false }) public stateObj!: HassEntityState;

  @property({ attribute: false }) public content?: StateContent;

  @property({ attribute: false }) public name?: string;

  @property({ attribute: false }) public timeFormat?: string;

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
    const content = this._normalizeContent(this.content);
    if (content !== undefined) {
      return content;
    }
    const domain = computeStateDomain(this.stateObj);
    const defaultParts = getDefaultStateContentParts(domain);
    return entityContentToStateContent(defaultParts);
  }

  private _computeContent(
    content: string,
    options: EntityValueOptions
  ): EntityValue | undefined {
    const stateObj = this.stateObj;

    if (content === "state") {
      return renderEntityState(stateObj, "state", options);
    }
    if (content === "name" && this.name) {
      return html`${this.name}`;
    }
    if (content === "entity-id") {
      return stateObj.entity_id;
    }
    const nameType = NAME_CONTENT_TYPES.get(content);
    if (nameType) {
      return (
        options.formatters.formatEntityName(stateObj, { type: nameType }) ||
        undefined
      );
    }
    if (isTimestampStateProp(content) && stateObj[content]) {
      return renderEntityState(stateObj, content, options);
    }
    const domain = computeStateDomain(stateObj);
    const specialContent = STATE_DISPLAY_SPECIAL_CONTENT_DOMAINS[domain]?.find(
      (special) => special === content
    );
    if (specialContent) {
      return renderEntityState(stateObj, specialContent, options);
    }
    return renderEntityAttribute(stateObj, content, options);
  }

  protected render() {
    const formatters = this._formatters;
    const i18n = this._i18n;

    if (!formatters || !i18n) {
      return nothing;
    }

    const stateObj = this.stateObj;
    const contents = ensureArray(this._content);
    const options: EntityValueOptions = {
      formatters,
      i18n,
      timeFormat: this.timeFormat,
      timestampTooltip: this.timestampTooltip,
      dashUnavailable: this.dashUnavailable,
    };

    const values = contents
      .map((content) => this._computeContent(content, options))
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
