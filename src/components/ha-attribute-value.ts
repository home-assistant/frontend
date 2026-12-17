import type { ContextType } from "@lit/context";
import { initialState } from "@lit/task";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../common/decorators/consume";
import { AsyncValueTask } from "../common/controllers/async-value-task";
import {
  formatAttributeOptionList,
  isStructuredAttributeValue,
} from "../common/entity/attribute_value";
import { valueFromParts } from "../common/entity/value_parts";
import { formattersContext } from "../data/context";

@customElement("ha-attribute-value")
class HaAttributeValue extends LitElement {
  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: ContextType<typeof formattersContext>;

  @property({ attribute: false }) public stateObj?: HassEntityState;

  @property() public attribute!: string;

  @property({ type: Boolean, attribute: "hide-unit" }) public hideUnit = false;

  private _yamlTask = new AsyncValueTask(this, {
    task: async ([attributeValue]) => {
      if (!isStructuredAttributeValue(attributeValue)) {
        return initialState;
      }
      const { dump } = await import("js-yaml");
      return dump(attributeValue);
    },
    args: () => [this.stateObj?.attributes[this.attribute]] as const,
  });

  protected render() {
    if (!this.stateObj) {
      return nothing;
    }
    const attributeValue = this.stateObj.attributes[this.attribute];

    if (typeof attributeValue === "string") {
      // URL handling
      if (attributeValue.startsWith("http")) {
        try {
          // If invalid URL, exception will be raised
          const url = new URL(attributeValue);
          if (url.protocol === "http:" || url.protocol === "https:") {
            return html`
              <a
                target="_blank"
                rel="noopener noreferrer"
                href=${attributeValue}
              >
                ${attributeValue}
              </a>
            `;
          }
        } catch {
          // Nothing to do here
        }
      }
    }

    if (isStructuredAttributeValue(attributeValue)) {
      return html`<pre>${this._yamlTask.value ?? ""}</pre>`;
    }

    // Options-list attributes (effect_list, preset_modes, …) translated through
    // their value attribute, or the main state for lists like hvac_modes.
    const optionList = formatAttributeOptionList(
      this.stateObj,
      this.attribute,
      this._formatters!
    );
    if (optionList !== undefined) {
      return optionList;
    }

    if (this.hideUnit) {
      const parts = this._formatters!.formatEntityAttributeValueToParts(
        this.stateObj!,
        this.attribute
      );
      return valueFromParts(parts);
    }

    return this._formatters!.formatEntityAttributeValue(
      this.stateObj!,
      this.attribute
    );
  }

  static styles = css`
    pre {
      font-family: inherit;
      font-size: inherit;
      margin: 0;
      overflow-wrap: break-word;
      white-space: pre-line;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-attribute-value": HaAttributeValue;
  }
}
