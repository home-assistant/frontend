import type {
  HassEntityStates,
  HassEntityState,
} from "home-assistant-js-websocket";
import { html, LitElement } from "lit";
import { property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { assert, literal, number, object, optional, string } from "superstruct";
import { consume } from "../../../../../common/decorators/consume";
import {
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-form/ha-form";
import type {
  SchemaUnion,
  HaFormSchema,
} from "../../../../../components/ha-form/types";
import { formattersContext, statesContext } from "../../../../../data/context";
import { NON_NUMERIC_ATTRIBUTES } from "../../../../../data/entity/entity_attributes";
import type { HomeAssistantFormatters } from "../../../../../types";
import type {
  NumericStateCondition,
  StateCondition,
} from "../../../common/validate-condition";
import type { ConditionsEntityContext } from "../context";
import { conditionsEntityContext } from "../context";
import {
  CURRENT_ENTITY_ID,
  currentEntityOption,
} from "../current-entity-option";

const numericStateConditionStruct = object({
  condition: literal("numeric_state"),
  entity: optional(string()),
  attribute: optional(string()),
  above: optional(number()),
  below: optional(number()),
});

interface NumericStateConditionData {
  condition: "numeric_state";
  entity?: string;
  attribute?: string;
  above?: number | string;
  below?: number | string;
}

// Base for the entity-filter (no-entity) numeric_state editor. Not registered
// itself; dashboard editing uses the automation condition editor.
export class HaCardConditionNumericState extends LitElement {
  @property({ attribute: false }) public condition!: NumericStateCondition;

  @property({ type: Boolean }) public disabled = false;

  @state()
  @consume({ context: conditionsEntityContext, subscribe: true })
  private _entityContext?: ConditionsEntityContext;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, Record<string, HassEntityState>>({
    transformer: function (this: HaCardConditionNumericState, states) {
      const ctx = this._entityContext;
      const next: Record<string, HassEntityState> = {};
      for (const id of [
        this.condition?.entity,
        ctx?.mode === "current" ? ctx.entityId : undefined,
      ]) {
        if (id && states?.[id]) {
          next[id] = states[id];
        }
      }
      return preserveUnchangedEntityStatesRecord(this._stateObjs, next);
    },
    watch: ["condition", "_entityContext"],
  })
  private _stateObjs?: Record<string, HassEntityState>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName?: HomeAssistantFormatters["formatEntityName"];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public static get defaultConfig(): NumericStateCondition {
    return { condition: "numeric_state", entity: "" };
  }

  protected static validateUIConfig(condition: StateCondition) {
    return assert(condition, numericStateConditionStruct);
  }

  private _schema = memoizeOne(
    (
      localize: LocalizeFunc,
      currentEntityId: string | undefined,
      currentEntityName: string | undefined,
      useCurrentEntity: boolean,
      filterEntityIds: string[] | undefined,
      unit: string | undefined
    ) => {
      const showEntityPicker = filterEntityIds === undefined;
      const currentEntityOpt = currentEntityId
        ? currentEntityOption(localize, currentEntityId, currentEntityName)
        : undefined;
      const fixedEntityIds =
        filterEntityIds ??
        (useCurrentEntity && currentEntityId ? [currentEntityId] : undefined);

      return [
        ...(showEntityPicker
          ? [
              {
                name: "entity",
                selector: {
                  entity: {
                    extra_options: currentEntityOpt
                      ? [currentEntityOpt]
                      : undefined,
                  },
                },
              },
            ]
          : []),
        {
          name: "attribute",
          selector: {
            attribute: {
              hide_attributes: NON_NUMERIC_ATTRIBUTES,
              entity_id: fixedEntityIds,
            },
          },
          context: { filter_entity: "entity" },
        },
        {
          name: "",
          type: "grid",
          schema: [
            {
              name: "above",
              selector: {
                number: { step: "any", mode: "box", unit_of_measurement: unit },
              },
            },
            {
              name: "below",
              selector: {
                number: { step: "any", mode: "box", unit_of_measurement: unit },
              },
            },
          ],
        },
      ] as const satisfies readonly HaFormSchema[];
    }
  );

  protected render() {
    const ctx = this._entityContext;
    const currentEntityId = ctx?.mode === "current" ? ctx.entityId : undefined;
    const filterEntityIds = ctx?.mode === "filter" ? ctx.entityIds : undefined;
    const useCurrentEntity =
      currentEntityId !== undefined && !this.condition.entity;

    const selectedEntityId = useCurrentEntity
      ? currentEntityId
      : this.condition.entity;
    const stateObj = selectedEntityId
      ? this._stateObjs?.[selectedEntityId]
      : undefined;
    const currentStateObj = currentEntityId
      ? this._stateObjs?.[currentEntityId]
      : undefined;
    const currentEntityName = currentStateObj
      ? this._formatEntityName?.(currentStateObj)
      : undefined;

    const unit = this.condition.attribute
      ? undefined
      : stateObj?.attributes.unit_of_measurement;

    const data: NumericStateConditionData = {
      ...this.condition,
      entity: useCurrentEntity ? CURRENT_ENTITY_ID : this.condition.entity,
    };

    return html`
      <ha-form
        .data=${data}
        .schema=${this._schema(
          this._localize,
          currentEntityId,
          currentEntityName,
          useCurrentEntity,
          filterEntityIds,
          unit
        )}
        .disabled=${this.disabled}
        @value-changed=${this._valueChanged}
        .computeLabel=${this._computeLabelCallback}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const data = { ...ev.detail.value } as NumericStateConditionData;
    const { entity, ...rest } = data;

    const isCurrentEntity = entity === CURRENT_ENTITY_ID;

    const condition: NumericStateCondition = {
      ...rest,
      ...(!isCurrentEntity && entity ? { entity } : {}),
    };

    if (!condition.attribute) {
      delete condition.attribute;
    }

    fireEvent(this, "value-changed", { value: condition });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ): string => {
    switch (schema.name) {
      case "entity":
        return this._localize("ui.components.entity.entity-picker.entity");
      case "attribute":
        return this._localize(
          "ui.panel.lovelace.editor.condition-editor.condition.numeric_state.attribute"
        );
      case "below":
      case "above":
        return this._localize(
          `ui.panel.lovelace.editor.condition-editor.condition.numeric_state.${schema.name}`
        );
      default:
        return "";
    }
  };
}
