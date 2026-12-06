import type { CSSResultGroup } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { assert, assign, object, optional, string } from "superstruct";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import { isFireRiskEntity } from "../../../../data/fire-risk";
import type { HomeAssistant } from "../../../../types";
import type { FireRiskCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { configElementStyle } from "./config-elements-style";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entity: optional(string()),
    title: optional(string()),
  })
);

@customElement("hui-fire-risk-card-editor")
export class HuiFireRiskCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false })
  public hass?: HomeAssistant;

  @state()
  private _config?: FireRiskCardConfig;

  public setConfig(config: FireRiskCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  protected render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    const includeEntities = Object.values(this.hass.states)
      .filter(isFireRiskEntity)
      .map((entity) => entity.entity_id);

    const schema = [
      {
        name: "entity",
        required: true,
        selector: {
          entity: {
            domain: "sensor",
            include_entities: includeEntities,
          },
        },
      },
      {
        name: "title",
        selector: {
          text: {},
        },
      },
    ] as const satisfies readonly HaFormSchema[];

    return html`
      <ha-form
        .data=${this._config}
        .schema=${schema}
        .computeLabel=${this._computeLabel}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _computeLabel = (schema: HaFormSchema): string =>
    schema.name === "entity"
      ? this.hass!.localize("ui.panel.lovelace.editor.card.generic.entity")
      : this.hass!.localize("ui.panel.lovelace.editor.card.generic.title");

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();

    fireEvent(this, "config-changed", {
      config: ev.detail.value,
    });
  }

  static get styles(): CSSResultGroup {
    return configElementStyle;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-fire-risk-card-editor": HuiFireRiskCardEditor;
  }
}
