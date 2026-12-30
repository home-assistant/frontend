import type { HassEntityState } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { assert } from "superstruct";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import {
  entityContentToParts,
  isEmptyEntityContent,
} from "../../../../common/entity/entity_content";
import "../../../../components/ha-form/ha-form";
import type { SchemaUnion } from "../../../../components/ha-form/types";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { SENSOR_TIMESTAMP_DEVICE_CLASSES } from "../../../../data/sensor";
import type { EntitiesCardEntityConfig } from "../../cards/types";
import type { LovelaceRowEditor } from "../../types";
import { entitiesConfigStruct } from "../structs/entities-struct";
import { DOMAIN_TO_ELEMENT_TYPE } from "../../create-element/create-row-element";
import { TIMESTAMP_STATE_DOMAINS } from "../../../../common/const";
import { stateContentHasDate } from "../../../../state-display/state-display";
import { entityContentHasTimestamp } from "../../../../components/entity/render-entity-value";
import { migrateSecondaryInfoConfig } from "../../common/entity-secondary-info-config";

@customElement("hui-generic-entity-row-editor")
export class HuiGenericEntityRowEditor
  extends LitElement
  implements LovelaceRowEditor
{
  @property({ attribute: false }) public schema?;

  @state() private _config?: EntitiesCardEntityConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState | null;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  public setConfig(config: EntitiesCardEntityConfig): void {
    const migratedConfig = migrateSecondaryInfoConfig(config);
    assert(migratedConfig, entitiesConfigStruct);
    this._config = migratedConfig;
  }

  private _schema = memoizeOne((showTimeFormat?: boolean, dateOnly = false) => {
    return [
      { name: "entity", required: true, selector: { entity: {} } },
      {
        name: "name",
        selector: { entity_name: {} },
        context: { entity: "entity" },
      },
      {
        name: "",
        type: "grid",
        schema: [
          {
            name: "icon",
            selector: {
              icon: {},
            },
            context: {
              icon_entity: "entity",
            },
          },
          {
            name: "color",
            selector: {
              ui_color: {
                include_state: true,
                include_none: true,
              },
            },
          },
        ],
      },
      {
        name: "secondary",
        selector: { ui_entity_content: {} },
        context: { entity: "entity" },
      },
      {
        name: "time_format",
        visible: showTimeFormat,
        selector: {
          ui_time_format: { date_only: dateOnly },
        },
      },
    ] as const;
  });

  protected render() {
    if (!this._config) {
      return nothing;
    }

    let schema = this.schema;
    if (!schema) {
      const entity = this._config.entity;
      const domain = entity ? computeDomain(entity) : "";
      const simpleEntity =
        (DOMAIN_TO_ELEMENT_TYPE[domain] ||
          DOMAIN_TO_ELEMENT_TYPE["_domain_not_found"]) === "simple";
      const secondaryParts = entityContentToParts(this._config.secondary, []);
      const showTimeFormat =
        entityContentHasTimestamp(
          entity,
          this._stateObj ?? undefined,
          secondaryParts
        ) ||
        (simpleEntity
          ? TIMESTAMP_STATE_DOMAINS.has(domain)
          : domain === "event" ||
            (domain === "sensor" &&
              SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(
                this._stateObj?.attributes.device_class
              )));
      // Only the sensor row shows a date as text, the other rows edit it
      const hasDate =
        domain === "sensor" &&
        stateContentHasDate(entity, this._stateObj ?? undefined);
      schema = this._schema(
        showTimeFormat || hasDate,
        hasDate && !showTimeFormat
      );
    }

    return html`
      <ha-form
        .data=${this._config}
        .schema=${schema}
        .computeLabel=${this._computeLabelCallback(this._localize)}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const config: EntitiesCardEntityConfig = { ...ev.detail.value };
    if (
      config.secondary === undefined ||
      isEmptyEntityContent(config.secondary)
    ) {
      delete config.secondary;
    }
    fireEvent(this, "config-changed", { config });
  }

  private _computeLabelCallback = memoizeOne(
    (localize: LocalizeFunc) =>
      (schema: SchemaUnion<ReturnType<typeof this._schema>>) =>
        schema.name === "secondary"
          ? localize(`ui.panel.lovelace.editor.card.entity-row.${schema.name}`)
          : localize(`ui.panel.lovelace.editor.card.generic.${schema.name}`)
  );
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-generic-entity-row-editor": HuiGenericEntityRowEditor;
  }
}
