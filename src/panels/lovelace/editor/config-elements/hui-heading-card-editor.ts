import { mdiGestureTap, mdiListBox } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  any,
  array,
  assert,
  assign,
  enums,
  object,
  optional,
  string,
} from "superstruct";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import "../../../../components/ha-svg-icon";
import type { HomeAssistant } from "../../../../types";
import { migrateHeadingCardConfig } from "../../cards/hui-heading-card";
import type { HeadingCardConfig } from "../../cards/types";
import {
  ACTION_RELATED_CONTEXT,
  type UiAction,
} from "../../components/hui-action-editor";
import type {
  EntityHeadingBadgeConfig,
  LovelaceHeadingBadgeConfig,
} from "../../heading-badges/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import type { EditSubElementEvent } from "../types";
import { configElementStyle } from "./config-elements-style";
import "./hui-heading-badges-editor";

const actions: UiAction[] = ["navigate", "url", "perform-action", "none"];

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    heading_style: optional(enums(["title", "subtitle"])),
    heading: optional(string()),
    icon: optional(string()),
    tap_action: optional(actionConfigStruct),
    badges: optional(array(any())),
  })
);

const SCHEMA = [
  {
    name: "heading_style",
    selector: {
      select: {
        mode: "list",
        translation_key: "heading_style",
        options: ["title", "subtitle"],
      },
    },
  },
  { name: "heading", selector: { text: {} } },
  {
    name: "icon",
    selector: {
      icon: {},
    },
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
            actions,
          },
        },
        context: ACTION_RELATED_CONTEXT,
      },
    ],
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-heading-card-editor")
export class HuiHeadingCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: HeadingCardConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public setConfig(config: HeadingCardConfig): void {
    this._config = migrateHeadingCardConfig(config);
    assert(this._config, cardConfigStruct);
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.heading")
  );

  private _badges = memoizeOne(
    (badges: HeadingCardConfig["badges"]): LovelaceHeadingBadgeConfig[] =>
      badges || []
  );

  protected render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    const data = {
      ...this._config!,
    };

    if (!data.heading_style) {
      data.heading_style = "title";
    }

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
      <ha-expansion-panel outlined>
        <ha-svg-icon slot="leading-icon" .path=${mdiListBox}></ha-svg-icon>
        <h3 slot="header">
          ${this._localize("ui.panel.lovelace.editor.card.heading.badges")}
        </h3>
        <div class="content">
          <hui-heading-badges-editor
            .hass=${this.hass}
            .badges=${this._badges(this._config!.badges)}
            @heading-badges-changed=${this._badgesChanged}
            @edit-heading-badge=${this._editBadge}
          >
          </hui-heading-badges-editor>
        </div>
      </ha-expansion-panel>
    `;
  }

  private _badgesChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }

    const config = {
      ...this._config,
      badges: ev.detail.badges as LovelaceHeadingBadgeConfig[],
    };

    fireEvent(this, "config-changed", { config });
  }

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }

    const config = ev.detail.value as HeadingCardConfig;

    fireEvent(this, "config-changed", { config });
  }

  private _editBadge(ev: HASSDomEvent<{ index: number }>): void {
    ev.stopPropagation();
    const index = ev.detail.index;
    const config = this._badges(this._config!.badges)[index];

    fireEvent(this, "edit-sub-element", {
      config: config,
      saveConfig: (newConfig) => this._updateBadge(index, newConfig),
      type: "heading-badge",
    } as EditSubElementEvent<EntityHeadingBadgeConfig>);
  }

  private _updateBadge(index: number, entity: EntityHeadingBadgeConfig) {
    const badges = this._config!.badges!.concat();
    badges[index] = entity;
    const config = { ...this._config!, badges };
    fireEvent(this, "config-changed", {
      config: config,
    });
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
          margin-bottom: var(--ha-space-6);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-heading-card-editor": HuiHeadingCardEditor;
  }
}
