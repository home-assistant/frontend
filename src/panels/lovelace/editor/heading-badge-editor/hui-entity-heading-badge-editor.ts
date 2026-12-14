import { ContextProvider } from "@lit/context";
import { mdiEye, mdiGestureTap, mdiPalette } from "@mdi/js";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  any,
  array,
  assert,
  boolean,
  object,
  optional,
  string,
  union,
} from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { ValueChangedEvent } from "../../../../types";
import type { VisibilityCondition } from "../../common/validate-condition";
import { migrateEntityHeadingBadgeConfig } from "../../heading-badges/entity-heading-badge-helpers";
import { DEFAULT_CONFIG } from "../../heading-badges/hui-entity-heading-badge";
import type { EntityHeadingBadgeConfig } from "../../heading-badges/types";
import type { LovelaceGenericElementEditor } from "../../types";
import { ACTION_RELATED_CONTEXT } from "../../components/hui-action-editor";
import { conditionsEntityContext } from "../conditions/context";
import "../conditions/ha-card-conditions-editor";
import { configElementStyle } from "../config-elements/config-elements-style";
import { editorTranslations } from "../editor-translations";
import { actionConfigStruct } from "../structs/action-struct";
import { entityContentStruct } from "../structs/entity-content-struct";
import { entityNameStruct } from "../structs/entity-name-struct";

const entityConfigStruct = object({
  type: optional(string()),
  entity: optional(string()),
  content: optional(entityContentStruct),
  name: optional(entityNameStruct),
  icon: optional(string()),
  state_content: optional(union([string(), array(string())])),
  show_state: optional(boolean()),
  show_icon: optional(boolean()),
  color: optional(string()),
  tap_action: optional(actionConfigStruct),
  hold_action: optional(actionConfigStruct),
  double_tap_action: optional(actionConfigStruct),
  visibility: optional(array(any())),
});

const SCHEMA = [
  {
    name: "entity",
    selector: { entity: {} },
  },
  {
    name: "content",
    selector: {
      ui_entity_content: {
        default_content: "state",
      },
    },
    context: { entity: "entity" },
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
          {
            name: "color",
            selector: {
              ui_color: {
                default_color: "none",
                include_state: true,
                include_none: true,
              },
            },
          },
        ],
      },
      { name: "show_icon", selector: { boolean: {} } },
    ],
  },
  {
    name: "interactions",
    type: "expandable",
    flatten: true,
    iconPath: mdiGestureTap,
    schema: [
      {
        name: "tap_action",
        selector: {
          ui_action: {
            default_action: "none",
          },
        },
        context: ACTION_RELATED_CONTEXT,
      },
      {
        name: "",
        type: "optional_actions",
        flatten: true,
        schema: (["hold_action", "double_tap_action"] as const).map(
          (action) => ({
            name: action,
            selector: {
              ui_action: {
                default_action: "none" as const,
              },
            },
            context: ACTION_RELATED_CONTEXT,
          })
        ),
      },
    ],
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-heading-entity-editor")
export class HuiHeadingEntityEditor
  extends LitElement
  implements LovelaceGenericElementEditor
{
  @property({ type: Boolean }) public preview = false;

  @state() private _config?: EntityHeadingBadgeConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  private _contextProvider = new ContextProvider(this, {
    context: conditionsEntityContext,
    initialValue: undefined,
  });

  public setConfig(config: EntityHeadingBadgeConfig): void {
    assert(config, entityConfigStruct);
    this._config = {
      ...DEFAULT_CONFIG,
      ...migrateEntityHeadingBadgeConfig(config),
    };
  }

  protected willUpdate(changedProperties: PropertyValues): void {
    if (changedProperties.has("_config")) {
      this._contextProvider.setValue(
        this._config?.entity
          ? { mode: "current", entityId: this._config.entity }
          : undefined
      );
    }
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.heading.entity_config"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    const conditions = this._config.visibility ?? [];
    return html`
      <ha-form
        .data=${this._config}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
      <ha-expansion-panel outlined>
        <ha-svg-icon slot="leading-icon" .path=${mdiEye}></ha-svg-icon>
        <h3 slot="header">
          ${this._localize(
            "ui.panel.lovelace.editor.card.heading.entity_config.visibility"
          )}
        </h3>
        <div class="content">
          <p class="intro">
            ${this._localize(
              "ui.panel.lovelace.editor.card.heading.entity_config.visibility_explanation"
            )}
          </p>
          <ha-card-conditions-editor
            .conditions=${conditions}
            @value-changed=${this._conditionChanged}
          >
          </ha-card-conditions-editor>
        </div>
      </ha-expansion-panel>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<EntityHeadingBadgeConfig>): void {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }

    const config = { ...ev.detail.value };

    if (config.content === undefined) {
      delete config.content;
    }

    fireEvent(this, "config-changed", { config });
  }

  private _conditionChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }

    const conditions = ev.detail.value as VisibilityCondition[];

    const newConfig: EntityHeadingBadgeConfig = {
      ...this._config,
      visibility: conditions,
    };
    if (newConfig.visibility?.length === 0) {
      delete newConfig.visibility;
    }

    fireEvent(this, "config-changed", { config: newConfig });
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
        .intro {
          margin: 0;
          color: var(--secondary-text-color);
          margin-bottom: 8px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-heading-entity-editor": HuiHeadingEntityEditor;
  }
}
