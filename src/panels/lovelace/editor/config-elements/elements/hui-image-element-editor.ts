import memoizeOne from "memoize-one";
import { mdiGestureTap } from "@mdi/js";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import {
  any,
  assert,
  literal,
  object,
  optional,
  string,
  union,
} from "superstruct";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import "../../../../../components/ha-form/ha-form";
import type { ValueChangedEvent } from "../../../../../types";
import type { ImageElementConfig } from "../../../elements/types";
import type { LovelacePictureElementEditor } from "../../../types";
import { editorTranslations } from "../../editor-translations";
import { ACTION_RELATED_CONTEXT } from "../../../components/hui-action-editor";
import { actionConfigStruct } from "../../structs/action-struct";

const imageElementConfigStruct = object({
  type: literal("image"),
  entity: optional(string()),
  image: optional(union([string(), object()])),
  style: optional(any()),
  title: optional(string()),
  tap_action: optional(actionConfigStruct),
  hold_action: optional(actionConfigStruct),
  double_tap_action: optional(actionConfigStruct),
  camera_image: optional(string()),
  camera_view: optional(string()),
  state_image: optional(any()),
  filter: optional(string()),
  state_filter: optional(any()),
  aspect_ratio: optional(string()),
});

@customElement("hui-image-element-editor")
export class HuiImageElementEditor
  extends LitElement
  implements LovelacePictureElementEditor
{
  @state() private _config?: ImageElementConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public setConfig(config: ImageElementConfig): void {
    assert(config, imageElementConfigStruct);
    this._config = config;
  }

  private _schema = memoizeOne(
    (localize: LocalizeFunc) =>
      [
        { name: "entity", selector: { entity: {} } },
        { name: "title", selector: { text: {} } },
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
                  default_action: "more-info",
                },
              },
              context: ACTION_RELATED_CONTEXT,
            },
            {
              name: "hold_action",
              selector: {
                ui_action: {
                  default_action: "more-info",
                },
              },
              context: ACTION_RELATED_CONTEXT,
            },
            {
              name: "",
              type: "optional_actions",
              flatten: true,
              schema: [
                {
                  name: "double_tap_action",
                  selector: {
                    ui_action: {
                      default_action: "none",
                    },
                  },
                  context: ACTION_RELATED_CONTEXT,
                },
              ],
            },
          ],
        },
        {
          name: "image",
          selector: {
            media: {
              accept: ["image/*"] as string[],
              image_upload: true,
              hide_content_type: true,
              content_id_helper: localize(
                "ui.panel.lovelace.editor.card.picture.content_id_helper"
              ),
            },
          },
        },
        { name: "camera_image", selector: { entity: { domain: "camera" } } },
        {
          name: "camera_view",
          selector: {
            select: {
              translation_key: "camera_view",
              options: ["auto", "live"],
              mode: "dropdown",
            },
          },
        },
        { name: "state_image", selector: { object: {} } },
        { name: "filter", selector: { text: {} } },
        { name: "state_filter", selector: { object: {} } },
        { name: "aspect_ratio", selector: { text: {} } },
        { name: "style", selector: { object: {} } },
      ] as const
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.elements.image")
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${this._processData(this._config)}
        .schema=${this._schema(this._localize)}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _processData = memoizeOne((config: ImageElementConfig) => ({
    ...config,
    ...(typeof config.image === "string"
      ? { image: { media_content_id: config.image } }
      : {}),
  }));

  private _valueChanged(ev: ValueChangedEvent<ImageElementConfig>): void {
    fireEvent(this, "config-changed", { config: ev.detail.value });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-image-element-editor": HuiImageElementEditor;
  }
}
