import { mdiPalette, mdiTune } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  array,
  assert,
  assign,
  boolean,
  enums,
  object,
  optional,
  string,
  union,
} from "superstruct";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import {
  entityContentToParts,
  getDefaultStateContentParts,
} from "../../../../common/entity/entity_content";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import {
  entityContentHasDate,
  entityContentHasTimestamp,
} from "../../../../components/entity/render-entity-value";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { ValueChangedEvent } from "../../../../types";
import { migrateEntityBadgeConfig } from "../../badges/entity-badge-helpers";
import { DEFAULT_CONFIG, DISPLAY_TYPES } from "../../badges/hui-entity-badge";
import type { EntityBadgeConfig } from "../../badges/types";
import type { LovelaceBadgeEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceBadgeConfig } from "../structs/base-badge-struct";
import { entityContentStruct } from "../structs/entity-content-struct";
import { entityNameStruct } from "../structs/entity-name-struct";
import { configElementStyle } from "./config-elements-style";
import { colorSchema } from "./content-schema";
import { entityInteractionsSchema } from "./interactions-schema";
import { timeFormatConfigStruct } from "../../components/types";

const badgeConfigStruct = assign(
  baseLovelaceBadgeConfig,
  object({
    entity: optional(string()),
    label: optional(entityContentStruct),
    content: optional(entityContentStruct),
    display_type: optional(enums(DISPLAY_TYPES)),
    name: optional(entityNameStruct),
    icon: optional(string()),
    state_content: optional(union([string(), array(string())])),
    color: optional(string()),
    show_name: optional(boolean()),
    show_state: optional(boolean()),
    show_icon: optional(boolean()),
    show_entity_picture: optional(boolean()),
    tap_action: optional(actionConfigStruct),
    hold_action: optional(actionConfigStruct),
    double_tap_action: optional(actionConfigStruct),
    time_format: optional(timeFormatConfigStruct),
    image: optional(string()), // For old badge config support
  })
);

@customElement("hui-entity-badge-editor")
export class HuiEntityBadgeEditor
  extends LitElement
  implements LovelaceBadgeEditor
{
  @state() private _config?: EntityBadgeConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  public setConfig(config: EntityBadgeConfig): void {
    assert(config, badgeConfigStruct);
    this._config = {
      ...DEFAULT_CONFIG,
      ...migrateEntityBadgeConfig(config),
    };
  }

  private _schema = memoizeOne(
    (showTimeFormat: boolean, dateOnly: boolean) =>
      [
        { name: "entity", selector: { entity: {} } },
        {
          name: "label",
          selector: {
            ui_entity_content: {
              drag_group: "badge-content",
            },
          },
          context: { entity: "entity" },
        },
        {
          name: "content",
          selector: {
            ui_entity_content: {
              default_content: "state",
              drag_group: "badge-content",
            },
          },
          context: { entity: "entity" },
        },
        {
          name: "time_format",
          visible: showTimeFormat,
          selector: {
            ui_time_format: { date_only: dateOnly },
          },
        },
        {
          name: "icon_color",
          type: "expandable",
          flatten: true,
          iconPath: mdiPalette,
          schema: [
            {
              name: "",
              type: "grid",
              schema: [
                {
                  name: "icon",
                  selector: { icon: {} },
                  context: { icon_entity: "entity" },
                },
                colorSchema,
              ],
            },
          ],
        },
        {
          name: "more",
          type: "expandable",
          flatten: true,
          iconPath: mdiTune,
          schema: [
            { name: "show_icon", selector: { boolean: {} } },
            {
              name: "show_entity_picture",
              visible: [
                { field: "show_icon", operator: "not_eq", value: false },
              ],
              selector: { boolean: {} },
            },
          ],
        },
        entityInteractionsSchema(),
      ] as const satisfies readonly HaFormSchema[]
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.badge.entity")
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = this._config;

    const entityId = data.entity;
    const stateObj = this._stateObj;

    const defaultContentParts = entityId
      ? getDefaultStateContentParts(computeDomain(entityId))
      : [];
    const lines = [
      entityContentToParts(data.label, []),
      entityContentToParts(data.content, defaultContentParts),
    ];

    const hasTimestamp = lines.some((parts) =>
      entityContentHasTimestamp(entityId, stateObj, parts)
    );
    const hasDate = lines.some((parts) =>
      entityContentHasDate(stateObj, parts)
    );

    const schema = this._schema(
      hasTimestamp || hasDate,
      hasDate && !hasTimestamp
    );

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${schema}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<EntityBadgeConfig>): void {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }

    const config = { ...ev.detail.value };

    if (config.label === undefined) {
      delete config.label;
    }

    if (config.content === undefined) {
      delete config.content;
    }

    fireEvent(this, "config-changed", { config });
  }

  static get styles() {
    return [
      configElementStyle,
      css`
        .container {
          display: flex;
          flex-direction: column;
        }
        ha-form {
          display: block;
          margin-bottom: 24px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-entity-badge-editor": HuiEntityBadgeEditor;
  }
}
