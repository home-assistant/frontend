import { mdiGestureTap } from "@mdi/js";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { assert, assign, boolean, object, optional, string } from "superstruct";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { HomeAssistant } from "../../../../types";
import type { MarkdownCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import {
  type UiAction,
  supportedActions,
} from "../../components/hui-action-editor";

const TAP_ACTIONS: UiAction[] = ["navigate", "url", "perform-action", "none"];

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    text_only: optional(boolean()),
    title: optional(string()),
    content: string(),
    tap_action: optional(supportedActions(actionConfigStruct, TAP_ACTIONS)),
    hold_action: optional(supportedActions(actionConfigStruct, TAP_ACTIONS)),
    double_tap_action: optional(
      supportedActions(actionConfigStruct, TAP_ACTIONS)
    ),
  })
);

const SCHEMA = [
  {
    name: "style",
    required: true,
    selector: {
      select: {
        mode: "box",
        translation_key: "style",
        options: ["card", "text-only"].map((style) => ({
          image: {
            src: `/static/images/form/markdown_${style.replace("-", "_")}.svg`,
            src_dark: `/static/images/form/markdown_${style.replace("-", "_")}_dark.svg`,
            flip_rtl: true,
          },
          value: style,
        })),
      },
    },
  },
  {
    name: "title",
    visible: { field: "style", operator: "not_eq", value: "text-only" },
    selector: { text: {} },
  },
  {
    name: "content",
    required: true,
    selector: { template: { preview: false } },
  },
  {
    name: "interactions",
    type: "expandable",
    flatten: true,
    iconPath: mdiGestureTap,
    schema: [
      {
        name: "actions_warning",
        type: "constant",
      },
      {
        name: "tap_action",
        selector: {
          ui_action: {
            actions: TAP_ACTIONS,
            default_action: "none",
          },
        },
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
                actions: TAP_ACTIONS,
                default_action: "none" as const,
              },
            },
          })
        ),
      },
    ],
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-markdown-card-editor")
export class HuiMarkdownCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: MarkdownCardConfig;

  public setConfig(config: MarkdownCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.markdown")
  );

  protected render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    const data = {
      ...this._config,
      style: this._config.text_only ? "text-only" : "card",
    };

    const translations = this._translations(this.hass.localize);

    return html`
      <ha-form
        .hass=${this.hass}
        .data=${data}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const config = { ...ev.detail.value };

    if (config.style === "text-only") {
      config.text_only = true;
    } else {
      delete config.text_only;
    }
    delete config.style;

    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-markdown-card-editor": HuiMarkdownCardEditor;
  }
}
