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
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { ValueChangedEvent } from "../../../../types";
import {
  DEFAULT_CONFIG,
  DISPLAY_TYPES,
  migrateLegacyEntityBadgeConfig,
} from "../../badges/hui-entity-badge";
import type { EntityBadgeConfig } from "../../badges/types";
import type { LovelaceBadgeEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceBadgeConfig } from "../structs/base-badge-struct";
import { entityNameStruct } from "../structs/entity-name-struct";
import { configElementStyle } from "./config-elements-style";
import {
  badgeContentConfigFromForm,
  badgeContentFormData,
  badgeContentSchema,
} from "./content-schema";
import { entityInteractionsSchema } from "./interactions-schema";
import {
  stateContentHasDate,
  stateContentHasTimestamp,
} from "../../../../state-display/state-display";
import { timeFormatConfigStruct } from "../../components/types";

const badgeConfigStruct = assign(
  baseLovelaceBadgeConfig,
  object({
    entity: optional(string()),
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
      ...migrateLegacyEntityBadgeConfig(config),
    };
  }

  private _schema = memoizeOne(
    (showTimeFormat: boolean, dateOnly: boolean) =>
      [
        { name: "entity", selector: { entity: {} } },
        badgeContentSchema(showTimeFormat, dateOnly),
        entityInteractionsSchema(),
      ] as const satisfies readonly HaFormSchema[]
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.badge.entity")
  );

  private _formData = memoizeOne(badgeContentFormData<EntityBadgeConfig>);

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const entityId = this._config!.entity;

    const showTimeFormat =
      !!entityId &&
      stateContentHasTimestamp(
        entityId,
        this._stateObj,
        this._config.state_content
      );
    const hasDate =
      !!entityId &&
      stateContentHasDate(entityId, this._stateObj, this._config.state_content);

    const schema = this._schema(
      showTimeFormat || hasDate,
      hasDate && !showTimeFormat
    );

    const translations = this._translations(this._localize);

    const data = this._formData(this._config);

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

    const config = badgeContentConfigFromForm(ev.detail.value);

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
