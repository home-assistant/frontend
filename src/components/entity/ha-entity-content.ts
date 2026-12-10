import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import {
  getDefaultStateContentItems,
  isEmptyEntityContent,
  isEntityContentItemSupported,
  removeEmptyEntityContentItems,
  type EntityContent,
  type EntityContentDefault,
  type EntityContentItem,
  type EntityContentValueItem,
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
    item: Extract<EntityContentItem, { type: "name" }>,
    items: EntityContentItem[],
    options: EntityValueOptions
  ): string | undefined {
    const formatters = options.formatters;
    const name = formatters.formatEntityName(this.stateObj, {
      type: item.name,
    });
    if (!name) {
      return undefined;
    }
    const lineHasDevice = items.some(
      (other) => other.type === "name" && other.name === "device"
    );
    if (item.name !== "entity" || !lineHasDevice) {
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
    item: EntityContentValueItem,
    items: EntityContentItem[],
    options: EntityValueOptions
  ): EntityValue | undefined {
    if (item.type === "name") {
      return this._computeName(item, items, options);
    }
    if (item.type === "entity_id") {
      return this.stateObj.entity_id;
    }
    if (item.type === "attribute") {
      return renderEntityAttribute(this.stateObj, item.attribute, options);
    }
    const domain = computeStateDomain(this.stateObj);
    if (!isEntityContentItemSupported(item, domain)) {
      return undefined;
    }
    return renderEntityState(this.stateObj, item.state ?? "state", options);
  }

  private _getItems(): EntityContentItem[] | undefined {
    if (Array.isArray(this.content)) {
      return removeEmptyEntityContentItems(this.content);
    }
    if (this.defaultContent === "state") {
      const domain = computeStateDomain(this.stateObj);
      return getDefaultStateContentItems(domain);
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

    const content = this._getItems();

    if (!content) {
      return nothing;
    }

    const options: EntityValueOptions = {
      formatters,
      i18n,
      timeFormat: this.timeFormat,
    };

    return formatEntityContent(this.stateObj, content, (item) =>
      this._computeValue(item, content, options)
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-entity-content": HaEntityContent;
  }
}
