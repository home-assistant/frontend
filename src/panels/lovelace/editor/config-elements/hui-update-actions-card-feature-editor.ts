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
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type {
  LovelaceCardFeatureContext,
  UpdateActionsCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { supportsFeature } from "../../../../common/entity/supports-feature";
import { UpdateEntityFeature } from "../../../../data/update";
import { DEFAULT_UPDATE_BACKUP_OPTION } from "../../card-features/hui-update-actions-card-feature";

@customElement("hui-update-actions-card-feature-editor")
export class HuiUpdateActionsCardFeatureEditor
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

  @state() private _config?: UpdateActionsCardFeatureConfig;

  public setConfig(config: UpdateActionsCardFeatureConfig): void {
    this._config = config;
  }

  private _schema = memoizeOne(
    (supportsBackup: boolean) =>
      [
        {
          name: "backup",
          disabled: !supportsBackup,
          selector: {
            select: {
              default: "no",
              mode: "dropdown",
              translation_key: "backup",
              options: ["ask", "yes", "no"],
            },
          },
        },
      ] as const
  );

  private _translations = memoizeOne((localize: LocalizeFunc) => {
    const translations = editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.update-actions"
    );
    return {
      ...translations,
      computeHelper: (schema: HaFormSchema) =>
        schema.disabled ? translations.computeHelper(schema) : undefined,
    };
  });

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const supportsBackup =
      this._stateObj != null &&
      supportsFeature(this._stateObj, UpdateEntityFeature.BACKUP);

    const schema = this._schema(supportsBackup);

    const translations = this._translations(this._localize);

    const data = { ...this._config };

    if (!this._config.backup && supportsBackup) {
      data.backup = DEFAULT_UPDATE_BACKUP_OPTION;
    }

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
    "hui-update-actions-card-feature-editor": HuiUpdateActionsCardFeatureEditor;
  }
}
