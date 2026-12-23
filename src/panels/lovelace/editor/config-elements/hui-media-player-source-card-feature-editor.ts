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
import type { MediaPlayerEntity } from "../../../../data/media-player";
import type { ValueChangedEvent } from "../../../../types";
import type {
  LovelaceCardFeatureContext,
  MediaPlayerSourceCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import {
  customizableListData,
  customizableStateListSchema,
  processCustomizableListValue,
} from "./customizable-list-feature";

const SCHEMA = customizableStateListSchema("sources", "source");

@customElement("hui-media-player-source-card-feature-editor")
export class HuiMediaPlayerSourceCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: MediaPlayerEntity | null;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _config?: MediaPlayerSourceCardFeatureConfig;

  public setConfig(config: MediaPlayerSourceCardFeatureConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.media-player-source"
    )
  );

  private _formContext = memoizeOne((entityId: string | undefined) => ({
    filter_entity: entityId,
  }));

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = customizableListData(this._config, "sources");

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${SCHEMA}
        .context=${this._formContext(this.context?.entity_id)}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(
    ev: ValueChangedEvent<MediaPlayerSourceCardFeatureConfig>
  ): void {
    const defaults = this._stateObj?.attributes.source_list ?? [];
    const config =
      processCustomizableListValue<MediaPlayerSourceCardFeatureConfig>(
        ev.detail.value,
        "sources",
        defaults
      );
    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-media-player-source-card-feature-editor": HuiMediaPlayerSourceCardFeatureEditor;
  }
}
