import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import memoizeOne from "memoize-one";
import { fireEvent } from "../../common/dom/fire_event";
import {
  entityContentToEntityName,
  entityNameToContent,
  type EntityContent,
  type EntityContentType,
} from "../../common/entity/entity_content";
import type { EntityNameItem } from "../../common/entity/entity_name_config";
import type { EntityNameSelector } from "../../data/selector";
import type { ValueChangedEvent } from "../../types";
import "../entity/ha-entity-content-picker";

type EntityNameValue = string | EntityNameItem | EntityNameItem[];

const NAME_TYPES: readonly EntityContentType[] = ["name"];

const NAME_AND_TEXT_TYPES: readonly EntityContentType[] = ["name", "text"];

const contentToNameValue = (
  content: EntityContent | undefined
): EntityNameValue | undefined => {
  if (content === undefined) {
    return undefined;
  }
  const name = entityContentToEntityName(content);
  if (name === undefined) {
    return "";
  }
  if (typeof name === "string" || name.length !== 1) {
    return name;
  }
  const item = name[0];
  if (item.type === "text") {
    return item.text;
  }
  return item;
};

@customElement("ha-selector-entity_name")
export class HaSelectorEntityName extends LitElement {
  @property({ attribute: false }) public selector!: EntityNameSelector;

  @property({ attribute: false }) public value?: EntityNameValue;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = true;

  @property({ attribute: false }) public context?: {
    entity?: string;
  };

  private _toContent = memoizeOne(entityNameToContent);

  protected render() {
    const config = this.selector.entity_name;
    const allowCustom = config?.allow_custom ?? true;
    return html`
      <ha-entity-content-picker
        .entityId=${config?.entity_id || this.context?.entity}
        .value=${this._toContent(this.value)}
        .types=${allowCustom ? NAME_AND_TEXT_TYPES : NAME_TYPES}
        .defaultContent=${"name"}
        .label=${this.label}
        .helper=${this.helper}
        .disabled=${this.disabled}
        .required=${this.required}
        @value-changed=${this._valueChanged}
      ></ha-entity-content-picker>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<EntityContent | undefined>) {
    ev.stopPropagation();
    const value = contentToNameValue(ev.detail.value);
    fireEvent(this, "value-changed", { value });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-entity_name": HaSelectorEntityName;
  }
}
