import type { HassEntityState } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import { supportsFeature } from "../../../../common/entity/supports-feature";
import { MediaPlayerEntityFeature } from "../../../../data/media-player";
import type {
  LovelaceCardFeatureContext,
  MediaPlayerVolumeButtonsCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";

@customElement("hui-media-player-volume-buttons-card-feature-editor")
export class HuiMediaPlayerVolumeButtonsCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: HassEntityState | null;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: MediaPlayerVolumeButtonsCardFeatureConfig;

  public setConfig(config: MediaPlayerVolumeButtonsCardFeatureConfig): void {
    this._config = config;
  }

  private _schema = memoizeOne(
    (supportsMute: boolean) =>
      [
        {
          name: "step",
          selector: {
            number: {
              mode: "slider",
              step: 1,
              min: 1,
              max: 100,
              unit_of_measurement: "%",
            },
          },
        },
        {
          name: "show_mute_button",
          disabled: !supportsMute,
          selector: { boolean: {} },
        },
      ] as const
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.media-player-volume-buttons"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const supportsMute =
      !!this._stateObj &&
      supportsFeature(this._stateObj, MediaPlayerEntityFeature.VOLUME_MUTE);

    const data: MediaPlayerVolumeButtonsCardFeatureConfig = {
      type: "media-player-volume-buttons",
      step: this._config.step ?? 5,
      show_mute_button: this._config.show_mute_button ?? true,
    };

    const schema = this._schema(supportsMute);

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

  private _valueChanged(ev: CustomEvent): void {
    fireEvent(this, "config-changed", { config: ev.detail.value });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-media-player-volume-buttons-card-feature-editor": HuiMediaPlayerVolumeButtonsCardFeatureEditor;
  }
}
