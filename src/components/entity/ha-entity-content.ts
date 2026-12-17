import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import {
  getDefaultStateContentParts,
  isEmptyEntityContent,
  isEntityContentPartSupported,
  removeEmptyEntityContentParts,
  type EntityContent,
  type EntityContentDefault,
  type EntityContentPart,
  type EntityContentValuePart,
} from "../../common/entity/entity_content";
import { formatEntityContent } from "../../common/entity/format_entity_content";
import {
  formattersContext,
  internationalizationContext,
} from "../../data/context";
import {
  renderEntityAttribute,
  renderEntityState,
  type EntityValue,
  type EntityValueOptions,
} from "./render-entity-value";

@customElement("ha-entity-content")
export class HaEntityContent extends LitElement {
  @property({ attribute: false }) public stateObj!: HassEntityState;

  @property({ attribute: false }) public content?: EntityContent;

  @property({ attribute: "default-content" })
  public defaultContent?: EntityContentDefault;

  @property({ attribute: false }) public timeFormat?: string;

  @property({ type: Boolean, attribute: "dash-unavailable" })
  public dashUnavailable = false;

  @property({ type: Boolean, attribute: "timestamp-tooltip" })
  public timestampTooltip = false;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  protected createRenderRoot() {
    return this;
  }

  private _computeName(
    part: Extract<EntityContentPart, { type: "name" }>,
    parts: EntityContentPart[],
    options: EntityValueOptions
  ): string | undefined {
    const formatters = options.formatters;
    const name = formatters.formatEntityName(this.stateObj, {
      type: part.name,
    });
    if (!name) {
      return undefined;
    }
    const lineHasDevice = parts.some(
      (other) => other.type === "name" && other.name === "device"
    );
    if (part.name !== "entity" || !lineHasDevice) {
      return name;
    }
    const deviceName = formatters.formatEntityName(this.stateObj, {
      type: "device",
    });
    if (name === deviceName) {
      return undefined;
    }
    return name;
  }

  private _computeValue(
    part: EntityContentValuePart,
    parts: EntityContentPart[],
    options: EntityValueOptions
  ): EntityValue | undefined {
    if (part.type === "name") {
      return this._computeName(part, parts, options);
    }
    if (part.type === "entity_id") {
      return this.stateObj.entity_id;
    }
    if (part.type === "attribute") {
      return renderEntityAttribute(this.stateObj, part.attribute, options);
    }
    const domain = computeStateDomain(this.stateObj);
    if (!isEntityContentPartSupported(part, domain)) {
      return undefined;
    }
    return renderEntityState(this.stateObj, part.state ?? "state", options);
  }

  private _getParts(): EntityContentPart[] | undefined {
    if (Array.isArray(this.content)) {
      return removeEmptyEntityContentParts(this.content);
    }
    if (this.defaultContent === "state") {
      const domain = computeStateDomain(this.stateObj);
      return getDefaultStateContentParts(domain);
    }
    return undefined;
  }

  protected render() {
    const formatters = this._formatters;
    const i18n = this._i18n;

    if (!formatters || !i18n || !this.stateObj) {
      return nothing;
    }

    if (isEmptyEntityContent(this.content)) {
      return nothing;
    }

    if (typeof this.content === "string") {
      return this.content;
    }

    if (this.content === undefined && this.defaultContent === "name") {
      return formatters.formatEntityName(this.stateObj, undefined);
    }

    const content = this._getParts();

    if (!content) {
      return nothing;
    }

    const options: EntityValueOptions = {
      formatters,
      i18n,
      timeFormat: this.timeFormat,
      dashUnavailable: this.dashUnavailable,
      timestampTooltip: this.timestampTooltip,
    };

    return formatEntityContent(this.stateObj, content, (part) =>
      this._computeValue(part, content, options)
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-entity-content": HaEntityContent;
  }
}
